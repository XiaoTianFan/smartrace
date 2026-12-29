import {lineSamples,type LineSample} from '../model/lineSeries';
import {viewGeometry} from '../lib/viewGeometry';
import { useI18n } from '../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { sampleLapAtProgress, type LapFrame, type LapResult, type TrackDefinition } from '../model';
import { localTrackWindow, minimapTargetScale, smoothMinimapScale } from '../lib/localTrackWindow';
import { buildTimingSectors, timingSectorMarkers } from '../lib/sectors';
import { computeRacingApexes } from '../lib/racingApex';
import { racingPhase } from '../three/driveMath';

interface Props { track: TrackDefinition; lap: LapResult; frame: LapFrame }
const width = 180, height = 150, carY = 115;

/** Only the lens eases between targets. Position and time stay owned by the shared lap frame. */
function useMinimapScale(target: number) {
  const [scale, setScale] = useState(target);
  const state = useRef({ scale: target, target, at: 0, raf: 0 });
  useEffect(() => {
    const value = state.current; value.target = target;
    if (value.raf || Math.abs(Math.log(value.target / value.scale)) < .0005) return;
    value.at = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(.1, Math.max(0, (now - value.at) / 1000)); value.at = now;
      value.scale = smoothMinimapScale(value.scale, value.target, dt);
      if (Math.abs(Math.log(value.target / value.scale)) < .0005) value.scale = value.target;
      setScale(value.scale);
      value.raf = value.scale === value.target ? 0 : requestAnimationFrame(tick);
    };
    value.raf = requestAnimationFrame(tick);
  }, [target]);
  useEffect(() => () => { if (state.current.raf) cancelAnimationFrame(state.current.raf); state.current.raf = 0; }, []);
  return scale;
}

/** Heading-up navigation map. Only the local continuous arc is drawn. */
export function DriveMinimap({ track, lap, frame }: Props) {
  const {t} = useI18n();
  const targetScale = minimapTargetScale(frame.speedMps);
  const scale = useMinimapScale(targetScale);
  const geometry = useMemo(() => viewGeometry(track, lap.direction), [track, lap.direction]);
  const sectorMarkers = useMemo(() => timingSectorMarkers(buildTimingSectors(track, lap), geometry), [track, lap, geometry]);
  const apexes = useMemo(() => computeRacingApexes(track, lap), [track, lap]);
  const navigation = useMemo(() => {
    const window = localTrackWindow(lap, frame.progress, track.lengthM, scale);
    const samples=lineSamples(lap);
    const count = samples.length, first = Math.ceil(window.startProgress * count), last = Math.floor(window.endProgress * count);
    const stride = Math.max(1, Math.floor(4 / (track.lengthM / count)));
    const points: LineSample[] = [sampleLapAtProgress(lap, window.startProgress)];
    for (let i = first; i <= last; i += stride) points.push(samples[i % count]);
    points.push(sampleLapAtProgress(lap, window.endProgress));
    const cosine = Math.cos(frame.headingRad), sine = Math.sin(frame.headingRad);
    const local = (point: { x: number; y: number }) => {
      const dx = point.x - frame.x, dy = point.y - frame.y;
      return { x: dx * sine - dy * cosine, y: -dx * cosine - dy * sine };
    };
    const projected = points.map(local);
    const screen = (point: { x: number; y: number }) => ({ x: width / 2 + point.x * scale, y: carY + point.y * scale });
    const visible = (point: { x: number; y: number }, margin = 8) => point.x >= margin && point.x <= width - margin && point.y >= margin && point.y <= height - margin;
    const inWindow = (progress: number) => ((progress - window.startProgress) % 1 + 1) % 1 <= window.endProgress - window.startProgress;
    const path = (items: { x: number; y: number }[]) => items.map((point, i) => {
      const at = screen(point); return `${i ? 'L' : 'M'}${at.x.toFixed(1)} ${at.y.toFixed(1)}`;
    }).join(' ');
    const phases: { phase: string; points: { x: number; y: number }[] }[] = [];
    points.forEach((point, index) => {
      const phase = racingPhase(point), previous = phases.at(-1);
      if (previous?.phase === phase) previous.points.push(projected[index]);
      else { previous?.points.push(projected[index]); phases.push({ phase, points: [projected[index]] }); }
    });
    return { window, road: path(projected), phases: phases.map(phase => ({ phase: phase.phase, d: path(phase.points) })),
      car: { x: width / 2, y: carY },
      corners: apexes.map(apex => ({ apex, ahead: ((apex.progress - frame.progress) % 1 + 1) % 1 }))
        .filter(({ apex, ahead }) => inWindow(apex.progress) && ahead <= window.endProgress - window.startProgress)
        .sort((a, b) => a.ahead - b.ahead).map(({ apex }) => ({ id: apex.cornerId, progress: apex.progress, ...screen(local(apex)) }))
        .filter(corner => visible(corner)).slice(0, 3),
      sectors: sectorMarkers.filter(marker => inWindow(marker.progress)).map(marker => ({ ...marker,
        left: screen(local(marker.left)), right: screen(local(marker.right)), center: screen(local(marker.center)) })).filter(marker => visible(marker.center, 2)),
      roadWidth: Math.max(6, track.centerline[0].widthLeftM * 2 * scale) };
  }, [track, lap, frame.progress, frame.x, frame.y, frame.headingRad, scale, sectorMarkers, apexes]);

  return <div className="drive-minimap" data-window-start={navigation.window.startProgress.toFixed(6)} data-window-end={navigation.window.endProgress.toFixed(6)}
    data-next-corners={navigation.corners.map(corner => corner.id).join(',')} data-scale={scale.toFixed(6)} data-target-scale={targetScale.toFixed(6)}>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={t('Local track minimap, upcoming {corners}, car heading up',{corners:navigation.corners.map(corner => corner.id).join(t(' and ')) || t('track section')})}>
      <path d={navigation.road} className="minimap-road" strokeWidth={navigation.roadWidth} />
      {navigation.phases.map((phase, index) => <path key={index} d={phase.d} className={`minimap-line phase-${phase.phase}`} />)}
      {navigation.sectors.map(marker => <g key={marker.id} data-sector={marker.id}>
        <line x1={marker.left.x} y1={marker.left.y} x2={marker.right.x} y2={marker.right.y} className="minimap-sector-line" />
        <text x={Math.max(3, Math.min(width - 20, marker.left.x + 4))} y={Math.max(10, marker.left.y - 4)} className="minimap-sector-label">{t(marker.label)}</text>
      </g>)}
      {navigation.corners.map(corner => <g key={corner.id} className="minimap-turn" data-apex-progress={corner.progress.toFixed(9)}>
        <circle cx={corner.x} cy={corner.y} r={2.2} /><text x={Math.min(width - 22, Math.max(4, corner.x + 5))} y={Math.max(12, corner.y - 5)}>{corner.id}</text>
      </g>)}
      <path d="M0 -6L4 5L0 2L-4 5Z" className="minimap-car" transform={`translate(${navigation.car.x} ${navigation.car.y})`} />
    </svg>
  </div>;
}
