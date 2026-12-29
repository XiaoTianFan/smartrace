import type {
  CenterlineSample, CornerDefinition, GeometrySample, LapComparison, LapFrame, LapResult, LapSample,
  LineParameters, LineSetup, OrientedCorner, OrientedTrackGeometry, SimulationOptions,
  SteeringEstimate, SteeringModel, TrackDefinition, TravelDirection, VehicleProfile, VehicleLineFit,
} from './schema';
import { PeriodicPath, PeriodicSpline, type SpatialColumns } from './periodicCurve';
import { elevationAt, validateElevationProfile } from './elevation';
import { hasAxleParameters, vehicleForceState as forceState, vehicleFrictionSnapshot } from './vehicleDynamics';
import type { ForceState, SegmentGeometry } from './vehicleDynamics';
import { smoothCorridorLimit, trajectoryCurvatureAt, trajectoryCurvatureBounds, trajectoryGradeBounds } from './trajectoryGeometry';

const DEG = Math.PI / 180;
export const MODEL_VERSION = 'point-mass-1.4.1';
export const DEFAULT_TRAJECTORY_SPACING_M = 1;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const wrap = (x: number, period: number) => ((x % period) + period) % period;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const parameterRanges: Record<keyof LineParameters, { min: number; max: number; step: number }> = {
  apexShift: { min: -.35, max: .35, step: .01 },
  entryWidth: { min: 0, max: 1, step: .01 },
  exitWidth: { min: 0, max: 1, step: .01 },
  lineBias: { min: -.4, max: .4, step: .01 },
  brakeUtilization: { min: .55, max: 1, step: .01 },
  throttleUtilization: { min: .55, max: 1, step: .01 },
};

export function defaultLineSetup(direction: TravelDirection = 'forward'): LineSetup {
  return {
    direction,
    global: { apexShift: .05, entryWidth: .82, exitWidth: .82, lineBias: 0, brakeUtilization: 1, throttleUtilization: 1 },
    corners: {},
  };
}
export const defaultSetup = defaultLineSetup;

/** Generic and explicit defaults preserve older vehicle-profile exports without inventing measured specifications. */
export const LEGACY_STEERING_PARAMETERS = Object.freeze({ wheelbaseM: 2.7, steeringRatio: 14 });

export function resolveSteeringParameters(vehicle: Pick<VehicleProfile, 'wheelbaseM' | 'steeringRatio'>): SteeringModel {
  const wheelbaseM = vehicle.wheelbaseM ?? LEGACY_STEERING_PARAMETERS.wheelbaseM;
  const steeringRatio = vehicle.steeringRatio ?? LEGACY_STEERING_PARAMETERS.steeringRatio;
  if (!Number.isFinite(wheelbaseM) || wheelbaseM <= 0 || !Number.isFinite(steeringRatio) || steeringRatio <= 0) {
    throw new Error('Steering wheelbase and ratio must be finite and positive.');
  }
  return { method: 'kinematic-bicycle', wheelbaseM, steeringRatio, positiveDirection: 'left', usesFallback: vehicle.wheelbaseM === undefined || vehicle.steeringRatio === undefined };
}

/** No-slip bicycle estimate for the fitted path; it does not model tire slip, compliance or understeer. */
export function estimateSteering(curvature1pm: number, parameters: Pick<SteeringModel, 'wheelbaseM' | 'steeringRatio'>): SteeringEstimate {
  const roadWheelDeg = Math.atan(parameters.wheelbaseM * curvature1pm) / DEG;
  return { roadWheelDeg, steeringWheelDeg: roadWheelDeg * parameters.steeringRatio };
}

export function effectiveParameters(setup: LineSetup, cornerId: string): LineParameters {
  const base = defaultLineSetup(setup.direction).global;
  const local = setup.corners[cornerId] ?? {};
  const result = {} as LineParameters;
  for (const key of Object.keys(parameterRanges) as Array<keyof LineParameters>) {
    const value = (setup.global[key] ?? base[key]) + (local[key] ?? 0);
    result[key] = clamp(Number.isFinite(value) ? value : base[key], parameterRanges[key].min, parameterRanges[key].max);
  }
  return result;
}

function validateTrack(track: TrackDefinition): void {
  if (!(track.lengthM > 30) || track.centerline.length < 8) throw new Error('A track needs positive length and at least eight centerline samples.');
  let last = -1;
  for (const p of track.centerline) {
    if (![p.u, p.x, p.y, p.elevationM, p.widthLeftM, p.widthRightM, p.bankDeg].every(Number.isFinite)) throw new Error('Track samples must contain finite numeric fields.');
    if (p.u < 0 || p.u >= 1 || p.u <= last) throw new Error('Track samples must have strictly increasing u in [0,1).');
    if (p.widthLeftM <= 0 || p.widthRightM <= 0) throw new Error('Track half-widths must be positive.');
    last = p.u;
  }
  if (Math.abs(track.centerline[0].u) > 1e-8) throw new Error('The first track sample must have u = 0.');
  if (track.elevationProfile) validateElevationProfile(track.elevationProfile, track);
  const ids = new Set<string>();
  for (const corner of track.corners) {
    if (ids.has(corner.id)) throw new Error(`Duplicate physical corner ID: ${corner.id}`);
    ids.add(corner.id);
    if (![corner.startU, corner.apexU, corner.endU].every(u => Number.isFinite(u) && u >= 0 && u < 1)) throw new Error(`Invalid corner interval: ${corner.id}`);
    const span = wrap(corner.endU - corner.startU, 1);
    if (span < .0001 || wrap(corner.apexU - corner.startU, 1) >= span) throw new Error(`The apex must lie inside the oriented interval: ${corner.id}`);
  }
}

function validateVehicle(vehicle: VehicleProfile): void {
  const positive = [vehicle.massKg, vehicle.widthM, vehicle.wheelPowerKw, vehicle.maxDriveForceN,
    vehicle.maxBrakeDecelMps2, vehicle.frictionCoefficient, vehicle.maxSpeedKph, vehicle.driveGripFraction];
  if (!positive.every(n => Number.isFinite(n) && n > 0)) throw new Error('Vehicle mass, power, force, grip and speed limits must be positive.');
  if (vehicle.driveGripFraction > 1) throw new Error('Drive grip fraction must not exceed one.');
  if (![vehicle.dragCoefficientAreaM2, vehicle.downforceCoefficientAreaM2, vehicle.rollingResistanceCoefficient].every(n => Number.isFinite(n) && n >= 0)) throw new Error('Vehicle resistance/aero coefficients must be nonnegative.');
  if (!['FWD', 'RWD', 'AWD'].includes(vehicle.drivetrain)) throw new Error('Unknown vehicle drivetrain.');
  if (vehicle.cgHeightM !== undefined && (!Number.isFinite(vehicle.cgHeightM) || vehicle.cgHeightM <= 0 || vehicle.cgHeightM > 1.2)) throw new Error('Vehicle CG height must be positive and at most 1.2 m.');
  for (const fraction of [vehicle.staticFrontWeightFraction, vehicle.frontAeroFraction]) {
    if (fraction !== undefined && (!Number.isFinite(fraction) || fraction <= 0 || fraction >= 1)) throw new Error('Axle weight/aero fractions must lie strictly between zero and one.');
  }
}

