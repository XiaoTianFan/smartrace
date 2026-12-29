/** A contiguous distance window on a closed lap. A seam-crossing end can exceed 1. */
export interface TelemetryWindow { start: number; end: number; }
export const MIN_TELEMETRY_SPAN = 1 / 64;
const EPS = 1e-9;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const wrap = (value: number) => ((value % 1) + 1) % 1;

export function telemetrySpan(window: TelemetryWindow): number {
  return clamp(window.end - window.start, MIN_TELEMETRY_SPAN, 1);
}

export function normalizeTelemetryWindow(start: number, span: number): TelemetryWindow {
  const safeSpan = clamp(Number.isFinite(span) ? span : 1, MIN_TELEMETRY_SPAN, 1);
  if (safeSpan >= 1 - EPS) return { start: 0, end: 1 };
  const safeStart = Number.isFinite(start) ? wrap(start) : 0;
  return { start: safeStart, end: safeStart + safeSpan };
}

export function centeredTelemetryWindow(progress: number, span: number): TelemetryWindow {
  const safeSpan = clamp(Number.isFinite(span) ? span : 1, MIN_TELEMETRY_SPAN, 1);
  return normalizeTelemetryWindow(progress - safeSpan / 2, safeSpan);
}

/** Lift the cursor into this lap cycle without splitting a finish-line crossing. */
export function progressInTelemetryWindow(progress: number, window: TelemetryWindow): number | null {
  const canonical = wrap(progress);
  const lifted = canonical + Math.ceil(window.start - canonical - EPS);
  return lifted >= window.start - EPS && lifted <= window.end + EPS ? lifted : null;
}

/** A positive factor widens the window. The position under the pointer stays fixed. */
export function zoomTelemetryWindow(window: TelemetryWindow, factor: number, anchorFraction = .5): TelemetryWindow {
  const span = telemetrySpan(window), anchor = clamp(anchorFraction, 0, 1);
  const nextSpan = clamp(span * (Number.isFinite(factor) && factor > 0 ? factor : 1), MIN_TELEMETRY_SPAN, 1);
  return normalizeTelemetryWindow(window.start + span * anchor - nextSpan * anchor, nextSpan);
}

/** Fractional pan is measured in visible-window widths, independent of zoom. */
export function panTelemetryWindow(window: TelemetryWindow, deltaFraction: number): TelemetryWindow {
  const span = telemetrySpan(window);
  return normalizeTelemetryWindow(window.start + span * deltaFraction, span);
}

/** Paused external scrubs bring the cursor back before it reaches either edge. */
export function revealTelemetryCursor(window: TelemetryWindow, progress: number): TelemetryWindow {
  const span = telemetrySpan(window);
  if (span >= 1 - EPS) return { start: 0, end: 1 };
  const cursor = progressInTelemetryWindow(progress, window);
  const fraction = cursor === null ? -1 : (cursor - window.start) / span;
  return fraction < .25 || fraction > .75 ? centeredTelemetryWindow(progress, span) : window;
}

/** Pinch spread changes scale; movement of the pinch midpoint pans at that scale. */
export function pinchTelemetryWindow(window: TelemetryWindow, scaleFactor: number, initialMidpoint: number, currentMidpoint: number): TelemetryWindow {
  const span = telemetrySpan(window);
  const nextSpan = clamp(span / Math.max(.01, scaleFactor), MIN_TELEMETRY_SPAN, 1);
  const anchor = window.start + span * initialMidpoint;
  return normalizeTelemetryWindow(anchor - nextSpan * currentMidpoint, nextSpan);
}
