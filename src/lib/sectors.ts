import { sampleLapAtProgress, type LapFrame, type LapResult, type OrientedTrackGeometry, type TimingSectorDefinition, type TrackDefinition } from '../model';
import { geometryAtProgress } from './distanceBoards';

const wrap = (value: number, length = 1) => ((value % length) + length) % length;
const EPS = 1e-8;

export interface TimingSector extends TimingSectorDefinition {
  startProgress: number;
  endProgress: number;
  span: number;
  startTimeS: number;
  timeS: number;
  travelIndex: number;
}

/** Timing sectors form a complete partition. Invalid custom data cannot show misleading splits. */
export function validTimingSectors(definitions: readonly TimingSectorDefinition[] | undefined): boolean {
  if (!definitions?.length || definitions.length > 32) return false;
  const ids = new Set<string>();
  for (const item of definitions) {
    if (!item.id || !item.label || ids.has(item.id) || ![item.startU, item.endU].every(u => Number.isFinite(u) && u >= 0 && u < 1)) return false;
    ids.add(item.id);
  }
  const sorted = [...definitions].sort((a, b) => a.startU - b.startU);
  return sorted.every((item, i) => {
    const next = sorted[(i + 1) % sorted.length];
    return Math.abs(item.endU - next.startU) < EPS && (sorted.length === 1 || wrap(item.endU - item.startU) > EPS);
  });
}

export function buildTimingSectors(track: TrackDefinition, lap: LapResult): TimingSector[] {
  if (!validTimingSectors(track.timingSectors)) return [];
  const sectors = track.timingSectors!.map(definition => {
    const startProgress = lap.direction === 'forward' ? definition.startU : wrap(1 - definition.endU);
    const endProgress = lap.direction === 'forward' ? definition.endU : wrap(1 - definition.startU);
    const span = wrap(endProgress - startProgress) || 1;
    const startTimeS = sampleLapAtProgress(lap, startProgress).timeS;
    const endTimeS = sampleLapAtProgress(lap, endProgress).timeS;
    const timeS = span === 1 ? lap.lapTimeS : wrap(endTimeS - startTimeS, lap.lapTimeS);
    return { ...definition, startProgress, endProgress, span, startTimeS, timeS, travelIndex: 0 };
  }).sort((a, b) => a.startProgress - b.startProgress);
  return sectors.map((sector, index) => ({ ...sector, travelIndex: index + 1 }));
}

/** Some meetings time the same physical layout at different places.
 * Gates are in travel order, starting at that event's finish line. */
export function eventSectors(event:{gates:Partial<Record<'finish'|'int1'|'int2'|'int3',number>>},lap:LapResult,length:number){
  const {finish,int1,int2,int3}=event.gates;
  const progress=[finish,int1,int2,int3].filter((m):m is number=>m!==undefined).map(m=>m/length);
  const t=progress.map(u=>sampleLapAtProgress(lap,u).timeS);
  return t.map((start,i)=>({id:'S'+(i+1),startProgress:progress[i],endProgress:progress[(i+1)%t.length],
    timeS:(t[(i+1)%t.length]-start+lap.lapTimeS)%lap.lapTimeS}));
}

export function timingSectorAtProgress(sectors: readonly TimingSector[], progress: number): TimingSector | undefined {
  let current: TimingSector | undefined, nearest = Infinity;
  for (const sector of sectors) {
    const raw = progress - sector.startProgress;
    const distance = Math.abs(raw) < EPS ? 0 : wrap(raw);
    if (distance < nearest) { nearest = distance; current = sector; }
  }
  return current;
}

export function sectorElapsedS(sector: TimingSector, frame: Pick<LapFrame, 'playbackTimeS'>, lapTimeS: number): number {
  const delta = frame.playbackTimeS - sector.startTimeS;
  return Math.abs(delta) < 1e-7 ? 0 : Math.min(sector.timeS, wrap(delta, lapTimeS));
}

/** All crossed finish stations in travel order; callers distinguish real playback from seeks. */
export function completedTimingSectors(sectors: readonly TimingSector[], previous: number, progress: number): TimingSector[] {
  const advance = wrap(progress - previous);
  if (advance < EPS) return [];
  return sectors.map(sector => ({ sector, distance: wrap(sector.endProgress - previous) }))
    .filter(item => item.distance > EPS && item.distance <= advance + EPS)
    .sort((a, b) => a.distance - b.distance).map(item => item.sector);
}

export function timingSectorMarkers(sectors: readonly TimingSector[], geometry: OrientedTrackGeometry) {
  return sectors.map(sector => {
    const center = geometryAtProgress(geometry.samples, sector.startProgress);
    const point = (offset: number) => ({ x: center.x + center.normalX * offset, y: center.y + center.normalY * offset });
    return { id: sector.id, label: sector.label, progress: sector.startProgress, center,
      left: point(center.widthLeftM + 1.5), right: point(-center.widthRightM - 1.5), quality: sector.quality };
  });
}