function sourceInterval(points: CenterlineSample[], u: number): number {
  let lo = 0, hi = points.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (points[mid].u <= u) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

const sourceCurves = new WeakMap<CenterlineSample[], PeriodicPath>();
function sourceAt(points: CenterlineSample[], u: number): CenterlineSample {
  u = wrap(u, 1);
  const n = points.length, i = sourceInterval(points, u);
  const p0 = points[i], p1 = points[(i + 1) % n];
  const u0 = p0.u, u1 = p1.u + (i === n - 1 ? 1 : 0);
  const h = u1 - u0, t = (u - u0) / h;
  let curve = sourceCurves.get(points);
  if (!curve) { curve = new PeriodicPath(points, points.map(p => p.u)); sourceCurves.set(points, curve); }
  const smooth = curve.segment(i, t);
  return {
    u, x: smooth.x.value, y: smooth.y.value, elevationM: smooth.z.value,
    widthLeftM: lerp(p0.widthLeftM, p1.widthLeftM, t),
    widthRightM: lerp(p0.widthRightM, p1.widthRightM, t), bankDeg: lerp(p0.bankDeg, p1.bankDeg, t),
  };
}

function smoothPeriodic(values: number[], passes: number): number[] {
  // Swap two buffers for every pass, preserving the exact five-tap order at
  // the wrap. The 1 m study grid uses dozens of passes on thousands of points.
  const n = values.length;
  let current = values.slice(), next = values.slice();
  for (let pass = 0; pass < passes; pass++) {
    let back2 = current[n - 2], back1 = current[n - 1], center = current[0], ahead = current[1];
    for (let i = 0; i < n; i++) {
      const far = current[i + 2 < n ? i + 2 : i + 2 - n];
      next[i] = (back2 + 4 * back1 + 6 * center + 4 * ahead + far) / 16;
      back2 = back1; back1 = center; center = ahead; ahead = far;
    }
    const swap = current; current = next; next = swap;
  }
  return current;
}

function orientCorner(corner: CornerDefinition, lengthM: number, direction: TravelDirection): OrientedCorner {
  const reverse = direction === 'reverse';
  return {
    ...corner, physicalId: corner.id, directionIndex: 0,
    handedness: reverse ? (corner.handedness === 'left' ? 'right' : 'left') : corner.handedness,
    startM: (reverse ? wrap(1 - corner.endU, 1) : corner.startU) * lengthM,
    apexM: (reverse ? wrap(1 - corner.apexU, 1) : corner.apexU) * lengthM,
    endM: (reverse ? wrap(1 - corner.startU, 1) : corner.endU) * lengthM,
  };
}

export function buildTrackGeometry(track: TrackDefinition, direction: TravelDirection, options: SimulationOptions = {}): OrientedTrackGeometry {
  validateTrack(track);
  const spacing = clamp(options.spacingM ?? DEFAULT_TRAJECTORY_SPACING_M, .5, 12);
  const n = Math.max(80, Math.ceil(track.lengthM / spacing));
  const reverse = direction === 'reverse';
  const raw = Array.from({ length: n }, (_, i) => {
    const sample = sourceAt(track.centerline, reverse ? wrap(1 - i / n, 1) : i / n);
    if (track.elevationProfile) sample.elevationM = elevationAt(track.elevationProfile, sample.u);
    return sample;
  });
  // Smooth over a physical distance, so increasing display/solver density does not
  // reintroduce tracing noise or change the road's effective smoothing width.
  const passes = Math.max(1, Math.round((4 / (track.lengthM / n)) ** 2));
  const xs = smoothPeriodic(raw.map(p => p.x), passes), ys = smoothPeriodic(raw.map(p => p.y), passes);
  const zs = smoothPeriodic(raw.map(p => p.elevationM), passes * 2);
  const samples: GeometrySample[] = raw.map((p, i) => {
    const prev = (i + n - 1) % n, next = (i + 1) % n;
    const dx = xs[next] - xs[prev], dy = ys[next] - ys[prev], norm = Math.hypot(dx, dy) || 1;
    return {
      index: i, trackSM: i / n * track.lengthM, canonicalSM: p.u * track.lengthM, progress: i / n,
      x: xs[i], y: ys[i], elevationM: options.includeElevation === false ? 0 : zs[i],
      widthLeftM: reverse ? p.widthRightM : p.widthLeftM,
      widthRightM: reverse ? p.widthLeftM : p.widthRightM,
      bankRad: options.includeBanking === false ? 0 : (reverse ? -p.bankDeg : p.bankDeg) * DEG,
      tangentX: dx / norm, tangentY: dy / norm, normalX: -dy / norm, normalY: dx / norm,
    };
  });
  const corners = track.corners.map(c => orientCorner(c, track.lengthM, direction)).sort((a, b) => a.startM - b.startM);
  corners.forEach((c, i) => { c.directionIndex = i + 1; });
  return { direction, lengthM: track.lengthM, samples, corners };
}

interface Anchor { s: number; offset: number }
interface LineShape { anchorWeightScale: number; apexOffset: number; distanceWeight: number }
const DEFAULT_LINE_SHAPE: LineShape = { anchorWeightScale: 1, apexOffset: 0, distanceWeight: 0 };

function makeAnchors(geometry: OrientedTrackGeometry, setup: LineSetup, shape: LineShape): Anchor[] {
  const L = geometry.lengthM;
  const anchors: Anchor[] = [];
  for (const c of geometry.corners) {
    const p = effectiveParameters(setup, c.id), sign = c.handedness === 'left' ? 1 : -1;
    const span = wrap(c.endM - c.startM, L);
    const apexRatio = clamp(wrap(c.apexM - c.startM, L) / span + clamp(p.apexShift + shape.apexOffset, -.35, .35), .12, .88);
    anchors.push(
      { s: c.startM, offset: clamp(sign * (-p.entryWidth + p.lineBias * .5), -.97, .97) },
      { s: wrap(c.startM + span * apexRatio, L), offset: clamp(sign * (.78 + p.lineBias * .4), -.97, .97) },
      { s: c.endM, offset: clamp(sign * (-p.exitWidth + p.lineBias * .5), -.97, .97) },
    );
  }
  anchors.sort((a, b) => a.s - b.s);
  // Coincident demands in connected turns are a compromise; averaging prevents impossible lateral steps.
  const merged: Anchor[] = [];
  for (const anchor of anchors) {
    const last = merged[merged.length - 1];
    if (last && anchor.s - last.s < 4) {
      last.s = (last.s + anchor.s) / 2;
      last.offset = (last.offset + anchor.offset) / 2;
    } else merged.push({ ...anchor });
  }
  if (merged.length > 1 && L - merged[merged.length - 1].s + merged[0].s < 4) {
    const last = merged.pop()!;
    merged[0].s = wrap((last.s - L + merged[0].s) / 2, L);
    merged[0].offset = (merged[0].offset + last.offset) / 2;
    merged.sort((a, b) => a.s - b.s);
  }
  return merged;
}

function anchorOffset(anchors: Anchor[], s: number, L: number): number {
  const n = anchors.length;
  if (!n) return 0;
  if (n === 1) return anchors[0].offset;
  let i = n - 1;
  for (let k = 0; k < n - 1; k++) if (s >= anchors[k].s && s < anchors[k + 1].s) { i = k; break; }
  const p0 = anchors[i], p1 = anchors[(i + 1) % n];
  const pm = anchors[(i + n - 1) % n], p2 = anchors[(i + 2) % n];
  const x0 = p0.s, x1 = p1.s + (i === n - 1 ? L : 0);
  const xm = pm.s - (i === 0 ? L : 0), x2 = p2.s + (i >= n - 2 ? L : 0);
  if (s < x0) s += L;
  const h = x1 - x0, t = clamp((s - x0) / h, 0, 1);
  // Shape-preserving tangents keep an apex/outer-edge anchor from overshooting its road corridor.
  const slope = (a: number, b: number, da: number, db: number) => a * b <= 0 ? 0 : (da + db) / (da / a + db / b);
  const d0 = (p0.offset - pm.offset) / (x0 - xm), d1 = (p1.offset - p0.offset) / h;
  const d2 = (p2.offset - p1.offset) / (x2 - x1);
  const m0 = slope(d0, d1, x0 - xm, h), m1 = slope(d1, d2, h, x2 - x1);
  const result = (2 * t ** 3 - 3 * t ** 2 + 1) * p0.offset + (t ** 3 - 2 * t ** 2 + t) * h * m0
    + (-2 * t ** 3 + 3 * t ** 2) * p1.offset + (t ** 3 - t ** 2) * h * m1;
  return clamp(result, -.97, .97);
}

interface PathPoint extends GeometrySample {
  offset: number; ds: number; curvature: number; grade: number; verticalCurvature: number;
  curvatureEnvelope: number; curvatureMinimum: number; curvatureMaximum: number;
  gradeMinimum: number; gradeMaximum: number;
  brakeUtil: number; throttleUtil: number; cornerId: string | null;
}

/** Fit a smooth path to the editable anchors by minimizing discrete bending energy.
 * The unknowns are lateral offsets, so the optimizer cannot move the track or its boundaries.
 */
function refineOffsets(geometry: OrientedTrackGeometry, initial: number[], anchors: Anchor[], left: number[], right: number[], weightScale: number, distanceWeight: number, legacy=false): number[] {
  const points = geometry.samples, n = points.length, L = geometry.lengthM;
  if (!anchors.length) return initial;
  // Solve the bending fit on a fixed physical grid, then evaluate its periodic
  // spline on the fine dynamics grid. This keeps line edits stable as resolution
  // rises, without an increasingly ill-conditioned fourth-order solve.
  const coarseCount = Math.max(80, Math.ceil(L / 4));
  if (n > coarseCount * 1.25) {
    const at = (values: number[], location: number) => {
      const i = Math.floor(location), t = location - i;
      return lerp(values[i], values[(i + 1) % n], t);
    };
    const coarsePoints = Array.from({ length: coarseCount }, (_, i) => {
      const location = i / coarseCount * n, j = Math.floor(location), t = location - j;
      const a = points[j], b = points[(j + 1) % n];
      const tx = lerp(a.tangentX, b.tangentX, t), ty = lerp(a.tangentY, b.tangentY, t), norm = Math.hypot(tx, ty);
      return { ...a, index: i, progress: i / coarseCount, trackSM: i / coarseCount * L,
        x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), elevationM: lerp(a.elevationM, b.elevationM, t),
        tangentX: tx / norm, tangentY: ty / norm, normalX: -ty / norm, normalY: tx / norm,
        bankRad: lerp(a.bankRad, b.bankRad, t) };
    });
    const down = (values: number[]) => coarsePoints.map((_, i) => at(values, i / coarseCount * n));
    const refined = refineOffsets({ ...geometry, samples: coarsePoints }, down(initial), anchors, down(left), down(right), weightScale, distanceWeight, legacy);
    const spline = new PeriodicSpline(coarsePoints.map(p => p.progress), refined);
    return points.map((p, i) => legacy ? clamp(spline.at(p.progress).value, -.97 * right[i], .97 * left[i]) : spline.at(p.progress).value);
  }
  const weights = new Float64Array(n), rhs = new Float64Array(n);
  const diagonal = new Float64Array(n), preconditioner = new Float64Array(n);
  const cMinus2 = new Float64Array(n), cMinus1 = new Float64Array(n);
  const cPlus1 = new Float64Array(n), cPlus2 = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = points[i];
    let closest = Infinity;
    for (const a of anchors) closest = Math.min(closest, Math.abs(wrap(p.trackSM - a.s + L / 2, L) - L / 2));
    weights[i] = weightScale * (.00002 + .025 * Math.exp(-((closest / 8) ** 2)));
    const m2 = points[(i+n-2)%n], m1 = points[(i+n-1)%n], p1 = points[(i+1)%n], p2 = points[(i+2)%n];
    const x = m2.x - 4 * m1.x + 6 * p.x - 4 * p1.x + p2.x + distanceWeight * (2 * p.x - m1.x - p1.x);
    const y = m2.y - 4 * m1.y + 6 * p.y - 4 * p1.y + p2.y + distanceWeight * (2 * p.y - m1.y - p1.y);
    const z = m2.elevationM - 4 * m1.elevationM + 6 * p.elevationM - 4 * p1.elevationM + p2.elevationM + distanceWeight * (2 * p.elevationM - m1.elevationM - p1.elevationM);
    const nz = -Math.sin(p.bankRad);
    diagonal[i] = (6 + 2 * distanceWeight) * (1 + nz ** 2) + weights[i];
    preconditioner[i] = 6 + 2 * distanceWeight + weights[i];
    rhs[i] = -(p.normalX * x + p.normalY * y + nz * z) + weights[i] * initial[i];
    const alignment = (q: GeometrySample) => p.normalX * q.normalX + p.normalY * q.normalY - nz * Math.sin(q.bankRad);
    cMinus2[i] = alignment(m2); cMinus1[i] = (-4 - distanceWeight) * alignment(m1);
    cPlus1[i] = (-4 - distanceWeight) * alignment(p1); cPlus2[i] = alignment(p2);
  }
  const fixed = new Uint8Array(n);
  // Two samples from the opposite end on each side make the five-point
  // stencil contiguous, including at the lap seam. On free-variable passes
  // x and direction already contain zero at every constrained station.
  const padded = new Float64Array(n+4);
  const multiply = (d: Float64Array, out: Float64Array, mask: boolean) => {
    padded[0]=d[n-2]; padded[1]=d[n-1];
    padded.set(d,2);
    padded[n+2]=d[0]; padded[n+3]=d[1];
    let product=0;
    for (let i = 0; i < n; i++) {
      if (mask && fixed[i]) { out[i] = 0; continue; }
      const y=diagonal[i]*padded[i+2]
        + cMinus2[i]*padded[i] + cMinus1[i]*padded[i+1]
        + cPlus1[i]*padded[i+3] + cPlus2[i]*padded[i+4];
      out[i]=y;
      product+=d[i]*y;
    }
    return product;
  };
  const result = Float64Array.from(initial);
  const fixedValues = new Float64Array(n), fixedEffect = new Float64Array(n);
  const x = new Float64Array(n), r = new Float64Array(n), z = new Float64Array(n);
  const direction = new Float64Array(n), ad = new Float64Array(n);
  // An active-set solve enforces the lateral corridor. Matrix-vector products remain banded and allocation-free.
  for (let activePass = 0; activePass < 5; activePass++) {
    for (let i = 0; i < n; i++) { fixedValues[i] = fixed[i] ? result[i] : 0; x[i] = fixed[i] ? 0 : result[i]; }
    multiply(fixedValues, fixedEffect, false); multiply(x, ad, true);
    let rz = 0;
    for (let i = 0; i < n; i++) {
      r[i] = fixed[i] ? 0 : rhs[i] - fixedEffect[i] - ad[i];
      z[i] = r[i] / preconditioner[i]; direction[i] = z[i]; rz += r[i] * z[i];
    }
    for (let iteration = 0; iteration < 420 && rz > 1e-14; iteration++) {
      const denominator = multiply(direction, ad, true);
      if (denominator < 1e-22) break;
      const alpha = rz / denominator;
      let nextRz = 0;
      for (let i = 0; i < n; i++) {
        x[i] += alpha * direction[i]; r[i] -= alpha * ad[i];
        z[i] = r[i] / preconditioner[i]; nextRz += r[i] * z[i];
      }
      const beta = nextRz / rz;
      for (let i = 0; i < n; i++) direction[i] = z[i] + beta * direction[i];
      rz = nextRz;
    }
    let newFixed = 0;
    for (let i = 0; i < n; i++) {
      const value = fixed[i] ? fixedValues[i] : x[i];
      result[i] = clamp(value, -.97 * right[i], .97 * left[i]);
      if (result[i] !== value && !fixed[i]) { fixed[i] = 1; newFixed++; }
    }
    if (!newFixed) break;
  }
  return Array.from(result);
}

