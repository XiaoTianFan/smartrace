import { geometryAtProgress } from './distanceBoards';
import type { GeometrySample, OrientedTrackGeometry, TrackDefinition } from '../model';
import placements from '../data/activation-marks.json';

type Side = 'left' | 'right';
type Face = 'upright' | 'low';
type Placement = Partial<Record<Side, Face>> & { at: number; stripe: boolean };
export type DRSMark = Placement & { half: number };
type Survey = { guide: number } & (
  | { plan: 2025; marks: DRSMark[] }
  | { plan: 2026; marks: Placement[] }
);
const surveys = placements as Record<string, Survey | undefined>;

/** The plan gives the painted line. A guide-year median gives the switch
 * location relative to it. Madrid has no comparable DRS-era telemetry. */
export function activationSurvey(trackId: string, direction: 'forward' | 'reverse') {
  return direction === 'forward' ? surveys[trackId] : undefined;
}

// Non-activation stripes visible in both qualifying films. The Miami
// stripe is by the detection marker, ~30 m before the timing loop.
// See docs/reference/americas26.md for the distance and film times.
const transverseLines: Record<string, number[]> = { 'miami-gp': [3690] };

export function transversePaint(trackId: string, direction: 'forward' | 'reverse'): number[] {
  const survey = activationSurvey(trackId, direction);
  if (!survey) return [];
  return survey.marks.filter(m => m.stripe).map(m => m.at).concat(transverseLines[trackId] ?? []);
}

export interface ActivationBoard {
  id: string;
  legend: 'DRS' | 'SM';
  road: GeometrySample;
  side: Side;
  upright: boolean;
  progress: number;
}

export function activationBoards(track: TrackDefinition, geometry: OrientedTrackGeometry): ActivationBoard[] {
  const survey = activationSurvey(track.id, geometry.direction);
  if (!survey) return [];
  const boards: ActivationBoard[] = [];
  for (const mark of survey.marks) {
    const progress = mark.at / track.lengthM;
    const road = geometryAtProgress(geometry.samples, progress);
    for (const side of ['left', 'right'] as const) {
      if (!mark[side]) continue;
      boards.push({
        id: `activation-${mark.at}-${side}`, legend: survey.plan === 2026 ? 'SM' : 'DRS',
        road, progress, side, upright: mark[side] === 'upright',
      });
    }
  }
  return boards;
}
