import type {
  CenterlineSample, CornerDefinition, GeometrySample, LapComparison, LapFrame, LapResult, LapSample,
  LineParameters, LineSetup, OrientedCorner, OrientedTrackGeometry, SimulationOptions,
  SteeringEstimate, SteeringModel, TrackDefinition, TravelDirection, VehicleProfile, VehicleLineFit,
} from './schema';
import { PeriodicPath, PeriodicSpline, type SpatialColumns } from './periodicCurve';
import {inConditions} from './conditions';
import {localBank,surfaceHeight} from './crossfall';
import {racingOffsets} from './racingSpline';
import {rampBrakeOnsets} from './brakeRamp';
import {pedalEnvelope,pedalState} from './pedalEnvelope';
export {pedalState} from './pedalEnvelope';
import {wingOpening} from './straightMode';
import { elevationAt, validateElevationProfile } from './elevation';
import { AIR_DENSITY, hasAxleParameters, vehicleForceState as forceState, vehicleFrictionSnapshot, liftPerSpeedSquared, lateralCapacity } from './vehicleDynamics';
import type { ForceState, SegmentGeometry } from './vehicleDynamics';
import { smoothCorridorLimit, trajectoryCurvatureAt, trajectoryBounds } from './trajectoryGeometry';

const DEG = Math.PI / 180;
export const MODEL_VERSION = 'point-mass-2.0.0';
export const DEFAULT_TRAJECTORY_SPACING_M = 1;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const wrap = (x: number, period: number) => ((x % period) + period) % period;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const parameterRanges: Record<keyof LineParameters, { min: number; max: number; step: number }> = {
  apexShift: { min: -.35, max: .35, step: .01 },
  entryWidth: { min: 0, max: 1, step: .01 },
  turnInShift: {min: -.3, max:.3, step:.01},
  apexWidth: {min:0,max:1,step:.01},
  exitShift: {min:-.3,max:.3,step:.01},
  straightBias: {min:-1,max:1,step:.01},
  exitWidth: { min: 0, max: 1, step: .01 },
  lineBias: { min: -.4, max: .4, step: .01 },
  brakeUtilization: { min: .55, max: 1, step: .01 },
  throttleUtilization: { min: .55, max: 1, step: .01 },
  liftDistanceM:{min:0, max:100, step:1},
  throttleRiseS:{min:.10, max:1.5, step:.01},
  brakeReleaseS:{min:.10, max:1, step:.01},
};

export function defaultLineSetup(direction: TravelDirection = 'forward'): LineSetup {
  return {
    direction,
    global: { apexShift: .05, entryWidth: .82, exitWidth: .82, apexWidth:.78, turnInShift:0, exitShift:0, straightBias:0, lineBias: 0, brakeUtilization: 1, throttleUtilization: 1, liftDistanceM:0,throttleRiseS:.28,brakeReleaseS:.25 },
    corners: {},
  };
}
export const defaultSetup = defaultLineSetup;

/** Neutral targets for edits around a solved spatial guide. */
export function guideSetup(spline:NonNullable<LineSetup['spline']>):LineSetup {
  const setup=defaultLineSetup(spline.direction);
  Object.assign(setup.global,{apexShift:0,entryWidth:.92,apexWidth:.92,exitWidth:.92});
  return {...setup,spline};
}

/** Generic and explicit defaults preserve older vehicle-profile exports without inventing measured specifications. */
export const LEGACY_STEERING_PARAMETERS = Object.freeze({ wheelbaseM: 2.7, steeringRatio: 14 });

export function resolveSteeringParameters(vehicle: Pick<VehicleProfile, 'wheelbaseM' | 'steeringRatio' | 'understeerDegPerG'>): SteeringModel {
  const wheelbaseM = vehicle.wheelbaseM ?? LEGACY_STEERING_PARAMETERS.wheelbaseM;
  const steeringRatio = vehicle.steeringRatio ?? LEGACY_STEERING_PARAMETERS.steeringRatio;
  if (!Number.isFinite(wheelbaseM) || wheelbaseM <= 0 || !Number.isFinite(steeringRatio) || steeringRatio <= 0) {
    throw new Error('Steering wheelbase and ratio must be finite and positive.');
  }
  const understeerDegPerG=vehicle.understeerDegPerG??0;
  if(!Number.isFinite(understeerDegPerG)||understeerDegPerG<0||understeerDegPerG>2)
    throw new Error('Understeer gradient must be between 0 and 2 degrees per g.');
  return { method: understeerDegPerG?'steady-state-bicycle':'kinematic-bicycle',
    ...(understeerDegPerG?{understeerDegPerG}:{}),wheelbaseM,steeringRatio,positiveDirection:'left',
    usesFallback:vehicle.wheelbaseM===undefined||vehicle.steeringRatio===undefined };
}