function contains(s: number, start: number, end: number, L: number): boolean {
  return wrap(s - start, L) <= wrap(end - start, L);
}

/** Local quadratic geometry fit, not a filter on speed or pedals.
 * Five stations span roughly 16 m independent of the sample resolution. This avoids interpreting
 * sub-meter tracing/interpolation noise as a sequence of separate steering inputs.
 */
function fittedCurvature(points: PathPoint[], i: number): number {
  const n = points.length, center = points[i];
  const stride = Math.max(1, Math.round(4 / Math.max(.5, points[1].trackSM)));
  const indices = [(i + n - 2 * stride) % n, (i + n - stride) % n, i, (i + stride) % n, (i + 2 * stride) % n];
  const arc = (start: number, count: number) => {
    let distance = 0;
    for (let j = 0; j < count; j++) distance += points[(start + j) % n].ds;
    return distance;
  };
  const distances = [-arc(indices[0], stride * 2), -arc(indices[1], stride), 0, arc(i, stride), arc(i, stride * 2)];
  const scale = Math.max(1, (distances[4] - distances[0]) / 2);
  const matrix = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0];
  for (let j = 0; j < 5; j++) {
    const p = points[indices[j]], t = distances[j] / scale, basis = [1, t, t * t];
    for (let a = 0; a < 3; a++) {
      bx[a] += basis[a] * (p.x - center.x); by[a] += basis[a] * (p.y - center.y);
      for (let b = 0; b < 3; b++) matrix[a][b] += basis[a] * basis[b];
    }
  }
  const solve = (rhs: number[]) => {
    const m = matrix.map((row, j) => [...row, rhs[j]]);
    for (let col = 0; col < 3; col++) {
      const divisor = m[col][col];
      if (Math.abs(divisor) < 1e-12) return [0, 1, 0];
      for (let k = col; k < 4; k++) m[col][k] /= divisor;
      for (let row = 0; row < 3; row++) if (row !== col) {
        const factor = m[row][col];
        for (let k = col; k < 4; k++) m[row][k] -= factor * m[col][k];
      }
    }
    return m.map(row => row[3]);
  };
  const x = solve(bx), y = solve(by);
  const denominator = (x[1] ** 2 + y[1] ** 2) ** 1.5;
  return denominator > 1e-10 ? 2 * (x[1] * y[2] - y[1] * x[2]) / denominator : 0;
}

