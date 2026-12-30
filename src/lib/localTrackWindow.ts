import {lineSamples} from '../model/lineSeries';
import type { LapResult, OrientedCorner } from '../model';

const wrap = (value: number) => ((value % 1) + 1) % 1;
export const MINIMAP_MIN_SCALE = .16;
export const MINIMAP_MAX_SCALE = .36;
export const MINIMAP_SCALE_TAU_S = .55;

export interface LocalTrackWindow {
  startProgress: number;
  endProgress: number;
  upcoming: OrientedCorner[];
}

/** SVG pixels per meter. The bounded speed preview never fits a distant corner at any cost. */
export function minimapTargetScale(speedMps: number): number {
  const previewM = 230 + Math.max(0, Number.isFinite(speedMps) ? speedMps : 0) * 3.6;
  return Math.max(MINIMAP_MIN_SCALE, Math.min(MINIMAP_MAX_SCALE, 106 / previewM));
}

/** Exponential interpolation in scale ratio, so zooming in and out have matching feel. */
export function smoothMinimapScale(current: number, target: number, dtS: number): number {
  const bound = (value: number) => Math.max(MINIMAP_MIN_SCALE, Math.min(MINIMAP_MAX_SCALE, value));
  const a = bound(current), b = bound(target), alpha = 1 - Math.exp(-Math.max(0, dtS) / MINIMAP_SCALE_TAU_S);
  return bound(Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * alpha));
}

/** The live minimap already has its racing apexes. Compute the crop
 * separately so each moving frame avoids a second corner sort. */
export function minimapRange(progress:number,lengthM:number,pixelsPerMeter:number){
  const aheadM = Math.min(lengthM * .43, Math.max(280, 120 / pixelsPerMeter));
  const behindM = Math.min(lengthM * .07, 100);
  const startProgress = wrap(wrap(progress) - behindM / lengthM);
  return { startProgress, endProgress: startProgress + (aheadM + behindM) / lengthM, aheadM };
}

/** A continuous distance window, independent of how many apexes have just passed.
 * The SVG crop may show one, several or no corners on a long straight. */
export function localTrackWindow(lap: LapResult, progress: number, lengthM: number, scale?: number): LocalTrackWindow {
  const samples=lineSamples(lap), p=wrap(progress);
  const sample=samples[Math.min(samples.length-1,Math.floor(p*samples.length))];
  const pixelsPerMeter = scale ?? minimapTargetScale(sample?.speedMps ?? 45);
  const {startProgress,endProgress,aheadM}=minimapRange(progress,lengthM,pixelsPerMeter);
  const upcoming = lap.corners.map(corner => ({ corner, distance: wrap(corner.apexM / lengthM - p) * lengthM }))
    .filter(item => item.distance <= aheadM).sort((a, b) => a.distance - b.distance).slice(0, 3);
  return {startProgress,endProgress,upcoming:upcoming.map(item => item.corner)};
}
