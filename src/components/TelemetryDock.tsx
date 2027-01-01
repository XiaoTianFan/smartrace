import {lineSamples} from '../model/lineSeries';
import {telemetryTrace, type MetricKey} from '../lib/telemetryTrace';
import { useI18n } from '../i18n';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { sampleLapAtProgress, type LapFrame, type LapResult, type LapSample } from '../model';
import type { TrackLens } from '../lib/trackLens';
import {
  centeredTelemetryWindow, MIN_TELEMETRY_SPAN, panTelemetryWindow, pinchTelemetryWindow,
  progressInTelemetryWindow, revealTelemetryCursor, telemetrySpan, zoomTelemetryWindow,
  type TelemetryWindow,
} from '../lib/telemetryWindow';
import { Icon, formatTime, formatDelta, deltaClass } from './Icons';

interface Props {
  candidate: LapResult; baseline: LapResult; frame: LapFrame; elapsed: number; playing: boolean;
  rate: number; showBaseline: boolean; selectedId: string; trackLength: number; lens?: TrackLens; mode?: 'map' | 'drive';
  onPlay: () => void; onRestart: () => void; onRate: (rate: number) => void; onSeek: (progress: number) => void;
}
type WindowPoint = { progress: number; sample: LapSample };
const wrap = (progress: number) => ((progress % 1) + 1) % 1;

/** Lift a physical lap position into a contiguous view, including a start/finish crossing. */
export function progressInWindow(progress: number, start: number, end: number): number | null {
  return progressInTelemetryWindow(progress, { start, end });
}

/** Interpolate camera boundaries so clipped traces do not develop endpoint gaps. */
export function lapInWindow(lap: LapResult, start: number, end: number): WindowPoint[] {
  const result: WindowPoint[] = [{ progress: start, sample: sampleLapAtProgress(lap, wrap(start)) }];
  for (let cycle = Math.floor(start); cycle <= Math.floor(end); cycle++) {
    for (const sample of lap.samples) {
      const progress = sample.progress + cycle;
      if (progress > start + 1e-9 && progress < end - 1e-9) result.push({ progress, sample });
    }
  }
  result.push({ progress: end, sample: sampleLapAtProgress(lap, wrap(end)) });
  return result;
}

function intervalInWindow(start: number, end: number, windowStart: number, windowEnd: number) {
  const result: [number, number][] = [];
  const unwrappedEnd = end >= start ? end : end + 1;
  for (let cycle = Math.floor(windowStart) - 1; cycle <= Math.floor(windowEnd); cycle++) {
    const a = Math.max(windowStart, start + cycle), b = Math.min(windowEnd, unwrappedEnd + cycle);
    if (b > a) result.push([a, b]);
  }
  return result;
}