function buildPath(geometry: OrientedTrackGeometry, vehicle: VehicleProfile, setup: LineSetup, options: SimulationOptions, shape: LineShape = DEFAULT_LINE_SHAPE): { points: PathPoint[]; clearance: number; pathCurve: PeriodicPath } {
  const margin = options.marginM ?? .25;
  const legacy=options.curvatureMode==='legacy-fitted';
  const anchors = makeAnchors(geometry, setup, shape), n = geometry.samples.length, L = geometry.lengthM;
  const normalized = smoothPeriodic(geometry.samples.map(p => anchorOffset(anchors, p.trackSM, L)), Math.max(1, Math.round(3 * (4 / (L / n)) ** 2)));
  const leftWidths = geometry.samples.map(p => p.widthLeftM - vehicle.widthM / 2 - margin);
  const rightWidths = geometry.samples.map(p => p.widthRightM - vehicle.widthM / 2 - margin);
  const refinedOffsets = refineOffsets(geometry, normalized.map((d, i) => d * (d >= 0 ? leftWidths[i] : rightWidths[i])), anchors, leftWidths, rightWidths, shape.anchorWeightScale, shape.distanceWeight,legacy);
  const offsets=legacy?refinedOffsets:refinedOffsets.map((offset,i)=>smoothCorridorLimit(offset,-.97*rightWidths[i],.97*leftWidths[i]));
  const apexOrder = [...geometry.corners].sort((a, b) => a.apexM - b.apexM);
  let clearance = Infinity;
  const points: PathPoint[] = geometry.samples.map((p, i) => {
    const left = p.widthLeftM - vehicle.widthM / 2 - margin;
    const right = p.widthRightM - vehicle.widthM / 2 - margin;
    if (left <= 0 || right <= 0) throw new Error('The vehicle does not fit the supplied road half-widths and margin.');
    const offset = offsets[i];
    clearance = Math.min(clearance, p.widthLeftM - offset - vehicle.widthM / 2, p.widthRightM + offset - vehicle.widthM / 2);
    const current = geometry.corners.find(c => contains(p.trackSM, c.startM, c.endM, L));
    const nextApexIndex = apexOrder.findIndex(c => c.apexM >= p.trackSM);
    const nextIndex = nextApexIndex < 0 ? 0 : nextApexIndex;
    const next = apexOrder[nextIndex], previous = apexOrder[wrap(nextIndex - 1, apexOrder.length)];
    const brakeP = effectiveParameters(setup, next?.id ?? '');
    const throttleP = effectiveParameters(setup, previous?.id ?? '');
    return {
      ...p, x: p.x + p.normalX * offset, y: p.y + p.normalY * offset,
      // Lateral movement on a bank also changes height, using the given cross-slope convention.
      elevationM: p.elevationM - offset * Math.sin(p.bankRad),
      offset, ds: 0, curvature: 0, curvatureEnvelope:0, curvatureMinimum:0, curvatureMaximum:0,
      grade: 0, gradeMinimum:0, gradeMaximum:0, verticalCurvature: 0,
      brakeUtil: brakeP.brakeUtilization, throttleUtil: throttleP.throttleUtilization, cornerId: current?.id ?? null,
    };
  });
  const pathCurve = new PeriodicPath(points);
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n], b = points[i], c = points[(i + 1) % n];
    const ab = Math.hypot(b.x - a.x, b.y - a.y), bc = Math.hypot(c.x - b.x, c.y - b.y), ac = Math.hypot(c.x - a.x, c.y - a.y);
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    b.curvature = ab * bc * ac > 1e-9 ? 2 * cross / (ab * bc * ac) : 0;
    const curve = pathCurve.segment(i, 0), horizontal = Math.hypot(curve.x.first, curve.y.first);
    b.ds = Math.max(.02, pathCurve.length(i));
    // Segment-average grade conserves gravitational potential in the speed solve.
    b.grade = Math.asin(clamp((c.elevationM - b.elevationM) / b.ds, -1, 1));
    const horizontalSecond = horizontal > 1e-8 ? (curve.x.first * curve.x.second + curve.y.first * curve.y.second) / horizontal : 0;
    b.verticalCurvature = (horizontal * curve.z.second - curve.z.first * horizontalSecond) / Math.max(1e-8, (horizontal * horizontal + curve.z.first ** 2) ** 1.5);
  }
  for (let i = 0; i < n; i++) {
    points[i].curvature=legacy?fittedCurvature(points,i):trajectoryCurvatureAt(pathCurve,i,0);
    if(!legacy){
      const curvature=trajectoryCurvatureBounds(pathCurve,i),grade=trajectoryGradeBounds(pathCurve,i);
      points[i].curvatureEnvelope=curvature.envelope;
      points[i].curvatureMinimum=curvature.minimum;points[i].curvatureMaximum=curvature.maximum;
      points[i].gradeMinimum=grade.minimum;points[i].gradeMaximum=grade.maximum;
    }
  }
  if(legacy)for(let i=0;i<n;i++)points[i].curvatureEnvelope=Math.abs(points[i].curvature)>=Math.abs(points[(i+1)%n].curvature)?points[i].curvature:points[(i+1)%n].curvature;
  return { points, clearance, pathCurve };
}

