import { buildTrackGeometry, effectiveParameters, sampleLapAtProgress, type LapFrame, type LapResult, type TrackDefinition } from '../model';
import { PeriodicPath } from '../model/periodicCurve';

const wrap = (value: number) => ((value % 1) + 1) % 1;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
/** Sub-millimeter differences on a broad contact region are equivalent at this model's resolution. */
const CLEARANCE_TIE_M = .001;

export interface RacingApex extends LapFrame {
  cornerId: string;
  method: 'closest-inside-edge';
  /** Car-center to inside-edge lateral clearance, not clearance from the bodywork. */
  insideClearanceM: number;
  /** Original authored turn reference; the calculated apex can be earlier or later. */
  referenceProgress: number;
}

const cache = new WeakMap<TrackDefinition, WeakMap<LapResult, RacingApex[]>>();

/**
 * Find each fitted line's closest inside-edge approach within the oriented turn.
 * Both line and road center are evaluated continuously, so this is not a nearest
 * display vertex, a static apex station, minimum speed, or maximum curvature.
 * Equal-clearance contact regions use the intended apex anchor only as a tie-break.
 */
export function computeRacingApexes(track: TrackDefinition, lap: LapResult): RacingApex[] {
  let trackCache = cache.get(track);
  if (!trackCache) { trackCache = new WeakMap(); cache.set(track, trackCache); }
  const stored = trackCache.get(lap);
  if (stored) return stored;
  if (!lap.corners.length || lap.samples.length < 3) { trackCache.set(lap, []); return []; }

  // Match the solver's sampling grid, including imported/coarser lap results.
  const geometry = buildTrackGeometry(track, lap.direction, { spacingM: track.lengthM / lap.samples.length * (1 + 1e-12) });
  const road = new PeriodicPath(geometry.samples), line = new PeriodicPath(lap.samples);
  const at = (curve: PeriodicPath, progress: number, count: number) => {
    const location = wrap(progress) * count, index = Math.min(count - 1, Math.floor(location));
    return curve.segment(index, location - index);
  };

  const apexes = lap.corners.map(corner => {
    const start = corner.startM / track.lengthM;
    const spanM = wrap((corner.endM - corner.startM) / track.lengthM) * track.lengthM;
    // Half-open corner intervals keep a boundary apex attached to this turn's focus.
    const endM = Math.max(0, spanM - Math.min(.0001, spanM * 1e-6));
    const sign = corner.handedness === 'left' ? 1 : -1;
    const parameters = effectiveParameters(lap.setup, corner.physicalId);
    const anchorRatio = clamp(wrap(corner.apexM / track.lengthM - start) * track.lengthM / spanM
      + clamp(parameters.apexShift + (lap.vehicleLineFit?.apexOffset ?? 0), -.35, .35), .12, .88);
    const targetM = Math.min(endM, anchorRatio * spanM);

    const clearanceAt = (offsetM: number) => {
      const progress = wrap(start + offsetM / track.lengthM);
      const p = at(line, progress, lap.samples.length), center = at(road, progress, geometry.samples.length);
      const location = progress * geometry.samples.length, index = Math.min(geometry.samples.length - 1, Math.floor(location)), fraction = location - index;
      const a = geometry.samples[index], b = geometry.samples[(index + 1) % geometry.samples.length];
      const width = corner.handedness === 'left'
        ? a.widthLeftM + (b.widthLeftM - a.widthLeftM) * fraction
        : a.widthRightM + (b.widthRightM - a.widthRightM) * fraction;
      const magnitude = Math.hypot(center.x.first, center.y.first) || 1;
      const lateral = ((p.x.value - center.x.value) * -center.y.first + (p.y.value - center.y.value) * center.x.first) / magnitude;
      return width - sign * lateral;
    };

    // A <= 0.75 m sweep brackets the minima of the existing approximately 1 m trajectory.
    const intervals = Math.max(4, Math.ceil(endM / .75)), step = endM / intervals;
    const grid = Array.from({ length: intervals + 1 }, (_, index) => ({ offset: index * step, gap: clearanceAt(index * step) }));
    const candidates = [grid[0], grid[grid.length - 1], { offset: targetM, gap: clearanceAt(targetM) }];
    const localMinima = grid.map((point, index) => ({ ...point, index }))
      .filter((point, index) => index > 0 && index < intervals && point.gap <= grid[index - 1].gap && point.gap <= grid[index + 1].gap)
      .sort((a, b) => a.gap - b.gap || Math.abs(a.offset - targetM) - Math.abs(b.offset - targetM));
    // Only the strongest brackets need refinement; include the target's local grid bracket
    // to keep a flat/equivalent contact region centered near its requested apex.
    const brackets = [...localMinima.slice(0, 12).map(point => point.index), clamp(Math.round(targetM / Math.max(1e-9, step)), 1, intervals - 1)];
    for (const index of new Set(brackets)) {
      let left = grid[index - 1].offset, right = grid[index + 1].offset;
      const ratio = (Math.sqrt(5) - 1) / 2;
      let c = right - ratio * (right - left), d = left + ratio * (right - left);
      let fc = clearanceAt(c), fd = clearanceAt(d);
      for (let pass = 0; pass < 30 && right - left > .00001; pass++) {
        if (fc < fd) { right = d; d = c; fd = fc; c = right - ratio * (right - left); fc = clearanceAt(c); }
        else { left = c; c = d; fc = fd; d = left + ratio * (right - left); fd = clearanceAt(d); }
      }
      const offset = (left + right) / 2;
      candidates.push({ offset, gap: clearanceAt(offset) });
    }
    const minimum = Math.min(...candidates.map(point => point.gap));
    const chosen = candidates.filter(point => point.gap <= minimum + CLEARANCE_TIE_M)
      .sort((a, b) => Math.abs(a.offset - targetM) - Math.abs(b.offset - targetM) || a.gap - b.gap)[0];
    const progress = wrap(start + chosen.offset / track.lengthM);
    return { ...sampleLapAtProgress(lap, progress), physicalCornerId: corner.physicalId, cornerId: corner.physicalId,
      method: 'closest-inside-edge' as const, insideClearanceM: chosen.gap, referenceProgress: corner.apexM / track.lengthM };
  });
  trackCache.set(lap, apexes);
  return apexes;
}

/** Only use positions computed for the same validated stock replay. */
export function retainRacingApexes(track: TrackDefinition, lap: LapResult, apexes: RacingApex[]) {
  if (apexes.length !== lap.corners.length || apexes.some((a,i) =>
    a.cornerId !== lap.corners[i].physicalId || !Number.isFinite(a.progress) || !Number.isFinite(a.insideClearanceM))) return;
  let cached = cache.get(track);
  if (!cached) { cached = new WeakMap(); cache.set(track, cached); }
  cached.set(lap, apexes);
}