export function TelemetryDock(props: Props) {
  const {t} = useI18n();
  const host = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(() => {
    const w = typeof window === 'undefined' ? 0 : window.innerWidth;
    return w > 0 && w <= 700 ? w : 1200;
  });
  const [dragging, setDragging] = useState(false);
  const [driveWindow, setDriveWindow] = useState<TelemetryWindow>({ start: 0, end: 1 });
  const driveMode = props.mode === 'drive';
  const driveSpan = telemetrySpan(driveWindow);
  const shownDriveWindow = props.playing && !dragging ? centeredTelemetryWindow(props.frame.progress, driveSpan) : driveWindow;
  const previousCursor = useRef({ progress: props.frame.progress, playing: props.playing, driveMode });
  const manualPauseWindow = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    kind: 'seek' | 'pan' | 'pinch'; window: TelemetryWindow; x: number; midpoint: number; distance: number;
  } | null>(null);
  const wheelHandler = useRef<(event: WheelEvent) => void>(() => {});
  const clipId = `trace-window-${useId().replace(/:/g, '')}`;
  useEffect(() => {
    if (!host.current) return;
    const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width));
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);

  // Playback follows directly from the shared cursor, with no second animation clock.
  // Preserve its last centered frame when paused, and reveal external slider/turn jumps.
  useLayoutEffect(() => {
    const previous = previousCursor.current;
    if (driveMode && !props.playing && !dragging) {
      if ((previous.playing || !previous.driveMode) && !manualPauseWindow.current) {
        setDriveWindow(window => centeredTelemetryWindow(props.frame.progress, telemetrySpan(window)));
      } else if (Math.abs(previous.progress - props.frame.progress) > 1e-10) {
        setDriveWindow(window => revealTelemetryCursor(window, props.frame.progress));
      }
    }
    manualPauseWindow.current = false;
    previousCursor.current = { progress: props.frame.progress, playing: props.playing, driveMode };
  }, [props.frame.progress, props.playing, driveMode, dragging]);

  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => wheelHandler.current(event);
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  const empty = driveMode ? false : props.lens?.empty ?? false;
  const fullLap = driveMode ? driveSpan >= 1 - 1e-9 : props.lens?.fullLap ?? true;
  const start = fullLap ? 0 : driveMode ? shownDriveWindow.start : props.lens?.startProgress ?? 0;
  const end = fullLap ? 1 : driveMode ? shownDriveWindow.end : Math.min(start + 1, Math.max(start + 1e-7, props.lens?.endProgress ?? 1));
  const span = end - start;
  const left = width < 600 ? 66 : 80, right = 12, rowHeight = 42, top = 24, bottom = 19;
  const height = top + rowHeight * 4 + bottom, chartWidth = Math.max(10, width - left - right);
  const xAt = (progress: number) => left + (progress - start) / span * chartWidth;
  const maxSpeed = Math.max(40, Math.ceil(Math.max(props.candidate.maxSpeedKph, props.baseline.maxSpeedKph) / 40) * 40);
  const maxSteering = useMemo(() => {
    let extent=0;
    for(const lap of props.candidate===props.baseline?[props.candidate]:[props.candidate,props.baseline]){
      for(const sample of lineSamples(lap))extent=Math.max(extent,Math.abs(sample.steeringWheelDeg));
    }
    return Math.max(30, Math.ceil(extent / 30) * 30);
  }, [props.candidate, props.baseline]);
  const rows = useMemo<{key:MetricKey;label:string;unit:string;min:number;max:number;color:string}[]>(()=>[
    { key: 'speedKph', label: 'SPEED', unit: 'km/h', min: 0, max: maxSpeed, color: 'var(--candidate)' },
    { key: 'throttlePct', label: 'THROTTLE', unit: '%', min: 0, max: 100, color: 'var(--throttle)' },
    { key: 'brakePct', label: 'BRAKE', unit: '%', min: 0, max: 100, color: 'var(--brake)' },
    { key: 'steeringWheelDeg', label: 'STEERING', unit: '°', min: -maxSteering, max: maxSteering, color: 'var(--steering)' },
  ],[maxSpeed,maxSteering]);
  // Keep the dense traces immutable during playback. The viewport clips/transforms
  // the same segments that numeric interpolation uses, including across the seam.
  const paths = useMemo(() => rows.map((row, index) => {
    const y0 = top + index * rowHeight + 5, y1 = top + (index + 1) * rowHeight - 6;
    const yAt = (value: number) => y1 - (Math.max(row.min, Math.min(row.max, value)) - row.min) / (row.max - row.min) * (y1 - y0);
    const line=(lap:LapResult)=>telemetryTrace(lap,row.key,row.min,row.max,y0,y1);
    const candidate=line(props.candidate);
    const baseline=props.candidate===props.baseline?null:line(props.baseline);
    return {candidate,baseline,y0,y1,yAt};
  }), [props.candidate, props.baseline, rows]);

  // Keep the chart SVG in place while the cursor, tooltips and live
  // numbers move. Panning and zooming change the path transforms only.
  const grid=useMemo(()=>rows.map((row,index)=>{
    const y=top+index*rowHeight,steering=row.key==='steeringWheelDeg';
    return <>
      <line className="trace-grid" x1={left} x2={width - right} y1={paths[index].y1} y2={paths[index].y1} />
      <line className="trace-grid faint" x1={left} x2={width - right} y1={paths[index].y0} y2={paths[index].y0} />
      {steering && <><line className="trace-zero" x1={left} x2={width - right} y1={paths[index].yAt(0)} y2={paths[index].yAt(0)} /><text className="steering-axis" x={left - 5} y={paths[index].y0 + 3} textAnchor="end">+{t("L")}</text><text className="steering-axis" x={left - 5} y={paths[index].yAt(0) + 3} textAnchor="end">0</text><text className="steering-axis" x={left - 5} y={paths[index].y1 + 3} textAnchor="end">−{t("R")}</text></>}
      <text className="trace-label" x={6} y={y + 14}>{t(row.label)}</text>
    </>;
  }),[rows,paths,t,width,left]);
  const layers=useMemo(()=>{
    if(empty)return [];
    const traceCycles = Array.from({ length: Math.floor(end - 1e-9) - Math.floor(start) + 1 }, (_, index) => Math.floor(start) + index);
    return rows.map((row,index)=>traceCycles.map(cycle => <g key={cycle} transform={`matrix(${chartWidth / span} 0 0 1 ${left + (cycle - start) / span * chartWidth} 0)`}>
        {props.showBaseline && paths[index].baseline && <path d={paths[index].baseline!} className="trace-baseline" vectorEffect="non-scaling-stroke" />}
        <path d={paths[index].candidate} className="trace-candidate" fill="none" stroke={row.color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
      </g>));
  },[rows,paths,empty,props.showBaseline,left,chartWidth,span,start,end]);

  const baselineAtCursor = props.candidate===props.baseline ? props.frame : sampleLapAtProgress(props.baseline, props.frame.progress);
  const cursorProgress = empty ? null : progressInWindow(props.frame.progress, start, end);
  const cursorX = cursorProgress === null ? null : xAt(cursorProgress);
  const currentSection = props.candidate.sections.find(section => section.endProgress >= section.startProgress
    ? props.frame.progress >= section.startProgress && props.frame.progress < section.endProgress
    : props.frame.progress >= section.startProgress || props.frame.progress < section.endProgress);
  const sectionIndex = props.candidate.sections.indexOf(currentSection!);
  const nextSection = props.candidate.sections[(sectionIndex + 1) % props.candidate.sections.length];
  const currentTurn = props.frame.physicalCornerId || `${currentSection?.physicalCornerId || t('START')} → ${nextSection?.physicalCornerId || 'T1'}`;
  const turnTicks = useMemo(() => {
    if (empty) return [];
    const ticks = props.candidate.corners.flatMap(corner => {
      const canonical = wrap(corner.apexM / props.trackLength), found = [];
      for (let cycle = Math.floor(start) - 1; cycle <= Math.floor(end); cycle++) {
        const progress = canonical + cycle;
        if (progress < start || progress > end) continue;
        const x = xAt(progress), halfWidth = corner.physicalId.length * 3 + 4;
        const labelX = Math.max(left + halfWidth, Math.min(width - right - halfWidth, x));
        found.push({ corner, progress, x, labelX, halfWidth, lane: -1 });
      }
      return found;
    });
    const occupied: [number, number][][] = [[], []];
    [...ticks].sort((a, b) => Number(b.corner.physicalId === props.selectedId) - Number(a.corner.physicalId === props.selectedId) || a.x - b.x).forEach(tick => {
      // Reserve only the header strip for drive zoom controls; traces remain full width.
      if (driveMode && tick.labelX + tick.halfWidth > width - right - 126) return;
      tick.lane = occupied.findIndex(lane => lane.every(([a, b]) => tick.labelX + tick.halfWidth + 2 < a || tick.labelX - tick.halfWidth - 2 > b));
      if (tick.lane >= 0) occupied[tick.lane].push([tick.labelX - tick.halfWidth, tick.labelX + tick.halfWidth]);
    });
    return ticks.sort((a, b) => a.progress - b.progress)
      .map(({ corner, progress, x, labelX, lane }) =>
        <g key={`${corner.physicalId}-${progress}`} className={`trace-turn ${corner.physicalId === props.selectedId ? 'selected' : ''}`}>
          <line x1={x} x2={x} y1={top - 2} y2={top + rowHeight * 4} />
          {lane >= 0 && <text x={labelX} y={lane === 0 ? 10 : 21} textAnchor="middle"
            onPointerDown={e => e.stopPropagation()} onClick={() => props.onSeek(wrap(progress))}>{corner.physicalId}</text>}
        </g>);
  }, [props.candidate, props.trackLength, props.selectedId, props.onSeek, width, start, end, empty, driveMode]);
  const section = props.candidate.sections.find(item => item.physicalCornerId === props.selectedId);
  const sectionRanges = section && !empty ? intervalInWindow(section.startProgress, section.endProgress, start, end) : [];

  function seek(clientX: number) {
    if (empty) return;
    const rect = svg.current!.getBoundingClientRect();
    const localX = (clientX - rect.left) * width / rect.width;
    const fraction = Math.max(0, Math.min(1 - 1e-9, (localX - left) / chartWidth));
    props.onSeek(wrap(start + fraction * span));
  }
  function chartFraction(clientX: number) {
    const rect = svg.current!.getBoundingClientRect();
    return ((clientX - rect.left) * width / rect.width - left) / chartWidth;
  }
  function zoomBy(factor: number) {
    setDriveWindow(centeredTelemetryWindow(props.frame.progress, driveSpan * factor));
  }
  function pointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (empty || event.button > 1) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    setDragging(true);
    const window = { start, end };
    if (driveMode) setDriveWindow(window);
    if (driveMode && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = {
        kind: 'pinch', window, x: 0,
        midpoint: chartFraction((a.x + b.x) / 2), distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      };
      return;
    }
    const pan = driveMode && (event.shiftKey || event.altKey || event.button === 1);
    gesture.current = { kind: pan ? 'pan' : 'seek', window, x: chartFraction(event.clientX), midpoint: 0, distance: 0 };
    if (pan) props.onSeek(props.frame.progress);
    else seek(event.clientX);
  }
  function pointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const active = gesture.current;
    if (!active) return;
    if (driveMode && active.kind === 'pinch' && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const scale = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) / active.distance;
      setDriveWindow(pinchTelemetryWindow(active.window, scale, active.midpoint, chartFraction((a.x + b.x) / 2)));
    } else if (driveMode && active.kind === 'pan') {
      setDriveWindow(panTelemetryWindow(active.window, active.x - chartFraction(event.clientX)));
    } else if (active.kind === 'seek') seek(event.clientX);
  }
  function pointerUp(event: ReactPointerEvent<SVGSVGElement>) {
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (pointers.current.size === 0) {
      gesture.current = null;
      setDragging(false);
    } else if (driveMode && gesture.current?.kind === 'pinch') {
      const remaining = [...pointers.current.values()][0];
      gesture.current = { kind: 'pan', window: { start, end }, x: chartFraction(remaining.x), midpoint: 0, distance: 0 };
    }
  }
  useLayoutEffect(() => {
    wheelHandler.current = event => {
      if (!driveMode || empty) return;
      event.preventDefault();
      const deltaScale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? chartWidth : 1;
      const horizontal = event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (horizontal) {
        const delta = Math.abs(event.deltaX) > .1 ? event.deltaX : event.deltaY;
        setDriveWindow(panTelemetryWindow({ start, end }, delta * deltaScale / chartWidth));
        manualPauseWindow.current = props.playing;
        if (props.playing) props.onSeek(props.frame.progress);
      } else {
        const factor = Math.exp(Math.max(-.7, Math.min(.7, event.deltaY * deltaScale * .003)));
        setDriveWindow(props.playing
          ? centeredTelemetryWindow(props.frame.progress, span * factor)
          : zoomTelemetryWindow({ start, end }, factor, chartFraction(event.clientX)));
      }
    };
  });
  const axis=useMemo(()=>{
    if(empty)return null;
    const axisFractions = width < 450 ? [0, .5, 1] : [0, .25, .5, .75, 1];
    const distanceLabel = (progress: number) => {
      const physical = fullLap && Math.abs(progress - 1) < 1e-8 ? 1 : wrap(progress);
      return `${(physical * props.trackLength / 1000).toFixed(span < .12 ? 3 : 2)} km`;
    };
    return axisFractions.map(fraction =>
      <text key={fraction} className="trace-axis" x={left + fraction * chartWidth} y={height - 4}
        textAnchor={fraction === 0 ? 'start' : fraction === 1 ? 'end' : 'middle'}>{distanceLabel(start + fraction * span)}</text>);
  },[width,start,span,chartWidth,left,height,props.trackLength,fullLap,empty]);

  return <section className="telemetry-dock" aria-label={t("Synchronized lap telemetry")} data-window-start={start} data-window-end={end} data-window-empty={empty} data-window-mode={driveMode ? 'drive' : 'map'} data-window-span={span}>
    <div className="playback-toolbar">
      <button type="button" className="icon-button" onClick={props.onPlay} aria-label={t(props.playing ? 'Pause playback' : 'Play lap')}><Icon name={props.playing ? 'pause' : 'play'} /></button>
      <button type="button" className="icon-button" onClick={props.onRestart} aria-label={t("Restart lap")}><Icon name="reset" /></button>
      <label className="select-wrap rate-select"><span className="sr-only">{t("Playback speed")}</span><select value={props.rate} onChange={e => props.onRate(Number(e.target.value))} aria-label={t("Playback speed")}><option value={.25}>0.25×</option><option value={.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option></select><Icon name="chevron" /></label>
      <output className="current-turn" aria-label={t("Current track section")}>{currentTurn}</output>
      <output className="playback-time">{formatTime(props.elapsed)} <span>/ {formatTime(props.candidate.lapTimeS)}</span></output>
      <output className={`mobile-lap-delta ${deltaClass(props.candidate.lapTimeS - props.baseline.lapTimeS)}`} aria-label={t("Whole-lap difference from baseline")}><span>Δ</span>{formatDelta(props.candidate.lapTimeS - props.baseline.lapTimeS)}</output>
      <span className="model-estimate">{t("MODEL EST.")}</span>
      <input className="lap-scrubber" type="range" min={0} max={1} step={.0001} value={props.frame.progress} onChange={e => props.onSeek(Number(e.target.value))} aria-label={t("Whole lap position")} />
    </div>
    <div className="telemetry-charts" ref={host}>
      {driveMode && <div className="telemetry-zoom-tools" role="group" aria-label={t("Telemetry horizontal zoom")}>
        <button type="button" onClick={() => setDriveWindow({ start: 0, end: 1 })} aria-label={t("Fit whole lap telemetry")} disabled={fullLap}>{t("FIT")}</button>
        <button type="button" onClick={() => zoomBy(1.6)} aria-label={t("Zoom telemetry out")} disabled={fullLap}>−</button>
        <output className="telemetry-zoom-scale" aria-label={t("Telemetry zoom")}>{(1 / span).toFixed(span > .67 ? 0 : 1)}×</output>
        <button type="button" onClick={() => zoomBy(1 / 1.6)} aria-label={t("Zoom telemetry in")} disabled={span <= MIN_TELEMETRY_SPAN + 1e-9}>+</button>
      </div>}
      <svg ref={svg} viewBox={`0 0 ${width} ${height}`} height={height} role="img" tabIndex={driveMode ? 0 : undefined} aria-label={t('{window}: speed, throttle, brake and steering. Positive steering is left; negative is right.',{window:t(fullLap ? 'Whole lap' : driveMode ? 'Zoomed driving telemetry' : 'Map-visible track arc')})} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={event => { pointers.current.clear(); gesture.current = null; setDragging(false); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }} onKeyDown={event => {
        if (!driveMode) return;
        if (event.key === '+' || event.key === '=') { event.preventDefault(); zoomBy(1 / 1.6); }
        else if (event.key === '-') { event.preventDefault(); zoomBy(1.6); }
        else if (event.key === '0' || event.key === 'Home') { event.preventDefault(); setDriveWindow({ start: 0, end: 1 }); }
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault(); setDriveWindow(panTelemetryWindow({ start, end }, event.key === 'ArrowLeft' ? -.2 : .2));
          manualPauseWindow.current = props.playing;
          if (props.playing) props.onSeek(props.frame.progress);
        }
      }}>
        <defs><clipPath id={clipId}><rect x={left} y={top - 2} width={chartWidth} height={rowHeight * 4 + 2} /></clipPath></defs>
        {turnTicks}
        <g clipPath={`url(#${clipId})`}>{sectionRanges.map(([a, b], index) => <rect key={index} className="trace-section" x={xAt(a)} y={top} width={(b - a) / span * chartWidth} height={rowHeight * 4} />)}</g>
        {rows.map((row, index) => {
          const y = top + index * rowHeight, value = props.frame[row.key];
          const steering = row.key === 'steeringWheelDeg';
          return <g key={row.key} data-trace={row.key}>
            {grid[index]}
            <text className="trace-value" x={6} y={y + 31}>{empty ? '—' : steering ? `${Math.abs(value).toFixed(0)}°${Math.abs(value) < .5 ? '' : value > 0 ? ` ${t('L')}` : ` ${t('R')}`}` : value.toFixed(0)} {!steering && <tspan>{row.unit}</tspan>}</text>
            <g clipPath={`url(#${clipId})`}>
              {layers[index]}
              {cursorX !== null && <circle cx={cursorX} cy={paths[index].yAt(value)} r={2.3} fill={row.color} />}
            </g>
            <title>{t('{metric}: candidate {candidate}, baseline {baseline} {unit}',{metric:t(row.label),candidate:value.toFixed(1),baseline:baselineAtCursor[row.key].toFixed(1),unit:row.unit})}</title>
          </g>;
        })}
        {axis}
        {cursorX !== null && <line className="trace-cursor" x1={cursorX} x2={cursorX} y1={top} y2={top + rowHeight * 4} />}
        {empty && <text className="trace-empty" x={left + chartWidth / 2} y={top + rowHeight * 2} textAnchor="middle">{t("NO TRACK IN VIEW")}</text>}
      </svg>
    </div>
  </section>;
}