function localGeometry(p: PathPoint): SegmentGeometry {
  return { curvature: p.curvature, grade: p.grade, bank: p.bankRad, verticalCurvature: p.verticalCurvature, brakeUtil: p.brakeUtil, throttleUtil: p.throttleUtil };
}

function segmentGeometry(a: PathPoint, b: PathPoint): SegmentGeometry {
  return {
    curvature: a.curvatureEnvelope,
    grade: a.grade, bank: (a.bankRad + b.bankRad) / 2,
    verticalCurvature: Math.min(a.verticalCurvature, b.verticalCurvature),
    brakeUtil: Math.min(a.brakeUtil, b.brakeUtil), throttleUtil: Math.min(a.throttleUtil, b.throttleUtil),
  };
}

interface SegmentForceEnvelope {
  normalMinimum: number; normalMaximum: number;
  normalSpeedMinimum: number; normalSpeedMaximum: number;
  lateralMinimum: number; lateralMaximum: number;
  lateralSpeedMinimum: number; lateralSpeedMaximum: number;
  gravityMinimum: number; gravityMaximum: number;
}

const G=9.80665;
type Interval=readonly [number,number];
function intervalProduct(a:Interval,b:Interval):Interval{
  const values=[a[0]*b[0],a[0]*b[1],a[1]*b[0],a[1]*b[1]];
  return [Math.min(...values),Math.max(...values)];
}
function trigInterval(low:number,high:number,cosine:boolean):Interval{
  const f=cosine?Math.cos:Math.sin;
  let minimum=Math.min(f(low),f(high)),maximum=Math.max(f(low),f(high));
  const origin=cosine?0:Math.PI/2;
  for(let k=Math.ceil((low-origin)/Math.PI);origin+k*Math.PI<=high;k++){
    const value=k%2===0?1:-1;minimum=Math.min(minimum,value);maximum=Math.max(maximum,value);
  }
  return [minimum,maximum];
}

/** Independent coefficient intervals bound road-normal load and lateral demand
 * at every point of the cubic. At fixed grade/bank these forces are affine in
 * v², so the endpoint speed checks below bound the whole segment. Gravity and
 * rolling losses are bounded separately; the stored average grade still gives
 * exactly g * elevation change when integrated around the lap.
 */
function segmentForceEnvelope(a:PathPoint,b:PathPoint):SegmentForceEnvelope|undefined{
  if(a.gradeMinimum===0&&a.gradeMaximum===0&&a.bankRad===0&&b.bankRad===0)return undefined;
  const cosGrade=trigInterval(a.gradeMinimum,a.gradeMaximum,true);
  const sinGrade=trigInterval(a.gradeMinimum,a.gradeMaximum,false);
  const cosBank=trigInterval(Math.min(a.bankRad,b.bankRad),Math.max(a.bankRad,b.bankRad),true);
  const sinBank=trigInterval(Math.min(a.bankRad,b.bankRad),Math.max(a.bankRad,b.bankRad),false);
  const lateralAcceleration=intervalProduct([cosGrade[0]**2,cosGrade[1]**2],[a.curvatureMinimum,a.curvatureMaximum]);
  const normal=intervalProduct(cosGrade,cosBank),normalSpeed=intervalProduct(lateralAcceleration,sinBank);
  const lateral=intervalProduct(cosGrade,sinBank),lateralSpeed=intervalProduct(lateralAcceleration,cosBank);
  return {
    normalMinimum:G*normal[0],normalMaximum:G*normal[1],normalSpeedMinimum:normalSpeed[0],normalSpeedMaximum:normalSpeed[1],
    lateralMinimum:-G*lateral[1],lateralMaximum:-G*lateral[0],lateralSpeedMinimum:lateralSpeed[0],lateralSpeedMaximum:lateralSpeed[1],
    gravityMinimum:G*sinGrade[0],gravityMaximum:G*sinGrade[1],
  };
}

function boundedForceState(v2:number,p:SegmentGeometry,car:VehicleProfile,mu:number,vertical:boolean,
  mode:'accel'|'brake'|'lateral',envelope?:SegmentForceEnvelope):ForceState{
  if(!envelope)return forceState(v2,p,car,mu,vertical,mode);
  const e=envelope,squaredSpeed=Math.max(v2,1e-12);
  const lateral=Math.max(Math.abs(e.lateralMinimum+v2*e.lateralSpeedMinimum),Math.abs(e.lateralMaximum+v2*e.lateralSpeedMaximum));
  // A zero-bank force evaluation encodes the lower normal-load / upper lateral-
  // demand envelope in the existing axle solver. This is a constraint calculation,
  // never the rendered/exported trajectory or its vertical-curvature telemetry.
  const boundedGeometry:SegmentGeometry={brakeUtil:p.brakeUtil,throttleUtil:p.throttleUtil,
    grade:0,bank:0,curvature:lateral/squaredSpeed,
    verticalCurvature:e.normalSpeedMinimum+(vertical?p.verticalCurvature:0)+(e.normalMinimum-G)/squaredSpeed};
  const f=forceState(squaredSpeed,boundedGeometry,car,mu,true,mode);
  const rollingSpread=car.rollingResistanceCoefficient*Math.max(0,e.normalMaximum-e.normalMinimum+v2*(e.normalSpeedMaximum-e.normalSpeedMinimum));
  // forceState returns a new record. Reuse it in these inner bisections.
  f.maxAccel=f.propulsion-f.resistance-rollingSpread-e.gravityMaximum;
  f.maxDecel=f.braking+f.resistance+e.gravityMinimum;
  return f;
}

function lateralSpeedLimit(p: SegmentGeometry, car: VehicleProfile, mu: number, vertical: boolean, envelope?:SegmentForceEnvelope): number {
  let lo = 0, hi = (car.maxSpeedKph / 3.6) ** 2;
  const upper = boundedForceState(hi, p, car, mu, vertical, 'lateral',envelope);
  if (Math.abs(upper.lateral) <= upper.lateralLimit) return Math.sqrt(hi);
  for (let k = 0; k < 35; k++) {
    const mid = (lo + hi) / 2, f = boundedForceState(mid, p, car, mu, vertical, 'lateral',envelope);
    if (Math.abs(f.lateral) <= f.lateralLimit) lo = mid;
    else hi = mid;
  }
  return Math.sqrt(lo);
}

