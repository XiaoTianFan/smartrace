import {turnName} from '../lib/turnName';
import {lineSamples} from '../model/lineSeries';
import {circuitFit,hitMapTurn,mapLabelOffsets} from '../lib/mapLabels';
import {mapPath,OVERVIEW_SCALE,pavementEdges,pavementPath,sectionPath} from '../lib/mapPath';
import {viewGeometry} from '../lib/viewGeometry';
import {mapChanges,mapPose} from '../lib/cameraSettings';
import { useI18n } from '../i18n';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { sampleLapAtProgress, type LapFrame, type LapResult, type TrackDefinition } from '../model';
import { buildDistanceBoards } from '../lib/distanceBoards';
import { buildTimingSectors, timingSectorMarkers } from '../lib/sectors';
import { computeRacingApexes } from '../lib/racingApex';
import {
  applyTwoPointerGesture, cameraView, closestPointOnTrack, indexTrackLens, followPanStep,
  pointInRect, screenToWorld, transformCameraAt, viewportRect, worldToScreen,
  type CameraPose, type Point2, type TrackLens,
} from '../lib/trackLens';
import { Icon } from './Icons';

interface Props {
  track: TrackDefinition; candidate: LapResult; baseline: LapResult;
  candidateFrame: LapFrame; baselineFrame: LapFrame; selectedId: string;
  showBaseline: boolean; playing: boolean; onBaselineVisibility: () => void;
  onSelect: (id: string) => void; onSeek: (progress: number) => void;
  onLensChange: (lens: TrackLens) => void;
}
const radiansToDegrees = 180 / Math.PI;
const zero = () => ({ x: 0, y: 0 });