/** Quasi-steady single-track relation. Use lateral demand in the road plane,
 * including bank relief. The extra angle represents the difference in slip
 * between axles. It cannot create any more tyre force. */
export function estimateSteering(curvature1pm:number,
    parameters:Pick<SteeringModel,'wheelbaseM'|'steeringRatio'|'understeerDegPerG'>,
    speedMps=0,gradeRad=0,bankRad=0):SteeringEstimate {
  let roadWheelDeg=Math.atan(parameters.wheelbaseM*curvature1pm)/DEG;
  if(parameters.understeerDegPerG){
    const c=Math.cos(gradeRad);
    const lateralG=(speedMps*c)**2*curvature1pm*Math.cos(bankRad)/9.80665-c*Math.sin(bankRad);
    roadWheelDeg+=parameters.understeerDegPerG*lateralG;
  }
  return {roadWheelDeg,steeringWheelDeg:roadWheelDeg*parameters.steeringRatio};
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
    if (![p.u, p.x, p.y, p.elevationM, p.widthLeftM, p.widthRightM, p.bankDeg, p.crossfallRate1pm ?? 0].every(Number.isFinite)) throw new Error('Track samples must contain finite numeric fields.');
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
  for(const v of [vehicle.straightDragReduction,vehicle.straightDownforceReduction,vehicle.tireLoadSensitivity]){
    if(v!==undefined&&(!Number.isFinite(v)||v<0||v>=1))throw new Error('Tyre and wing factors must be in [0,1).');
  }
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
    crossfallRate1pm: lerp(p0.crossfallRate1pm??0, p1.crossfallRate1pm??0, t),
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
      wingFraction:wingOpening(track.id,direction,i/n*track.lengthM,track.lengthM),
      x: xs[i], y: ys[i], elevationM: options.includeElevation === false ? 0 : zs[i],
      widthLeftM: reverse ? p.widthRightM : p.widthLeftM,
      widthRightM: reverse ? p.widthLeftM : p.widthRightM,
      bankRad: options.includeBanking === false ? 0 : (reverse ? -p.bankDeg : p.bankDeg) * DEG,
      crossfallRate1pm: options.includeBanking === false ? 0 : p.crossfallRate1pm,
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
      { s: wrap(c.startM+span*Math.min(apexRatio-.09,p.turnInShift),L), offset: clamp(sign * (-p.entryWidth + p.lineBias * .5), -.97, .97) },
      { s: wrap(c.startM + span * apexRatio, L), offset: clamp(sign * (p.apexWidth + p.lineBias * .4), -.97, .97) },
      { s: wrap(c.endM+span*Math.max(apexRatio-.91,p.exitShift),L), offset: clamp(sign * (-p.exitWidth + p.lineBias * .5), -.97, .97) },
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
  liftDistanceM:number; throttleRiseS:number; brakeReleaseS:number;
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
    const nz = -Math.tan(p.bankRad);
    diagonal[i] = (6 + 2 * distanceWeight) * (1 + nz ** 2) + weights[i];
    preconditioner[i] = 6 + 2 * distanceWeight + weights[i];
    rhs[i] = -(p.normalX * x + p.normalY * y + nz * z) + weights[i] * initial[i];
    const alignment = (q: GeometrySample) => p.normalX * q.normalX + p.normalY * q.normalY - nz * Math.tan(q.bankRad);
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

/** Cover a wrapped interval plus one candidate on either side. Keep the
 * inclusive test for endpoints exactly on a sample despite round-off. */
function eachCornerStation(samples: readonly {trackSM:number}[], start:number,end:number,
    length:number, visit:(index:number)=>void){
  const n=samples.length;
  const first=Math.floor(wrap(start,length)*n/length)-1;
  const count=Math.min(n,Math.ceil(wrap(end-start,length)*n/length)+4);
  for(let k=first;k<first+count;k++){
    const i=(k+n)%n;
    if(contains(samples[i].trackSM,start,end,length))visit(i);
  }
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

/** Only independent straights have a free lateral target. In a linked
 * pair the next entry and the preceding exit already share that road. */
export function straightAfter(corners:OrientedCorner[],i:number,lengthM:number) {
  const current=corners[i],next=corners[(i+1)%corners.length];
  if(!current || !next)return 0;
  const gap=wrap(next.startM-current.endM,lengthM);
  return gap>35 && gap<wrap(next.apexM-current.endM,lengthM)?gap:0;
}

interface LinePath { points:PathPoint[]; clearance:number; pathCurve:PeriodicPath }

/** One entry per solver worker. A pedal edit changes the acceleration
 * constraints without moving the car. Keep the last path only. Its inputs
 * include both road grids and every control affecting lateral position. */
let lastPath: {
  road:OrientedTrackGeometry; reference:OrientedTrackGeometry;
  key:string; path:LinePath;
} | undefined;

function applyPedals(points:PathPoint[], geometry:OrientedTrackGeometry, params:LineParameters[], setup:LineSetup) {
  const apexOrder=[...geometry.corners].sort((a,b)=>a.apexM-b.apexM);
  const fallback=effectiveParameters(setup,'');
  let j=0;
  for (const point of points) {
    while(j<apexOrder.length&&apexOrder[j].apexM<point.trackSM)j++;
    const before=apexOrder[j===0?apexOrder.length-1:j-1];
    const after=apexOrder[j===apexOrder.length?0:j];
    const entry=params[(after?.directionIndex??0)-1]??fallback;
    const exit=params[(before?.directionIndex??0)-1]??fallback;
    point.brakeUtil=entry.brakeUtilization;
    point.throttleUtil=exit.throttleUtilization;
    point.liftDistanceM=entry.liftDistanceM;
    point.brakeReleaseS=entry.brakeReleaseS;
    point.throttleRiseS=exit.throttleRiseS;
  }
}

function buildPath(geometry: OrientedTrackGeometry, vehicle: VehicleProfile, setup: LineSetup, options: SimulationOptions, shape: LineShape = DEFAULT_LINE_SHAPE,reference=geometry,
    guard?:()=>OrientedTrackGeometry,widths?:readonly CenterlineSample[]): LinePath {
  const margin = options.marginM ?? .25;
  const legacy=options.curvatureMode==='legacy-fitted';
  const anchors = makeAnchors(geometry, setup, shape), n = geometry.samples.length, L = geometry.lengthM;
  const params=geometry.corners.map(c=>effectiveParameters(setup,c.id));
  const links=geometry.corners.flatMap((c,i)=>{
    const gap=straightAfter(geometry.corners,i,L);
    return gap&&params[i].straightBias!==0?[{from:c.endM,gap,bias:params[i].straightBias}]:[];
  });
  const key=setup.spline?JSON.stringify([setup.spline.knots,vehicle.widthM,margin,legacy,anchors,links]):'';
  if(key&&lastPath?.road===geometry&&lastPath.reference===reference&&lastPath.key===key){
    // The samples, segments and telemetry returned to callers are independent
    // records. Only the private point buffer carries these two mutable limits.
    applyPedals(lastPath.path.points,geometry,params,setup);
    return lastPath.path;
  }
  const leftWidths = geometry.samples.map(p => p.widthLeftM - vehicle.widthM / 2 - margin);
  const rightWidths = geometry.samples.map(p => p.widthRightM - vehicle.widthM / 2 - margin);
  const linkOffset=(s:number)=>{
    for(const {from,gap,bias} of links){
      const d=wrap(s-from,L);
      if(d<gap)return bias*Math.sin(Math.PI*d/gap)**2;
    }
    return 0;
  };
  let offsets:number[];
  if(setup.spline){
    const base=makeAnchors(geometry,guideSetup(setup.spline),DEFAULT_LINE_SHAPE);
    const moved=links.length||anchors.length!==base.length||anchors.some((a,i)=>a.s!==base[i].s||a.offset!==base[i].offset);
    const adjust=moved?(s:number)=>anchorOffset(anchors,s,L)-anchorOffset(base,s,L)+linkOffset(s):undefined;
    offsets=racingOffsets(setup.spline,reference,geometry,leftWidths,rightWidths,adjust,guard?.(),widths);
  }else{
    const normalized=smoothPeriodic(geometry.samples.map(p=>anchorOffset(anchors,p.trackSM,L)+linkOffset(p.trackSM)),Math.max(1,Math.round(3*(4/(L/n))**2)));
    const refinedOffsets=refineOffsets(geometry,normalized.map((d,i)=>d*(d>=0?leftWidths[i]:rightWidths[i])),anchors,leftWidths,rightWidths,shape.anchorWeightScale,shape.distanceWeight,legacy);
    offsets=legacy?refinedOffsets:refinedOffsets.map((offset,i)=>smoothCorridorLimit(offset,-.97*rightWidths[i],.97*leftWidths[i]));
  }
  const cornerAt=new Array<string|null>(n).fill(null);
  for(const c of geometry.corners)eachCornerStation(geometry.samples,c.startM,c.endM,L,i=>{cornerAt[i]??=c.id;});
  let clearance = Infinity;
  const points: PathPoint[] = geometry.samples.map((p, i) => {
    const left = p.widthLeftM - vehicle.widthM / 2 - margin;
    const right = p.widthRightM - vehicle.widthM / 2 - margin;
    if (left <= 0 || right <= 0) throw new Error('The vehicle does not fit the supplied road half-widths and margin.');
    const offset = offsets[i];
    clearance = Math.min(clearance, p.widthLeftM - offset - vehicle.widthM / 2, p.widthRightM + offset - vehicle.widthM / 2);
    return {
      ...p, x: p.x + p.normalX * offset, y: p.y + p.normalY * offset,
      // Lateral movement on a bank also changes height, using the given cross-slope convention.
      elevationM: surfaceHeight(p,offset),
      bankRad: localBank(p.bankRad,offset,p.crossfallRate1pm),
      offset, ds: 0, curvature: 0, curvatureEnvelope:0, curvatureMinimum:0, curvatureMaximum:0,
      grade: 0, gradeMinimum:0, gradeMaximum:0, verticalCurvature: 0,
      brakeUtil: 1, throttleUtil: 1, liftDistanceM:0,throttleRiseS:.28,brakeReleaseS:.25, cornerId: cornerAt[i],
    };
  });
  const pathCurve = new PeriodicPath(points);
  for (let i = 0; i < n; i++) {
    const b = points[i], c = points[(i + 1) % n];
    const curve = pathCurve.segment(i, 0), horizontal = Math.hypot(curve.x.first, curve.y.first);
    b.ds = Math.max(.02, pathCurve.length(i));
    // Segment-average grade conserves gravitational potential in the speed solve.
    b.grade = Math.asin(clamp((c.elevationM - b.elevationM) / b.ds, -1, 1));
    const horizontalSecond = horizontal > 1e-8 ? (curve.x.first * curve.x.second + curve.y.first * curve.y.second) / horizontal : 0;
    b.verticalCurvature = (horizontal * curve.z.second - curve.z.first * horizontalSecond) / Math.max(1e-8, (horizontal * horizontal + curve.z.first ** 2) ** 1.5);
    if(!legacy){
      const bounds=trajectoryBounds(pathCurve,i,curve);
      b.curvature=bounds.initial;
      b.curvatureEnvelope=bounds.envelope;
      b.curvatureMinimum=bounds.minimum;
      b.curvatureMaximum=bounds.maximum;
      b.gradeMinimum=bounds.gradeMinimum;
      b.gradeMaximum=bounds.gradeMaximum;
    }
  }
  if(legacy)for(let i=0;i<n;i++)points[i].curvature=fittedCurvature(points,i);
  if(legacy)for(let i=0;i<n;i++)points[i].curvatureEnvelope=Math.abs(points[i].curvature)>=Math.abs(points[(i+1)%n].curvature)?points[i].curvature:points[(i+1)%n].curvature;
  applyPedals(points,geometry,params,setup);
  const path={points,clearance,pathCurve};
  if(key)lastPath={road:geometry,reference,key,path};
  return path;
}

function localGeometry(p: PathPoint): SegmentGeometry {
  return { curvature: p.curvature, grade: p.grade, bank: p.bankRad, verticalCurvature: p.verticalCurvature, brakeUtil: p.brakeUtil, throttleUtil: p.throttleUtil,wingFraction:p.wingFraction };
}

function segmentGeometry(a: PathPoint, b: PathPoint): SegmentGeometry {
  return {
    curvature: a.curvatureEnvelope,
    wingFraction:a.wingFraction,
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
  const p=a[0]*b[0],q=a[0]*b[1],r=a[1]*b[0],s=a[1]*b[1];
  return [Math.min(p,q,r,s),Math.max(p,q,r,s)];
}
function trigInterval(low:number,high:number,cosine:boolean):Interval{
  if(low===0&&high===0)return cosine?[1,1]:[0,0];
  const f=cosine?Math.cos:Math.sin;
  const a=f(low),b=f(high);
  let minimum=Math.min(a,b),maximum=Math.max(a,b);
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
  const boundedGeometry:SegmentGeometry={brakeUtil:p.brakeUtil,throttleUtil:p.throttleUtil,wingFraction:p.wingFraction,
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
  const lift=liftPerSpeedSquared(car,p.wingFraction);
  const cosGrade=Math.cos(p.grade), sinBank=Math.sin(p.bank), cosBank=Math.cos(p.bank);
  const k=cosGrade**2*p.curvature;
  const normal0=envelope?.normalMinimum??G*cosGrade*cosBank;
  const normal1=(envelope?.normalSpeedMinimum??k*sinBank)+(vertical?p.verticalCurvature:0);
  const lateral0=envelope?.lateralMinimum??-G*cosGrade*sinBank;
  const lateral1=envelope?.lateralSpeedMinimum??k*cosBank;
  function feasible(v2:number) {
    const aero=v2*lift;
    const normal=Math.max(0,normal0+v2*normal1+aero);
    const lateral=Math.abs(lateral0+v2*lateral1);
    const demand=envelope?Math.max(lateral,Math.abs(envelope.lateralMaximum+v2*envelope.lateralSpeedMaximum)):lateral;
    return demand<=lateralCapacity(car,mu,normal,aero);
  }
  let lo = 0, hi = (car.maxSpeedKph / 3.6) ** 2;
  if (feasible(hi)) return Math.sqrt(hi);
  for (let k = 0; k < 35; k++) {
    const mid = (lo + hi) / 2;
    if (feasible(mid)) lo = mid;
    else hi = mid;
  }
  return Math.sqrt(lo);
}

/** Largest feasible squared speed. The known endpoint bounds the solution
 * before a second force query is necessary. A safeguarded secant step is
 * especially effective on power-limited straights. At sharp grip transitions
 * fall back to bisection and always return the feasible side. */
function reachableEnergy(previous: number, cap: number, distance: number, limit: (v2: number) => number,
    legacy: boolean) {
  const twiceDistance = 2 * distance;
  const fixed = legacy ? Infinity : limit(previous);
  const residual = (e: number) => e - previous - twiceDistance *
    (Math.min(fixed, limit(legacy ? (e + previous) * .5 : e)) + 1e-8);
  let hi = Math.min(cap, previous + twiceDistance * (fixed + 1e-8));
  if (hi <= 0) return 0;
  let err = residual(hi);
  if (err <= 1e-11) return hi;
  let lo = 0;
  if (!legacy) {
    // A secant initialized by the slope of the energy term. A sharp
    // curvature peak can change which axle limits the available force.
    let next = Math.max(0, hi - err);
    let x = hi, y = err;
    for (let k = 0; k < 6; k++) {
      const delta = residual(next);
      if (delta <= 0) {
        lo = next;
        if (delta >= -1e-6) return lo;
      } else {
        hi = next;
        err = delta;
      }
      if (hi - lo < 1e-6) return lo;
      const candidate = next - delta * ((next - x) / (delta - y));
      x = next; y = delta;
      if (!(candidate > lo && candidate < hi)) {
        if (err <= 1e-8 && hi - lo > 1e-6) next = hi - 1e-6;
        else break;
      } else next = candidate;
    }
  }
  for (let k = 0; k < 28; k++) {
    const mid = (lo + hi) * .5;
    if (residual(mid) <= 0) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** At high lateral load on a slope, tightening the allowed pedal input
 * can leave almost no overlap between acceleration and braking bounds.
 * Repeated forward and backward sweeps then approach one another very
 * slowly. Solve just that pair for a compatible entry energy. The exit
 * uses the same reachability calculation as the main loop. A final full
 * sweep still checks both neighbours and the wraparound segment.
 */
function compatibleEntry(upper:number, exitCap:number, ds:number,
  drive:(energy:number)=>number, brake:(energy:number)=>number) {
  const compatible=(entry:number)=>{
    const exit=reachableEnergy(entry,exitCap,ds,drive,false);
    return exit>0 && entry-exit<=2*ds*(Math.min(brake(exit),brake(entry))+1e-8);
  };
  if(compatible(upper))return upper;
  let step=Math.max(upper*1e-5,1e-6),lo=upper-step,hi=upper;
  while(lo>0&&!compatible(lo)){
    hi=lo;
    step*=2;
    lo=upper-step;
  }
  // If the local problem could not be bracketed, keep shrinking with
  // the ordinary sweeps. Never declare a lap solved on this basis.
  if(lo<=0)return upper;
  for(let k=0;k<30 && hi-lo>1e-8;k++){
    const mid=(lo+hi)*.5;
    if(compatible(mid))lo=mid;
    else hi=mid;
  }
  return lo;
}

function solveSpeeds(points: PathPoint[], car: VehicleProfile, mu: number, options: SimulationOptions) {
  const n = points.length, vertical = options.includeVerticalCurvature ?? false;
  const legacy=options.curvatureMode==='legacy-fitted';
  const geometries = points.map((p, i) => segmentGeometry(p, points[(i + 1) % n]));
  if(legacy)for(const segment of geometries)segment.legacyTraction=true;
  const envelopes=points.map((p,i)=>legacy?undefined:segmentForceEnvelope(p,points[(i+1)%n]));
  const speeds = points.map(p => lateralSpeedLimit(localGeometry(p), car, mu, vertical));
  // Enforce each segment's conservative curvature envelope at both endpoints too.
  for (let i = 0; i < n; i++) {
    const cap = lateralSpeedLimit(geometries[i], car, mu, vertical,envelopes[i]);
    speeds[i] = Math.min(speeds[i], cap);
    speeds[(i + 1) % n] = Math.min(speeds[(i + 1) % n], cap);
  }
  // Most segments keep the same endpoints after the first acceleration
  // and braking passes. A segment is fixed only after a pass did not
  // change its cap. If either neighbour moves, re-evaluate both limits.
  // Coasting gives a cheap one-sided test. If a segment is already
  // losing energy faster than the worst passive losses, its positive
  // propulsion bound cannot reduce the next speed. On the backward pass
  // gravity alone bounds the minimum available deceleration.
  const drag=.5*AIR_DENSITY*car.dragCoefficientAreaM2/car.massKg;
  const lift=liftPerSpeedSquared(car);
  let repetitions=0;
  let caps:ReturnType<typeof pedalEnvelope>|undefined;
  const forwards=new Float64Array(2*n).fill(NaN);
  const backwards=new Float64Array(2*n).fill(NaN);
  let iterations = 0, converged = false, rampCount = 0, stableSweeps = 0;
  function driveLimit(i:number,e:number){
    const f=boundedForceState(e,geometries[i],car,mu,vertical,'accel',envelopes[i]);
    return f.maxAccel-(caps&&caps.gas[i]<1?Math.max(0,f.propulsion-caps.gas[i]*f.engineAccel):0);
  }
  function brakeLimit(i:number,e:number){
    const f=boundedForceState(e,geometries[i],car,mu,vertical,'brake',envelopes[i]);
    return f.maxDecel-(caps&&caps.brake[i]<1?Math.max(0,f.braking-caps.brake[i]*car.maxBrakeDecelMps2):0);
  }
  const tolerance = options.toleranceMps ?? .00005;
  for (let pass = 0; pass < (options.maxIterations ?? 90); pass++) {
    let maximumChange = 0;
    // These bounds include the last-to-first edge on every pass: there is no standing start.
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, vi2 = speeds[i] ** 2, old = speeds[j], ds = points[i].ds;
      if(forwards[2*i]===vi2 && forwards[2*i+1]===old)continue;
      // Use both endpoint speeds. An average alone can miss an axle
      // constraint during corner entry.
      forwards[2*i]=vi2;
      forwards[2*i+1]=old;
      if(!legacy&&old<speeds[i]){
        const p=geometries[i],e=envelopes[i];
        const verticalRate=vertical?Math.abs(p.verticalCurvature):0;
        const slope=e?.gravityMaximum??0;
        // If the lower normal envelope is negative, the rolling spread
        // can exceed the upper normal load. Leave those cases to the solver.
        const normal=e?.normalMinimum??G;
        const rate=e?.normalSpeedMinimum??0;
        const upper=G+vi2*(lift+Math.abs(e?.normalSpeedMaximum??0)+verticalRate);
        const losses=vi2*drag+car.rollingResistanceCoefficient*upper+slope;
        if(normal>vi2*(Math.abs(rate)+verticalRate) && old*old<vi2-2*ds*losses-1e-8)continue;
      }
      speeds[j] = Math.sqrt(reachableEnergy(vi2,old**2,ds,e=>driveLimit(i,e),legacy));
      maximumChange = Math.max(maximumChange, old - speeds[j]);
    }
    for (let i = n - 1; i >= 0; i--) {
      const j = (i + 1) % n, vj2 = speeds[j] ** 2, old = speeds[i], ds = points[i].ds;
      if(backwards[2*i]===vj2 && backwards[2*i+1]===old)continue;
      backwards[2*i]=vj2;
      backwards[2*i+1]=old;
      if(!legacy&&old*old<vj2+2*ds*(envelopes[i]?.gravityMinimum??0)-1e-8)continue;
      let upper=reachableEnergy(vj2,old**2,ds,e=>brakeLimit(i,e),legacy);
      if(!legacy&&stableSweeps>=4&&upper<old**2-1e-7&&forwards[2*i+1]>speeds[j]+1e-8){
        upper=compatibleEntry(upper,vj2,ds,e=>driveLimit(i,e),e=>brakeLimit(i,e));
      }
      speeds[i]=Math.sqrt(upper);
      maximumChange = Math.max(maximumChange, old - speeds[i]);
    }
    iterations = pass + 1;
    stableSweeps++;
    if (maximumChange < tolerance) {
      stableSweeps=0;
      // Approximately 0.22 s from zero to full commanded brake effort.
      // This is an assumed actuator scale, not measured pedal pressure.
      if (!legacy && rampCount++ < 3 && rampBrakeOnsets(points, speeds, 4.5 * car.maxBrakeDecelMps2) > 1e-9) continue;
      if (!legacy && repetitions++ < 3) {
        caps=pedalEnvelope(points,geometries,speeds,car,vertical,(i,drive,brake)=>{
          // A lower ceiling can affect a previously fixed segment. Its
          // neighbours are invalidated automatically if an endpoint moves.
          if(drive)forwards[2*i]=NaN;
          if(brake)backwards[2*i]=NaN;
        },caps?.coasting);
        if(caps.tightened){rampCount=0;continue;}
      }
      converged = true; break;
    }
  }
  return { speeds, geometries, iterations, converged };
}

const vehicleLineFits = new WeakMap<TrackDefinition, Map<string, VehicleLineFit>>();

// Immutable road samples are shared only inside the engine. Public callers
// of buildTrackGeometry still receive their own objects. Keep enough grids
// for a paired direction comparison at production and validation spacing.
const solverRoads = new WeakMap<TrackDefinition,Map<string,OrientedTrackGeometry>>();
function solverRoad(track:TrackDefinition, direction:TravelDirection, options:SimulationOptions) {
  const key=[direction,options.spacingM??1,options.includeElevation!==false,options.includeBanking!==false].join('/');
  let roads=solverRoads.get(track);
  if (!roads) solverRoads.set(track,roads=new Map());
  const cached=roads.get(key);
  if (cached) return cached;
  const geometry=buildTrackGeometry(track,direction,options);
  if (roads.size>=4) roads.delete(roads.keys().next().value!);
  roads.set(key,geometry);
  return geometry;
}

function fitCache(track: TrackDefinition, vehicle: VehicleProfile, direction: TravelDirection, mu: number, options: SimulationOptions) {
  const { id: _id, name: _name, description: _description, assumptions: _assumptions, steeringRatio: _ratio, understeerDegPerG: _gradient, ...dynamics } = vehicle;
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
  vehicle=inConditions(vehicle,track.conditions);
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
export function solvedSample(p: SolvedPoint, vehicle: VehicleProfile, mu: number, steeringModel: SteeringModel, f: ForceState,
    speed: number, nextSpeed: number, timeS: number, sM: number): LapSample {
  const {accel,tireAccel,throttlePct,brakePct}=pedalState(speed,nextSpeed,p.ds,vehicle,f);
  const friction = vehicleFrictionSnapshot(tireAccel, f, vehicle, mu);
  const gripUsage = friction.utilization;
  const { roadWheelDeg, steeringWheelDeg } = estimateSteering(p.curvature, steeringModel, speed, p.grade, p.bankRad);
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
  vehicle=inConditions(vehicle,track.conditions);
  const steeringModel = resolveSteeringParameters(vehicle);
  const mu = vehicle.frictionCoefficient * clamp(setup.gripScale ?? 1, .75, 1.15);
  if(setup.spline&&(setup.spline.trackId!==track.id||setup.spline.direction!==setup.direction))throw new Error('The racing spline belongs to another layout or direction.');
  const vehicleLineFit = setup.spline ? undefined : fitVehicleLine(track, vehicle, setup.direction, mu, options, onProgress);
  const geometry = solverRoad(track, setup.direction, options);
  onProgress?.(11);
  const reference=setup.spline&&geometry.samples.length!==Math.ceil(track.lengthM)?solverRoad(track,setup.direction,{spacingM:1}):geometry;
  const { points, clearance, pathCurve } = buildPath(geometry, vehicle, setup, options, vehicleLineFit,reference,
    ()=>solverRoad(track,setup.direction,{spacingM:.5}),track.centerline);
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
      'Dry tyres share a combined grip limit. Effective friction falls as downforce builds. The estimates omit traffic, temperatures, individual shifts, side-to-side load transfer and suspension transients.',
      hasAxleParameters(vehicle) ? 'Quasi-static front/rear normal loads include CG height, wheelbase, static weight distribution and aero balance. Driven-axle combined grip limits propulsion; braking and AWD use ideal available-grip allocation. Drag acts through the CG.' : 'Legacy vehicle profile: aggregate driven-grip traction, without front/rear axle-load parameters.',
      setup.spline ? 'A periodic racing spline sets the line through linked turns and straights. Controls adjust that path. The current vehicle and surface determine speed and pedal traces in a separate full-lap solve.' : vehicleLineFit ? 'Vehicle-aware line initialization scores ten bounded apex/curvature/path-length choices with the periodic lap solver on a 4 m grid. Manual line and pedal edits apply afterward. This limited search is not a globally optimized racing line.' : 'The line is a bounded continuous family of entry/apex/exit choices; it is not a globally optimized racing line.',
      options.curvatureMode==='legacy-fitted'?'Legacy benchmark: the point-mass-1.3.1 path and 16 m fitted curvature are retained for historical comparison only.':'One periodic C2 trajectory drives map, 3D camera and dynamics. Curvature is differentiated from that trajectory and each segment uses its continuous curvature extrema. Smooth corridor saturation avoids fine-grid clipping kinks; default stations are about 1 m apart.',
      'Throttle and brake percentages reconstruct required wheel force; they do not reproduce a particular game’s pedal calibration.',
      'The solver limits brake build-up and models progressive throttle, lift and brake release. Grip changes can still force faster corrections. Pedal readings are simulated.',
      `Steering uses a ${steeringModel.wheelbaseM.toFixed(2)} m wheelbase, ${steeringModel.steeringRatio}:1 ratio and ${(steeringModel.understeerDegPerG??0).toFixed(2)}°/g understeer. Positive means left. Transient yaw, steering lock and compliance are omitted.`,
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
    let minimumSpeedKph=Math.min(startFrame.speedKph,exitFrame.speedKph);
    eachCornerStation(samples,corner.startM,corner.endM,track.lengthM,index=>{
      minimumSpeedKph=Math.min(minimumSpeedKph,samples[index].speedKph);
    });
    return {
      id: corner.id, label: corner.label, physicalCornerId: corner.id, startProgress: start, endProgress: end,
      timeS: geometry.corners.length === 1 ? timeS : wrap(endFrame.timeS - startFrame.timeS, timeS),
      minimumSpeedKph,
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
  const gradeRad=Math.atan2(point.z.first,Math.hypot(point.x.first,point.y.first));
  const bankRad=interpolate('bankRad');
  return {
    ...a, progress, trackSM: progress * length,
    canonicalSM: lap.direction === 'forward' ? progress * length : wrap(1 - progress, 1) * length,
    sM, x: point.x.value, y: point.y.value, elevationM: point.z.value,
    lineOffsetM: interpolate('lineOffsetM'), curvature1pm,
    gradeRad, bankRad,
    ...estimateSteering(curvature1pm, steeringModel, speed, gradeRad, bankRad),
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