function solveSpeeds(points: PathPoint[], car: VehicleProfile, mu: number, options: SimulationOptions) {
  const n = points.length, vertical = options.includeVerticalCurvature ?? false;
  const legacy=options.curvatureMode==='legacy-fitted';
  const geometries = points.map((p, i) => segmentGeometry(p, points[(i + 1) % n]));
  const envelopes=points.map((p,i)=>legacy?undefined:segmentForceEnvelope(p,points[(i+1)%n]));
  const speeds = points.map(p => lateralSpeedLimit(localGeometry(p), car, mu, vertical));
  // Enforce each segment's conservative curvature envelope at both endpoints too.
  for (let i = 0; i < n; i++) {
    const cap = lateralSpeedLimit(geometries[i], car, mu, vertical,envelopes[i]);
    speeds[i] = Math.min(speeds[i], cap);
    speeds[(i + 1) % n] = Math.min(speeds[(i + 1) % n], cap);
  }
  let iterations = 0, converged = false;
  const tolerance = options.toleranceMps ?? .00005;
  for (let pass = 0; pass < (options.maxIterations ?? 90); pass++) {
    let maximumChange = 0;
    // These bounds include the last-to-first edge on every pass: there is no standing start.
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, vi2 = speeds[i] ** 2, old = speeds[j], ds = points[i].ds;
      const startLimit=legacy?Infinity:boundedForceState(vi2,geometries[i],car,mu,vertical,'accel',envelopes[i]).maxAccel;
      // A segment has constant net acceleration. Its contact-force demand and
      // axle normal loads are affine in v²; checking both endpoints preserves
      // the convex friction-circle envelope throughout the segment. Average-v²
      // limits can otherwise overdraw an axle at the segment entrance.
      const feasible = (vj2: number) => (vj2 - vi2) / (2 * ds) <= Math.min(startLimit,boundedForceState(legacy?(vi2 + vj2) / 2:vj2, geometries[i], car, mu, vertical, 'accel',envelopes[i]).maxAccel) + 1e-8;
      if (!feasible(old ** 2)) {
        let lo = 0, hi = old ** 2;
        for (let k = 0; k < 28; k++) { const mid = (lo + hi) / 2; if (feasible(mid)) lo = mid; else hi = mid; }
        speeds[j] = Math.sqrt(lo);
        maximumChange = Math.max(maximumChange, old - speeds[j]);
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      const j = (i + 1) % n, vj2 = speeds[j] ** 2, old = speeds[i], ds = points[i].ds;
      const endLimit=legacy?Infinity:boundedForceState(vj2,geometries[i],car,mu,vertical,'brake',envelopes[i]).maxDecel;
      const feasible = (vi2: number) => (vi2 - vj2) / (2 * ds) <= Math.min(endLimit,boundedForceState(legacy?(vi2 + vj2) / 2:vi2, geometries[i], car, mu, vertical, 'brake',envelopes[i]).maxDecel) + 1e-8;
      if (!feasible(old ** 2)) {
        let lo = 0, hi = old ** 2;
        for (let k = 0; k < 28; k++) { const mid = (lo + hi) / 2; if (feasible(mid)) lo = mid; else hi = mid; }
        speeds[i] = Math.sqrt(lo);
        maximumChange = Math.max(maximumChange, old - speeds[i]);
      }
    }
    iterations = pass + 1;
    if (maximumChange < tolerance) { converged = true; break; }
  }
  return { speeds, geometries, iterations, converged };
}

const vehicleLineFits = new WeakMap<TrackDefinition, Map<string, VehicleLineFit>>();

function fitCache(track: TrackDefinition, vehicle: VehicleProfile, direction: TravelDirection, mu: number, options: SimulationOptions) {
  const { id: _id, name: _name, description: _description, assumptions: _assumptions, steeringRatio: _ratio, ...dynamics } = vehicle;
  const key = JSON.stringify([direction, dynamics, mu, options.marginM ?? .25, options.includeElevation !== false, options.includeBanking !== false, options.includeVerticalCurvature ?? false,options.curvatureMode??'trajectory']);
  let cache = vehicleLineFits.get(track);
  if (!cache) { cache = new Map(); vehicleLineFits.set(track, cache); }
  return {key,cache};
}

/** Restore only the ten-way initialization from a validated replay. The
 * physical key includes grip and direction, so changing either still searches.
 * The 1 m trajectory and all speed constraints are always solved after edits.
 */
export function retainVehicleFit(track: TrackDefinition, vehicle: VehicleProfile, direction: TravelDirection,
    grip: number, fit?: VehicleLineFit) {
  if (!fit || fit.method !== 'bounded-vehicle-time-search' || fit.searchSpacingM !== 4 ||
      fit.candidateCount !== 10 || ![fit.apexOffset,fit.anchorWeightScale,fit.distanceWeight].every(Number.isFinite)) return;
  const {key,cache}=fitCache(track,vehicle,direction,vehicle.frictionCoefficient*clamp(grip,.75,1.15),{});
  if (cache.has(key)) return;
  if (cache.size >= 32) cache.delete(cache.keys().next().value!);
  cache.set(key,{...fit});
}

/**
 * A small, reproducible time search chooses the vehicle's underlying line family.
 * It scores ten bounded choices with the same periodic force solver on a 4 m grid.
 * Manual line/pedal edits are then applied without rerunning this search: that keeps
 * a local edit local and makes brake/throttle comparisons retain identical geometry.
 * This is an initialization within a narrow family, not a global minimum-time solution.
 */
function fitVehicleLine(track: TrackDefinition, vehicle: VehicleProfile, direction: TravelDirection, mu: number, options: SimulationOptions,
    onProgress?:(completed:number)=>void): VehicleLineFit | undefined {
  if (!track.corners.length || !hasAxleParameters(vehicle)) return undefined;
  const {cache,key}=fitCache(track,vehicle,direction,mu,options);
  const cached = cache.get(key);
  if (cached) return cached;
  const searchOptions = { ...options, spacingM: 4, maxIterations: 90, toleranceMps: .00005 };
  const geometry = buildTrackGeometry(track, direction, searchOptions), setup = defaultLineSetup(direction);
  const shapes: LineShape[] = [DEFAULT_LINE_SHAPE];
  for (const distanceWeight of [0, .006, .04]) for (const apexOffset of [-.09, 0, .09]) shapes.push({anchorWeightScale:.35, distanceWeight, apexOffset});
  let selected = DEFAULT_LINE_SHAPE, best = Infinity, reference = Infinity;
  for (const [index, shape] of shapes.entries()) {
    const {points} = buildPath(geometry, vehicle, setup, searchOptions, shape);
    const solution = solveSpeeds(points, vehicle, mu, searchOptions);
    const time = solution.converged && solution.speeds.every(v => v > .1)
      ? points.reduce((sum, p, i) => sum + 2 * p.ds / (solution.speeds[i] + solution.speeds[(i + 1) % points.length]), 0) : Infinity;
    if (index === 0) reference = time;
    if (time < best - .0001) { best = time; selected = shape; }
    onProgress?.(index+1);
  }
  if (!Number.isFinite(best) || !Number.isFinite(reference)) return undefined;
  const result: VehicleLineFit = {method:'bounded-vehicle-time-search',...selected,candidateCount:shapes.length,searchSpacingM:4,referenceLapTimeS:reference,selectedLapTimeS:best};
  // Bounded cache accommodates editing multiple configurations without retaining all historical versions.
  if (cache.size >= 32) cache.delete(cache.keys().next().value!);
  cache.set(key, result);
  return result;
}