export function TrackViewport({ track, candidate, baseline, candidateFrame, baselineFrame, selectedId, showBaseline, playing, onBaselineVisibility, onSelect, onSeek, onLensChange }: Props) {
  const {t} = useI18n();
  const host = useRef<HTMLDivElement>(null), svgRef = useRef<SVGSVGElement>(null);
  // On phones the first scene fills the viewport width. Match the CSS
  // breakpoints until ResizeObserver supplies the actual content box.
  const [size, setSize] = useState(() => {
    const width = typeof window === 'undefined' ? 0 : window.innerWidth;
    return width > 0 && width <= 700
      ? { width, height: width <= 430 ? 340 : 390 }
      : { width: 900, height: 580 };
  });
  const [lineMode, setLineMode] = useState<'inputs' | 'line'>('inputs');
  const bounds = useMemo(() => {
    const xs = track.centerline.map(p => p.x), ys = track.centerline.map(p => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, width: maxX - minX, height: maxY - minY };
  }, [track]);
  const fit = useMemo(() => circuitFit(bounds, size.width, size.height), [bounds, size]);
  const [camera, setCamera] = useState<CameraPose>(() => ({ x: bounds.x, y: bounds.y, zoom: 1, rotationRad: fit.rotationRad }));
  const cameraRef = useRef(camera);
  const geometryRef = useRef({ size, fit, bounds });
  geometryRef.current = { size, fit, bounds };
  const autoFit = useRef(true), trackId = useRef('');
  const [preferences]=useState(mapChanges);
  useEffect(()=>{
    window.addEventListener?.('pagehide',preferences.flush);
    return ()=>{
      preferences.flush();
      window.removeEventListener?.('pagehide',preferences.flush);
    };
  },[preferences]);
  const pointers = useRef(new Map<number, Point2>());
  const drag = useRef({ origin: zero(), moved: false, turn:-1 });
  const lastInteraction = useRef(-Infinity);
  const follow = useRef({ velocity: zero(), locked: false, at: 0, previousCar: null as Point2 | null, wasPlaying: false });
  const wheelAction = useRef<(event: WheelEvent) => void>(() => {});
  const lastLens = useRef<TrackLens | null>(null);

  const commitCamera = useCallback((next: CameraPose) => {
    const current = cameraRef.current;
    if (Math.abs(next.x - current.x) + Math.abs(next.y - current.y) + Math.abs(next.zoom - current.zoom) + Math.abs(next.rotationRad - current.rotationRad) < 1e-10) return;
    cameraRef.current = next; setCamera(next);
  }, []);
  const currentView = useCallback(() => {
    const { size: dimensions, fit: fitting } = geometryRef.current;
    return cameraView(cameraRef.current, dimensions.width, dimensions.height, fitting.pixelsPerMeter);
  }, []);
  const editCamera = useCallback((next:CameraPose)=>{
    commitCamera(next);
    preferences.set(trackId.current,autoFit.current?null:next);
  },[commitCamera,preferences]);
  const markInteraction = useCallback((changesCamera = true) => {
    if (changesCamera) autoFit.current = false;
    lastInteraction.current = performance.now();
    follow.current.velocity = zero(); follow.current.locked = false;
  }, []);
  useEffect(() => {
    if (!host.current) return;
    const observer = new ResizeObserver(entries => {
      const r = entries[0].contentRect;
      setSize(previous => Math.abs(previous.width - r.width) < .1 && Math.abs(previous.height - r.height) < .1 ? previous : { width: Math.max(1, r.width), height: Math.max(1, r.height) });
    });
    observer.observe(host.current); return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = svgRef.current; if (!el) return;
    const handler = (event: WheelEvent) => wheelAction.current(event);
    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  }, []);
  const trajectory=lineSamples(candidate);
  const lensForView=useMemo(()=>indexTrackLens(trajectory),[trajectory]);
  useLayoutEffect(() => {
    if (trackId.current !== track.id) {
      preferences.flush();
      trackId.current = track.id; autoFit.current = true; pointers.current.clear();
      lastInteraction.current = -Infinity;
      follow.current = { velocity: zero(), locked: false, at: 0, previousCar: null, wasPlaying: false };
      const saved=mapPose(track.id);
      if(saved){
        const previous=cameraView(saved,size.width,size.height,fit.pixelsPerMeter);
        if(!lensForView(previous)(candidateFrame).empty){
          autoFit.current=false;
          commitCamera(saved);
        }
      }
    }
    if (autoFit.current) commitCamera({ x: bounds.x, y: bounds.y, zoom: 1, rotationRad: fit.rotationRad });
  }, [bounds, fit, size, track.id, commitCamera, preferences, lensForView]);

  const view = useMemo(() => cameraView(camera, size.width, size.height, fit.pixelsPerMeter), [camera, size, fit.pixelsPerMeter]);
  const readLens = useMemo(() => lensForView(view), [lensForView, view]);
  const lens = useMemo(() => readLens(candidateFrame), [readLens, candidateFrame]);
  useEffect(() => {
    const previous = lastLens.current;
    if (!previous || Math.abs(lens.startProgress - previous.startProgress) > 1e-7 || Math.abs(lens.endProgress - previous.endProgress) > 1e-7 || lens.empty !== previous.empty || lens.fullLap !== previous.fullLap || lens.carVisible !== previous.carVisible) {
      lastLens.current = lens; onLensChange(lens);
    }
  }, [lens, onLensChange]);

  // Playback keeps the car in a small central band. Paused scrubbing never changes this camera.
  // A layout effect catches a fast playback frame before it can paint outside the safety inset.
  useLayoutEffect(() => {
    const now = performance.now(), state = follow.current;
    const position = { x: candidateFrame.x, y: candidateFrame.y };
    const previous = state.previousCar;
    const dt = Math.max(.001, Math.min(.06, (now - state.at) / 1000));
    state.previousCar = position; state.at = now;
    if (!playing) { state.velocity = zero(); state.locked = false; state.wasPlaying = false; return; }
    const justStarted = !state.wasPlaying; state.wasPlaying = true;
    // Explicit Play resumes tracking immediately; gesture grace applies only while playback is already running.
    if (justStarted) { lastInteraction.current = -Infinity; state.velocity = zero(); state.locked = false; }
    // Fit is a stable whole-lap overview, not a car-follow camera.
    if (autoFit.current || pointers.current.size || now - lastInteraction.current < 700) { state.velocity = zero(); state.locked = false; return; }
    const activeView = currentView();
    const car = worldToScreen(position, activeView);
    // Derive motion from WORLD positions using the CURRENT camera, so panning cannot feed back as car velocity.
    const movement = previous && !justStarted ? { x: position.x - previous.x, y: position.y - previous.y } : zero();
    if (Math.hypot(movement.x, movement.y) > 60) { movement.x = 0; movement.y = 0; state.locked = false; state.velocity = zero(); }
    const velocityPoint = worldToScreen({ x: activeView.x + movement.x / dt, y: activeView.y + movement.y / dt }, activeView);
    const carVelocity = { x: velocityPoint.x - activeView.width / 2, y: velocityPoint.y - activeView.height / 2 };
    const strength = Math.max(0, Math.min(1, (now - lastInteraction.current - 700) / 500));
    const step = followPanStep(activeView, car, carVelocity, state.velocity, dt, state.locked, strength);
    state.velocity = step.velocity; state.locked = step.locked;
    if (Math.hypot(step.delta.x, step.delta.y) < .02) return;
    const center = screenToWorld({ x: activeView.width / 2 + step.delta.x, y: activeView.height / 2 + step.delta.y }, activeView);
    commitCamera({ ...cameraRef.current, x: center.x, y: center.y });
  }, [candidateFrame, playing, currentView, commitCamera]);

  const roadGeometry = useMemo(() => viewGeometry(track, candidate.direction), [track, candidate.direction]);
  const overview = view.pixelsPerMeter <= OVERVIEW_SCALE;
  const edges = useMemo(() => pavementEdges(roadGeometry.samples), [roadGeometry]);
  const roadPath = useMemo(() => pavementPath(edges, overview), [edges, overview]);
  const distanceBoards = useMemo(() => buildDistanceBoards(track, roadGeometry), [track, roadGeometry]);
  const sectorMarkers = useMemo(() => timingSectorMarkers(buildTimingSectors(track, candidate), roadGeometry), [track, candidate, roadGeometry]);
  const candidatePath = useMemo(() => lineMode === 'line' ? mapPath(trajectory, overview, true) : '', [trajectory, overview, lineMode]);
  const baselinePath = useMemo(() => !showBaseline || baseline === candidate
    ? null : mapPath(lineSamples(baseline), overview, true), [showBaseline, baseline, candidate === baseline, overview]);
  const phasePaths = useMemo(() => {
    if (lineMode !== 'inputs') return [];
    const segments: { phase: string; points: Point2[] }[] = [];
    trajectory.forEach((point, index) => {
      const phase = point.brakePct > 3 ? 'brake' : point.throttlePct > 5 ? 'throttle' : 'coast';
      const last = segments.at(-1);
      if (last && last.phase === phase) last.points.push(point);
      else { if (last) last.points.push(point); segments.push({ phase, points: [point] }); }
      if (index === trajectory.length - 1) segments.at(-1)!.points.push(trajectory[0]);
    });
    return segments.map(segment => ({ phase: segment.phase, d: mapPath(segment.points, overview) }));
  }, [trajectory, overview, lineMode]);
  const selected = candidate.sections.find(section => section.physicalCornerId === selectedId);
  const selectionPath = useMemo(() => selected
    ? sectionPath(edges, selected.startProgress, selected.endProgress, overview)
    : '', [edges, selected, overview]);
  const cornerMarkers = useMemo(() => computeRacingApexes(track, candidate).map(point => ({
    corner: candidate.corners.find(corner => corner.physicalId === point.cornerId)!, point,
  })), [candidate, track]);

  const labelOffsets = useMemo(() => mapLabelOffsets([
    ...cornerMarkers.map(({point})=>({point})),
    ...sectorMarkers.map(({center,left})=>({point:center,toward:left,sector:true})),
  ], track.centerline, cameraView({x:bounds.x,y:bounds.y,rotationRad:camera.rotationRad,zoom:camera.zoom},
    size.width, size.height, fit.pixelsPerMeter), camera.zoom<=1),
  [track,cornerMarkers,sectorMarkers,bounds,fit,size,camera.zoom,camera.rotationRad]);

  function localPoint(clientX: number, clientY: number): Point2 {
    const rect = svgRef.current!.getBoundingClientRect(), dimensions = geometryRef.current.size;
    return { x: (clientX - rect.left) / rect.width * dimensions.width, y: (clientY - rect.top) / rect.height * dimensions.height };
  }
  function fitCircuit() {
    markInteraction(); autoFit.current = true;
    const fitting = geometryRef.current;
    editCamera({ x: fitting.bounds.x, y: fitting.bounds.y, zoom: 1, rotationRad: fitting.fit.rotationRad });
  }
  function zoomAt(factor: number, focus?: Point2) {
    markInteraction();
    const activeView = currentView(), car = worldToScreen(candidateFrame, activeView);
    const anchor = focus ?? (pointInRect(car, viewportRect(activeView)) ? car : { x: activeView.width / 2, y: activeView.height / 2 });
    editCamera(transformCameraAt(cameraRef.current, activeView, anchor, anchor, factor));
  }
  wheelAction.current = event => { event.preventDefault(); zoomAt(Math.exp(-event.deltaY * .0015), localPoint(event.clientX, event.clientY)); };
  function pointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId);
    const point = localPoint(e.clientX, e.clientY);
    pointers.current.set(e.pointerId, point); markInteraction(false);
    if (pointers.current.size === 1) {
      const turn=hitMapTurn(point,cornerMarkers.map(m=>worldToScreen(m.point,view)),labelOffsets);
      drag.current = { origin: point, moved: false, turn };
    }
    else drag.current.moved = true;
  }
  function pointerMove(e: React.PointerEvent<SVGSVGElement>) {
    const previous = pointers.current.get(e.pointerId); if (!previous) return;
    const next = localPoint(e.clientX, e.clientY), before = [...pointers.current.values()];
    pointers.current.set(e.pointerId, next);
    const activeView = currentView();
    if (pointers.current.size === 1) {
      const wasMoving = drag.current.moved;
      if (Math.hypot(next.x - drag.current.origin.x, next.y - drag.current.origin.y) > 4) drag.current.moved = true;
      markInteraction(drag.current.moved);
      if (drag.current.moved) editCamera(transformCameraAt(cameraRef.current, activeView, wasMoving ? previous : drag.current.origin, next));
    } else {
      markInteraction();
      const after = [...pointers.current.values()];
      editCamera(applyTwoPointerGesture(cameraRef.current, activeView, [before[0], before[1]], [after[0], after[1]]));
      drag.current.moved = true;
    }
  }
  function pointerUp(e: React.PointerEvent<SVGSVGElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    const single = pointers.current.size === 1;
    if(single)preferences.flush();
    pointers.current.delete(e.pointerId); lastInteraction.current = performance.now();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!single || drag.current.moved) return;
    const released=localPoint(e.clientX,e.clientY);
    if(Math.hypot(released.x-drag.current.origin.x,released.y-drag.current.origin.y)>4)return;
    const hit=cornerMarkers[drag.current.turn];
    if(hit){
      selectMarker(hit.corner.physicalId,hit.point.progress);
      return;
    }
    const activeView = currentView();
    const nearest = closestPointOnTrack(trajectory, screenToWorld(released, activeView));
    if (!nearest || nearest.distance * activeView.pixelsPerMeter > 26) return;
    onSeek(nearest.progress);
  }
  function cancelPointer(e: React.PointerEvent<SVGSVGElement>) {
    if (pointers.current.delete(e.pointerId)) { drag.current.moved = true; lastInteraction.current = performance.now(); }
  }
  function keyboard(e: React.KeyboardEvent<SVGSVGElement>) {
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomAt(1.35); return; }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomAt(1 / 1.35); return; }
    if (e.key === '0') { e.preventDefault(); fitCircuit(); return; }
    if (e.key === '[' || e.key === ']') {
      e.preventDefault(); markInteraction(); const activeView = currentView(), center = { x: activeView.width / 2, y: activeView.height / 2 };
      editCamera(transformCameraAt(cameraRef.current, activeView, center, center, 1, (e.key === '[' ? -1 : 1) * Math.PI / 12));
    }
  }
  function selectMarker(id: string, progress: number) { markInteraction(false); onSelect(id); onSeek(progress); }
  function Car({ frame, base = false }: { frame: LapFrame; base?: boolean }) {
    const position = worldToScreen(frame, view), angle = (view.rotationRad - frame.headingRad) * radiansToDegrees;
    return <g transform={`translate(${position.x} ${position.y}) rotate(${angle})`} className={base ? 'car-marker baseline-car' : 'car-marker candidate-car'}>
      <path d="M-8 -4H5L9 0L5 4H-8Z" strokeWidth={1} /><path d="M2 -3V3" strokeWidth={1} />
    </g>;
  }
  const left = worldToScreen(edges.left[0], view), right = worldToScreen(edges.right[0], view);
  const wheel = candidateFrame.steeringWheelDeg;
  const steeringDirection = Math.abs(wheel) < .5 ? '·' : t(wheel > 0 ? 'L' : 'R');
  return <div className="track-viewport" ref={host}>
    <div className="map-tools">
      <button type="button" className="icon-button" onClick={fitCircuit} aria-label={t("Fit circuit to view")}><Icon name="fit" /></button>
      <button type="button" className="icon-button" onClick={() => zoomAt(1 / 1.35)} aria-label={t("Zoom out")}><Icon name="minus" /></button>
      <button type="button" className="icon-button" onClick={() => zoomAt(1.35)} aria-label={t("Zoom in")}><Icon name="plus" /></button>
    </div>
    <svg ref={svgRef} className="track-svg" viewBox={`0 0 ${size.width} ${size.height}`} role="group" tabIndex={0} style={{ touchAction: 'none' }}
      aria-label={t('{track}, {direction} study. Drag to pan; pinch to zoom and rotate; tap the racing line to seek. Keyboard: brackets rotate, plus or minus zoom, zero fits the circuit.',{track:t(track.name),direction:t(candidate.direction)})}
      onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={cancelPointer} onLostPointerCapture={cancelPointer} onKeyDown={keyboard}>
      <g transform={`translate(${size.width / 2} ${size.height / 2}) rotate(${camera.rotationRad * radiansToDegrees}) scale(${view.pixelsPerMeter}) translate(${-camera.x} ${camera.y})`}>
        <path d={roadPath} className="road-outline" strokeWidth={3} />
        <path d={roadPath} className="road-surface" fillRule="nonzero" />
        {selectionPath && <path d={selectionPath} className="selected-road" />}
        {showBaseline && baselinePath && <path d={baselinePath} className="baseline-line" vectorEffect="non-scaling-stroke" />}
        {lineMode === 'line' ? <path d={candidatePath} className="candidate-line" vectorEffect="non-scaling-stroke" /> : phasePaths.map((segment, index) => <path key={index} d={segment.d} className={`candidate-line phase-${segment.phase}`} vectorEffect="non-scaling-stroke" />)}
      </g>
      {[.17, .49, .77].map(progress => {
        const p = sampleLapAtProgress(candidate, progress), position = worldToScreen(p, view), angle = (view.rotationRad - p.headingRad) * radiansToDegrees;
        return <path key={progress} d="M-6 -4L0 0L-6 4" transform={`translate(${position.x} ${position.y}) rotate(${angle})`} className="direction-arrow" strokeWidth={1.4} />;
      })}
      <line x1={left.x} y1={left.y} x2={right.x} y2={right.y} className="start-line" />
      {sectorMarkers.map((marker,i) => {
        const left = worldToScreen(marker.left, view), right = worldToScreen(marker.right, view), center = worldToScreen(marker.center, view);
        const offset = labelOffsets[cornerMarkers.length+i];
        const label = { x:center.x+offset.x, y:center.y+offset.y };
        if (center.x < -30 || center.x > size.width + 30 || center.y < -30 || center.y > size.height + 30) return null;
        return <g key={marker.id} className="map-sector-marker" data-sector={marker.id}>
          <title>{t('{sector} entry · {quality}',{sector:t(marker.label),quality:t(marker.quality === 'estimated' ? 'study timing sector' : 'sourced timing sector')})}</title>
          <line x1={left.x} y1={left.y} x2={right.x} y2={right.y} className="map-sector-line" />
          <line x1={center.x} y1={center.y} x2={label.x} y2={label.y} className="corner-leader" />
          <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central" className="map-sector-label">{size.width<=620?marker.id:t(marker.label)}</text>
        </g>;
      })}
      {camera.zoom >= 2 && view.pixelsPerMeter >= .65 && distanceBoards.map(board => {
        const anchor = worldToScreen(board, view);
        const roadPoint = worldToScreen(board.road, view);
        const dx = anchor.x - roadPoint.x, dy = anchor.y - roadPoint.y, magnitude = Math.hypot(dx, dy) || 1;
        const label = { x: anchor.x + dx / magnitude * 12, y: anchor.y + dy / magnitude * 12 };
        if (label.x < -20 || label.x > size.width + 20 || label.y < -12 || label.y > size.height + 12) return null;
        return <g key={board.id} className="map-distance-board" data-distance={board.distanceM} data-corner={board.cornerId} data-placement={board.placement} data-tone={board.tone}>
          <title>{board.placement
            ? t('{corner} · {distance} m board · {source}',{distance:board.distanceM,corner:board.cornerId,source:t(board.placement === 'film' ? 'estimated from onboard footage' : 'estimated study marker')})
            : t('{distance} m before {corner} turn-in · {provenance}',{distance:board.distanceM,corner:board.cornerId,provenance:t(board.provenance === 'modeled' ? 'modeled reference placement' : 'sourced track marker')})}</title>
          <line x1={anchor.x} y1={anchor.y} x2={label.x} y2={label.y} />
          <rect x={label.x - 15} y={label.y - 8} width={30} height={16} />
          <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central">{board.distanceM}</text>
        </g>;
      })}
      {cornerMarkers.map(({ corner, point }, i) => {
        const anchor = worldToScreen(point, view);
        const label = { x:anchor.x+labelOffsets[i].x, y:anchor.y+labelOffsets[i].y };
        const active = selectedId === corner.physicalId;
        return <g key={corner.physicalId} role="button" aria-pressed={active} tabIndex={0} className={`corner-label ${active ? 'active' : ''}`} aria-label={t('Select {corner}, calculated racing apex',{corner:turnName(corner.physicalId,corner.label,t)})} data-apex-progress={point.progress.toFixed(9)} data-corner={corner.physicalId}
          onClick={e => { if(e.detail===0) selectMarker(corner.physicalId, point.progress); }}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); selectMarker(corner.physicalId, point.progress); } }}>
          <title>{t('{corner} · calculated racing apex · closest inside-edge approach',{corner:turnName(corner.physicalId,corner.label,t)})}</title>
          <rect className="corner-hit-target" x={label.x-14} y={label.y-12} width={28} height={24} aria-hidden="true" style={{ fill: 'transparent', stroke: 'none', pointerEvents: 'all' }} />
          <line x1={anchor.x} y1={anchor.y} x2={label.x} y2={label.y} className="corner-leader" pointerEvents="none" />
          <circle cx={anchor.x} cy={anchor.y} r={6} fill="transparent" aria-hidden="true" />
          <circle cx={anchor.x} cy={anchor.y} r={active ? 4.5 : 3} className={`apex-marker ${active ? 'active' : ''}`} strokeWidth={1.4} />
          {active && <rect x={label.x - 13} y={label.y - 12} width={26} height={24} strokeWidth={1} />}
          <text x={label.x} y={label.y} fontSize={12} textAnchor="middle" dominantBaseline="central">{corner.physicalId.replace(/^T/, '').padStart(2, '0')}</text>
        </g>;
      })}
      {showBaseline && <Car frame={baselineFrame} base />}<Car frame={candidateFrame} />
    </svg>
    <div className="map-footer">
      <div className="view-mode" role="group" aria-label={t("Racing line display")}><button type="button" aria-pressed={lineMode === 'inputs'} onClick={() => setLineMode('inputs')}>{t("Inputs")}</button><button type="button" aria-pressed={lineMode === 'line'} onClick={() => setLineMode('line')}>{t("Line")}</button></div>
      {lineMode === 'line' ? <span className="line-key candidate-key">{t("Candidate")}</span> : <><span className="line-key brake-key">{t("Brake")}</span><span className="line-key throttle-key">{t("Throttle")}</span><span className="line-key candidate-key">{t("Coast")}</span></>}
      <button type="button" className={`line-key baseline-key ${showBaseline ? '' : 'disabled'}`} aria-pressed={showBaseline} onClick={onBaselineVisibility}>{t("Baseline")}</button>
    </div>
    <div className="map-live-hud">
      <output className="map-speed" aria-label={t('Candidate speed {speed} kilometers per hour',{speed:candidateFrame.speedKph.toFixed(0)})}>{candidateFrame.speedKph.toFixed(0)}<span className="map-speed-unit">km/h</span></output>
      <div className="map-steering" title={t("Modeled steering-wheel angle; positive is left")}>
        <svg viewBox="0 0 36 36" role="img" aria-label={Math.abs(wheel) < .5 ? t('Steering centered') : t('Steering {degrees} degrees {direction}',{degrees:Math.abs(wheel).toFixed(0),direction:t(wheel > 0 ? 'left' : 'right')})}>
          <g className="steering-wheel" transform={`rotate(${-wheel} 18 18)`} fill="none" stroke="currentColor" strokeWidth={1.8}>
            <circle cx={18} cy={18} r={13} /><circle cx={18} cy={18} r={3} /><path d="M5 18H15M21 18H31M18 21V31" /><path d="M18 5V9" strokeWidth={3} />
          </g>
        </svg>
        <span className="steering-reading">{steeringDirection} {Math.abs(wheel).toFixed(0)}°</span>
      </div>
    </div>
  </div>;
}
