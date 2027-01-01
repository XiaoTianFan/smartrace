import type { GeometrySample, OrientedTrackGeometry, TrackDefinition } from '../model';
import { forwardMarkers, type MarkerDefinition, type Panel } from './venueMarkers';

const wrap = (value: number, length = 1) => ((value % length) + length) % length;

/** A board's road station is independent of the selected racing-line setup. */
export interface DistanceBoard extends Panel {
  id: string;
  cornerId: string;
  distanceM: number;
  progress: number;
  side: 'left' | 'right';
  offsetM: number;
  road: GeometrySample;
  x: number;
  y: number;
  elevationM: number;
  provenance: 'sourced' | 'modeled';
  sourceIds: string[];
}

export function geometryAtProgress(samples: readonly GeometrySample[], progress: number): GeometrySample {
  const location = wrap(progress) * samples.length, index = Math.floor(location), fraction = location - index;
  const a = samples[index], b = samples[(index + 1) % samples.length];
  const mix = (key: keyof Pick<GeometrySample, 'x' | 'y' | 'elevationM' | 'normalX' | 'normalY' | 'bankRad' | 'widthLeftM' | 'widthRightM' | 'tangentX' | 'tangentY'>) => a[key] + (b[key] - a[key]) * fraction;
  const tx = mix('tangentX'), ty = mix('tangentY'), magnitude = Math.hypot(tx, ty) || 1;
  return { ...a, progress: wrap(progress), x: mix('x'), y: mix('y'), elevationM: mix('elevationM'),
    tangentX: tx / magnitude, tangentY: ty / magnitude, normalX: -ty / magnitude, normalY: tx / magnitude,
    crossfallRate1pm: a.crossfallRate1pm || b.crossfallRate1pm
      ? (a.crossfallRate1pm ?? 0) * (1 - fraction) + (b.crossfallRate1pm ?? 0) * fraction : undefined,
    bankRad: mix('bankRad'), widthLeftM: mix('widthLeftM'), widthRightM: mix('widthRightM') };
}

/** Conventional study markers, not a survey of the venue's movable trackside signs.
 * A short linked corner gets no overlapping approach sequence. Authored [] disables generation. */
export function buildDistanceBoards(track: TrackDefinition, geometry: OrientedTrackGeometry): DistanceBoard[] {
  const { corners, direction } = geometry, length = track.lengthM;
  const definitions: MarkerDefinition[] = track.distanceBoards ?? corners.flatMap((corner, index): MarkerDefinition[] => {
    if (direction === 'forward') {
      const sequence = forwardMarkers(track.id, length, corner.physicalId);
      if (sequence) return sequence;
    }
    if (corner.kind === 'kink') return [];
    const previous = corners[(index + corners.length - 1) % corners.length];
    const approachM = wrap(corner.startM - previous.endM, length);
    const precedingStartGap = wrap(corner.startM - previous.startM, length);
    if (approachM < 80 || (corners.length > 1 && approachM > precedingStartGap)) return [];
    return [150, 100, 50].filter(distanceM => distanceM + 15 <= approachM).map(distanceM => ({
      id: `${direction}-${corner.physicalId}-${distanceM}`, cornerId: corner.physicalId, direction,
      distanceM, quality: 'estimated' as const,
    }));
  });
  return definitions.filter(definition => definition.direction === direction).flatMap(definition => {
    const corner = corners.find(item => item.physicalId === definition.cornerId);
    if (!corner || !(definition.distanceM > 0) || !Number.isFinite(definition.distanceM)) return [];
    const progress = definition.canonicalU === undefined
      ? wrap((corner.startM - definition.distanceM) / length)
      : wrap(direction === 'reverse' ? 1 - definition.canonicalU : definition.canonicalU);
    const road = geometryAtProgress(geometry.samples, progress);
    const side = definition.side ?? (corner.handedness === 'left' ? 'right' : 'left');
    const sign = side === 'left' ? 1 : -1;
    const offsetM = sign * ((sign === 1 ? road.widthLeftM : road.widthRightM) + 3.5);
    return [{ id: definition.id, placement: definition.placement, upright: definition.upright, tone: definition.tone, cornerId: definition.cornerId, distanceM: definition.distanceM, progress, side, offsetM, road,
      x: road.x + road.normalX * offsetM, y: road.y + road.normalY * offsetM,
      elevationM: road.elevationM - offsetM * Math.tan(road.bankRad),
      provenance: definition.quality === 'surveyed' ? 'sourced' as const : 'modeled' as const, sourceIds: definition.sourceIds ?? [] }];
  });
}