/** The live solver and offline replay decoder share all telemetry arithmetic. */
type SolvedPoint = Pick<PathPoint, 'index' | 'trackSM' | 'canonicalSM' | 'progress' | 'x' | 'y' | 'elevationM' |
  'offset' | 'curvature' | 'grade' | 'bankRad' | 'ds' | 'cornerId'>;
/** Derive both pedal values from the same net wheel demand for a full
 * sample or a plotted channel. Keep the arithmetic order bit-identical. */
export function pedalState(speed:number,nextSpeed:number,ds:number,vehicle:VehicleProfile,
    f:Pick<ForceState,'resistance'|'gravity'|'engineAccel'>) {
  const accel = (nextSpeed * nextSpeed - speed * speed) / (2 * ds);
  const tireAccel = accel + f.resistance + f.gravity;
  const throttlePct = tireAccel > 0 ? clamp(tireAccel / Math.max(1e-9, f.engineAccel) * 100, 0, 100) : 0;
  const brakePct = tireAccel < 0 ? clamp(-tireAccel / vehicle.maxBrakeDecelMps2 * 100, 0, 100) : 0;
  return {accel,tireAccel,throttlePct,brakePct};
}
export function solvedSample(p: SolvedPoint, vehicle: VehicleProfile, mu: number, steeringModel: SteeringModel, f: ForceState,
    speed: number, nextSpeed: number, timeS: number, sM: number): LapSample {
  const {accel,tireAccel,throttlePct,brakePct}=pedalState(speed,nextSpeed,p.ds,vehicle,f);
  const friction = vehicleFrictionSnapshot(tireAccel, f, vehicle, mu);
  const gripUsage = friction.utilization;
  const { roadWheelDeg, steeringWheelDeg } = estimateSteering(p.curvature, steeringModel);
  const segmentTimeS = 2 * p.ds / Math.max(.2, speed + nextSpeed);
  return {
    index: p.index, trackSM: p.trackSM, canonicalSM: p.canonicalSM, progress: p.progress, sM,
    x: p.x, y: p.y, elevationM: p.elevationM, lineOffsetM: p.offset,
    curvature1pm: p.curvature, gradeRad: p.grade, bankRad: p.bankRad,
    roadWheelDeg, steeringWheelDeg,
    speedMps: speed, speedKph: speed * 3.6, timeS, segmentLengthM: p.ds, segmentTimeS,
    longitudinalAccelMps2: accel, lateralAccelMps2: speed * speed * Math.cos(p.grade) ** 2 * p.curvature,
    availableGripMps2: f.grip, gripUsage, throttlePct, brakePct, physicalCornerId: p.cornerId, friction,
  };
}

export function simulateLap(track: TrackDefinition, vehicle: VehicleProfile, setup: LineSetup, options: SimulationOptions = {},
    captureSegments?: (segments: readonly SegmentGeometry[]) => void,
    onProgress?:(completed:number)=>void): LapResult {
  validateVehicle(vehicle);
  const steeringModel = resolveSteeringParameters(vehicle);
  const mu = vehicle.frictionCoefficient * clamp(setup.gripScale ?? 1, .75, 1.15);
  const vehicleLineFit = fitVehicleLine(track, vehicle, setup.direction, mu, options, onProgress);
  const geometry = buildTrackGeometry(track, setup.direction, options);
  onProgress?.(11);
  const { points, clearance, pathCurve } = buildPath(geometry, vehicle, setup, options, vehicleLineFit);
  onProgress?.(12);
  const solution = solveSpeeds(points, vehicle, mu, options), n = points.length;
  onProgress?.(13);
  captureSegments?.(solution.geometries);
  let timeS = 0, sM = 0, maximumViolation = 0, maximumGripUsage = 0;
  const samples: LapSample[] = points.map((p, i) => {
    const speed = solution.speeds[i], nextSpeed = solution.speeds[(i + 1) % n];
    const v2 = (speed * speed + nextSpeed * nextSpeed) / 2;
    const f = forceState(v2, solution.geometries[i], vehicle, mu, options.includeVerticalCurvature ?? false);
    const sample = solvedSample(p, vehicle, mu, steeringModel, f, speed, nextSpeed, timeS, sM);
    const accel = sample.longitudinalAccelMps2;
    maximumViolation = Math.max(maximumViolation, accel - f.maxAccel, -accel - f.maxDecel, Math.abs(f.lateral) - f.lateralLimit, 0);
    maximumGripUsage = Math.max(maximumGripUsage, sample.gripUsage);
    timeS += sample.segmentTimeS;
    sM += p.ds;
    return sample;
  });
  if (!Number.isFinite(timeS) || solution.speeds.some(v => v < .1)) throw new Error('The selected geometry/vehicle combination has no credible moving-lap solution.');
  const result: LapResult = {
    modelVersion: options.curvatureMode==='legacy-fitted'?'point-mass-1.3.1':MODEL_VERSION, curvatureMethod:options.curvatureMode??'trajectory', trackId: track.id, vehicleId: vehicle.id, direction: setup.direction,
    setup: structuredClone(setup), samples, corners: geometry.corners, sections: [], lapTimeS: timeS, steeringModel, vehicleLineFit,
    pathLengthM: sM, meanSpeedKph: sM / timeS * 3.6, maxSpeedKph: Math.max(...solution.speeds) * 3.6,
    diagnostics: {
      converged: solution.converged && maximumViolation < .01, iterations: solution.iterations,
      maximumConstraintViolationMps2: maximumViolation, maximumGripUsage, minimumBoundaryClearanceM: clearance,
    },
    assumptions: [
      'Deterministic quasi-static point-mass model; times and pedal traces are estimates, not real or in-game telemetry.',
      'Dry constant tire friction; no traffic, thermal effects, gearshift interruptions, tire load sensitivity, left/right load transfer or transient suspension response.',
      hasAxleParameters(vehicle) ? 'Quasi-static front/rear normal loads include CG height, wheelbase, static weight distribution and aero balance. Driven-axle combined grip limits propulsion; braking and AWD use ideal available-grip allocation. Drag acts through the CG.' : 'Legacy vehicle profile: aggregate driven-grip traction, without front/rear axle-load parameters.',
      vehicleLineFit ? 'Vehicle-aware line initialization scores ten bounded apex/curvature/path-length choices with the periodic lap solver on a 4 m grid. Manual line and pedal edits apply afterward. This limited search is not a globally optimized racing line.' : 'The line is a bounded continuous family of entry/apex/exit choices; it is not a globally optimized racing line.',
      options.curvatureMode==='legacy-fitted'?'Legacy benchmark: the point-mass-1.3.1 path and 16 m fitted curvature are retained for historical comparison only.':'One periodic C2 trajectory drives map, 3D camera and dynamics. Curvature is differentiated from that trajectory and each segment uses its continuous curvature extrema. Smooth corridor saturation avoids fine-grid clipping kinks; default stations are about 1 m apart.',
      'Throttle and brake percentages reconstruct required wheel force; they do not reproduce a particular game’s pedal calibration.',
      'Controls switch instantaneously in this point-mass model; brief pedal pulses are idealized optimization artifacts, not recommended driving instructions.',
      `Steering is a no-slip bicycle-model estimate: atan(wheelbase × fitted curvature), using ${steeringModel.wheelbaseM.toFixed(2)} m and ${steeringModel.steeringRatio}:1. Positive means left. Tire slip, understeer/oversteer, compliance and steering lock are not modeled.`,
      ...(steeringModel.usesFallback ? ['The vehicle omits a steering parameter; the explicit generic legacy fallback is 2.70 m wheelbase and 14:1 ratio for missing fields.'] : []),
      options.includeVerticalCurvature ? 'Vertical-curvature loading is enabled and depends strongly on elevation fidelity.' : 'Road grade and supplied banking are modeled; crest/dip compression is omitted without surveyed elevation.',
      ...track.modelNotes, ...vehicle.assumptions,
    ],
  };
  // The station positions in the solved samples are identical to those
  // used for the speed solve. Interpolate the section table and replay
  // from that same path without fitting the three splines a second time.
  lapCurves.set(result,pathCurve);
  result.sections = geometry.corners.map((corner, i) => {
    const start = corner.startM / track.lengthM;
    const end = geometry.corners[(i + 1) % geometry.corners.length].startM / track.lengthM;
    const startFrame = sampleLapAtProgress(result, start), endFrame = sampleLapAtProgress(result, end);
    const exitFrame = sampleLapAtProgress(result, corner.endM / track.lengthM);
    const speedsInCorner = samples.filter(p => contains(p.trackSM, corner.startM, corner.endM, track.lengthM)).map(p => p.speedKph);
    return {
      id: corner.id, label: corner.label, physicalCornerId: corner.id, startProgress: start, endProgress: end,
      timeS: geometry.corners.length === 1 ? timeS : wrap(endFrame.timeS - startFrame.timeS, timeS),
      minimumSpeedKph: Math.min(startFrame.speedKph, exitFrame.speedKph, ...speedsInCorner),
      entrySpeedKph: startFrame.speedKph, exitSpeedKph: exitFrame.speedKph,
    };
  });
  return result;
}

export function compareLaps(track: TrackDefinition, vehicle: VehicleProfile, baseSetup: LineSetup, candidateSetup: LineSetup, options: SimulationOptions = {}): LapComparison {
  const base = simulateLap(track, vehicle, baseSetup, options), candidate = simulateLap(track, vehicle, candidateSetup, options);
  return compareLapResults(base, candidate);
}

/** Reuse a memoized baseline while only recomputing the candidate during slider edits. */
export function compareLapResults(base: LapResult, candidate: LapResult): LapComparison {
  return {
    base, candidate, deltaTimeS: candidate.lapTimeS - base.lapTimeS,
    deltaPercent: (candidate.lapTimeS / base.lapTimeS - 1) * 100,
    sections: base.sections.map(section => {
      const other = candidate.sections.find(s => s.id === section.id);
      return { id: section.id, label: section.label, baseTimeS: section.timeS, candidateTimeS: other?.timeS ?? 0, deltaTimeS: (other?.timeS ?? 0) - section.timeS };
    }),
  };
}

const lapCurves = new WeakMap<LapResult, PeriodicPath>();
export interface ReplayIndex {
  times:Float64Array;
  lengthM:number;
  read:(index:number)=>LapSample;
  columns:SpatialColumns;
}
const replayIndex=new WeakMap<LapResult,ReplayIndex>();
/** Reuse the convergence counts from the solved path in a packed replay.
 * The main thread can then rebuild a short window around a seek. */
export function curvePasses(lap:LapResult):[number,number,number] {
  const {x,y,z}=curveForLap(lap);
  return [x.iterations,y.iterations,z.iterations];
}
export function prepareCurve(lap:LapResult,passes?:readonly number[],index?:ReplayIndex) {
  if(!Array.isArray(passes)||passes.length!==3||
     !passes.every(value=>Number.isInteger(value)&&value>=1&&value<=60))return;
  if(index)replayIndex.set(lap,index);
  lapCurves.set(lap,new PeriodicPath(index?.columns??lap.samples,undefined,passes));
}
function curveForLap(lap: LapResult): PeriodicPath {
  let curve = lapCurves.get(lap);
  if (!curve) { curve = new PeriodicPath(lap.samples); lapCurves.set(lap, curve); }
  return curve;
}

function interpolateFrame(lap: LapResult, index: number, parameter: number, playbackTimeS: number): LapFrame {
  const table=replayIndex.get(lap),n=table?.times.length??lap.samples.length;
  const a=table?table.read(index):lap.samples[index];
  const j=(index+1)%n,b=table?table.read(j):lap.samples[j];
  const length=table?.lengthM??(lap.samples[1].trackSM*n);
  const t = clamp(parameter, 0, 1), curve = curveForLap(lap), point = curve.segment(index, t);
  const distance = curve.length(index, t), distanceFraction = clamp(distance / a.segmentLengthM, 0, 1);
  const speed = Math.sqrt(Math.max(0, lerp(a.speedMps ** 2, b.speedMps ** 2, distanceFraction)));
  const elapsed = t === 0 ? 0 : 2 * distance / Math.max(.2, a.speedMps + speed);
  const progress = wrap((index + t) / n, 1);
  const sM = a.sM + distance;
  const interpolate = (key: keyof LapSample) => lerp(a[key] as number, b[key] as number, t);
  const curvature1pm = lap.curvatureMethod==='trajectory'?trajectoryCurvatureAt(curve,index,t):interpolate('curvature1pm');
  const steeringModel = lap.steeringModel ?? resolveSteeringParameters({});
  return {
    ...a, progress, trackSM: progress * length,
    canonicalSM: lap.direction === 'forward' ? progress * length : wrap(1 - progress, 1) * length,
    sM, x: point.x.value, y: point.y.value, elevationM: point.z.value,
    lineOffsetM: interpolate('lineOffsetM'), curvature1pm,
    gradeRad: Math.atan2(point.z.first, Math.hypot(point.x.first, point.y.first)), bankRad: interpolate('bankRad'),
    ...estimateSteering(curvature1pm, steeringModel),
    speedMps: speed, speedKph: speed * 3.6, timeS: wrap(a.timeS + elapsed, lap.lapTimeS),
    // Segment forces are constant in the integration; preserve them instead of inventing pedal ramps.
    throttlePct: a.throttlePct, brakePct: a.brakePct,
    playbackTimeS, headingRad: Math.atan2(point.y.first, point.x.first),
  };
}

export function sampleLapAtProgress(lap: LapResult, progress: number): LapFrame {
  const p = wrap(progress, 1), location = p * (replayIndex.get(lap)?.times.length??lap.samples.length), index = Math.floor(location);
  const frame = interpolateFrame(lap, index, location - index, 0);
  frame.playbackTimeS = frame.timeS;
  return frame;
}

export function sampleLapAtTime(lap: LapResult, elapsedSeconds: number): LapFrame {
  const t = wrap(elapsedSeconds, lap.lapTimeS);
  const series=replayIndex.get(lap);
  let lo=0,hi=(series?.times.length??lap.samples.length)-1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if ((series?series.times[mid]:lap.samples[mid].timeS) <= t) lo = mid;
    else hi = mid - 1;
  }
  const sample=series?series.read(lo):lap.samples[lo],elapsed=t-sample.timeS;
  const distance = sample.speedMps * elapsed + .5 * sample.longitudinalAccelMps2 * elapsed ** 2;
  const parameter = curveForLap(lap).parameterAtDistance(lo, distance, sample.segmentLengthM);
  return interpolateFrame(lap, lo, parameter, t);
}
