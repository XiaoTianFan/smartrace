/** Shared geometry for the map camera and the telemetry window. World coordinates are X east / Y north. */
export interface Point2 { x: number; y: number; }
export interface ProgressPoint extends Point2 { progress: number; }
export interface CameraPose { x: number; y: number; zoom: number; rotationRad: number; }
export interface CameraView {
  x: number; y: number; width: number; height: number; pixelsPerMeter: number; rotationRad: number;
}
export interface ScreenRect { left: number; top: number; right: number; bottom: number; }
export interface TrackLens {
  /** Normalized lap position. A seam-crossing window has endProgress > 1. */
  startProgress: number; endProgress: number;
  empty: boolean; fullLap: boolean; carVisible: boolean;
}
export interface ClippedTrackSegment {
  startProgress: number; endProgress: number; start: Point2; end: Point2;
}
export interface VisibleTrackArc {
  startProgress: number; endProgress: number; segments: ClippedTrackSegment[];
}
const EPS = 1e-9;
export const wrapProgress = (value: number) => ((value % 1) + 1) % 1;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function cameraView(camera: CameraPose, width: number, height: number, fitPixelsPerMeter: number): CameraView {
  return { x: camera.x, y: camera.y, rotationRad: camera.rotationRad, width, height, pixelsPerMeter: fitPixelsPerMeter * camera.zoom };
}

/** Y projection is applied once; every orientation thereafter is a rotation, never an axis swap. */
export function worldToScreen(point: Point2, view: CameraView): Point2 {
  const dx = (point.x - view.x) * view.pixelsPerMeter;
  const dy = -(point.y - view.y) * view.pixelsPerMeter;
  const c = Math.cos(view.rotationRad), s = Math.sin(view.rotationRad);
  return { x: view.width / 2 + c * dx - s * dy, y: view.height / 2 + s * dx + c * dy };
}
export function screenToWorld(point: Point2, view: CameraView): Point2 {
  const dx = (point.x - view.width / 2) / view.pixelsPerMeter;
  const dy = (point.y - view.height / 2) / view.pixelsPerMeter;
  const c = Math.cos(view.rotationRad), s = Math.sin(view.rotationRad);
  return { x: view.x + c * dx + s * dy, y: view.y + s * dx - c * dy };
}
export function viewportRect(view: Pick<CameraView, 'width' | 'height'>): ScreenRect {
  return { left: 0, top: 0, right: view.width, bottom: view.height };
}
export function pointInRect(point: Point2, rect: ScreenRect): boolean {
  return point.x >= rect.left - EPS && point.x <= rect.right + EPS && point.y >= rect.top - EPS && point.y <= rect.bottom + EPS;
}

/** Liang–Barsky clipping includes crossings whose two original endpoints are both outside. */
export function clipSegmentToRect(a: Point2, b: Point2, rect: ScreenRect): { t0: number; t1: number; start: Point2; end: Point2 } | null {
  const dx = b.x - a.x, dy = b.y - a.y;
  // Interior segments need no intersections. Use the same endpoint
  // arithmetic as the clipped case to keep nearest-arc selection stable.
  if (a.x >= rect.left && a.x <= rect.right && a.y >= rect.top && a.y <= rect.bottom &&
      b.x >= rect.left && b.x <= rect.right && b.y >= rect.top && b.y <= rect.bottom) {
    if (Math.abs(dx) <= EPS && Math.abs(dy) <= EPS && Math.hypot(dx, dy) <= EPS) return null;
    return { t0: 0, t1: 1, start: { x: a.x, y: a.y }, end: { x: a.x + dx, y: a.y + dy } };
  }
  if ((a.x < rect.left - EPS && b.x < rect.left - EPS) || (a.x > rect.right + EPS && b.x > rect.right + EPS) ||
      (a.y < rect.top - EPS && b.y < rect.top - EPS) || (a.y > rect.bottom + EPS && b.y > rect.bottom + EPS)) return null;
  let t0 = 0, t1 = 1;
  const constraints = [[-dx, a.x - rect.left], [dx, rect.right - a.x], [-dy, a.y - rect.top], [dy, rect.bottom - a.y]];
  for (const [p, q] of constraints) {
    if (Math.abs(p) < EPS) { if (q < -EPS) return null; continue; }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r);
    if (t0 > t1 + EPS) return null;
  }
  t0 = clamp(t0, 0, 1); t1 = clamp(t1, 0, 1);
  if (t1 - t0 <= EPS || Math.hypot(dx, dy) <= EPS) return null;
  return { t0, t1, start: { x: a.x + t0 * dx, y: a.y + t0 * dy }, end: { x: a.x + t1 * dx, y: a.y + t1 * dy } };
}

type SegmentRange = { begin: number; end: number };
type SegmentBounds = SegmentRange & { x: number; y: number; halfWidth: number; halfHeight: number };

/**
 * The solver publishes an immutable line. Index runs of 32 segments once per
 * line so following the car only clips the runs that can enter the viewport.
 * Include the endpoint after each run and the link back to sample zero.
 */
export function indexTrackLens(points: readonly ProgressPoint[]) {
  const groups: SegmentBounds[] = [];
  let regular = points.length > 1 && points[0].progress === 0;
  let shortest = Infinity;
  for (let begin = 0; begin < points.length; begin += 32) {
    const end = Math.min(points.length, begin + 32);
    let a = points[begin], x0 = a.x, y0 = a.y, x1 = a.x, y1 = a.y;
    for (let i = begin; i < end; i++) {
      const b = i + 1 === points.length ? points[0] : points[i + 1];
      const span = (i + 1 === points.length ? 1 : b.progress) - a.progress;
      if (!(span > 2 * EPS)) regular = false;
      shortest = Math.min(shortest, Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)));
      x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x);
      y0 = Math.min(y0, b.y); y1 = Math.max(y1, b.y);
      a = b;
    }
    groups.push({ begin, end, x: (x0 + x1) / 2, y: (y0 + y1) / 2, halfWidth: (x1 - x0) / 2, halfHeight: (y1 - y0) / 2 });
  }

  return (view: CameraView) => {
    const { pixelsPerMeter: scale, width, height } = view;
    const c = Math.abs(Math.cos(view.rotationRad)) * scale;
    const s = Math.abs(Math.sin(view.rotationRad)) * scale;
    // Enlarge the projected boxes slightly so the exact segment clipper
    // handles boundary cases. Only a continuous line can take the shortcut.
    const pad = 1e-6;
    let full = regular && shortest * scale > pad;
    const ranges: SegmentRange[] = [];
    for (const group of groups) {
      const { x, y } = worldToScreen(group, view);
      const w = c * group.halfWidth + s * group.halfHeight + pad;
      const h = s * group.halfWidth + c * group.halfHeight + pad;
      if (x - w < 0 || x + w > width || y - h < 0 || y + h > height) full = false;
      if (x + w < 0 || x - w > width || y + h < 0 || y - h > height) continue;
      const previous = ranges[ranges.length - 1];
      if (previous?.end === group.begin) previous.end = group.end;
      else ranges.push({ begin: group.begin, end: group.end });
    }
    if (full) {
      const rect = viewportRect(view);
      return (car: ProgressPoint): TrackLens => ({
        startProgress: 0, endProgress: 1, empty: false, fullLap: true,
        carVisible: pointInRect(worldToScreen(car, view), rect),
      });
    }
    const arcs = clipRanges(points, view, ranges);
    return (car: ProgressPoint) => selectTrackLens(arcs, view, car);
  };
}

/** Return actual connected portions of the CLOSED candidate polyline inside the visible SVG bounds. */
export function clipTrackToViewport(points: readonly ProgressPoint[], view: CameraView): VisibleTrackArc[] {
  return clipRanges(points, view, [{ begin: 0, end: points.length }]);
}

function clipRanges(points: readonly ProgressPoint[], view: CameraView, ranges: readonly SegmentRange[]): VisibleTrackArc[] {
  if (points.length < 2 || !ranges.length) return [];
  const rect = viewportRect(view);
  const arcs: VisibleTrackArc[] = [];
  for (const { begin, end } of ranges) {
    let b = worldToScreen(points[begin], view);
    for (let i = begin; i < end; i++) {
      const j = i + 1 === points.length ? 0 : i + 1;
      const a = b;
      b = worldToScreen(points[j], view);
      const clipped = clipSegmentToRect(a, b, rect);
      if (!clipped) continue;
      const p0 = points[i].progress, p1 = points[j].progress + (j === 0 ? 1 : 0);
      const startProgress = p0 + (p1 - p0) * clipped.t0;
      const endProgress = p0 + (p1 - p0) * clipped.t1;
      if (endProgress - startProgress <= EPS) continue;
      const segment = { startProgress, endProgress, start: clipped.start, end: clipped.end };
      const last = arcs[arcs.length - 1];
      if (last && startProgress <= last.endProgress + EPS) {
        last.endProgress = Math.max(last.endProgress, endProgress);
        last.segments.push(segment);
      } else arcs.push({ startProgress, endProgress, segments: [segment] });
    }
  }
  // The finish seam is not a physical break in a visible arc.
  const first = arcs[0], last = arcs.at(-1);
  const seam = points[0].progress;
  if (arcs.length > 1 && first.startProgress <= seam + EPS && last!.endProgress >= seam + 1 - EPS) {
    const merged: VisibleTrackArc = {
      startProgress: last!.startProgress,
      endProgress: first.endProgress + 1,
      segments: [...last!.segments, ...first.segments.map(segment => ({ ...segment, startProgress: segment.startProgress + 1, endProgress: segment.endProgress + 1 }))],
    };
    arcs.shift(); arcs.pop(); arcs.push(merged);
  }
  return arcs.map(arc => {
    const span = Math.min(1, arc.endProgress - arc.startProgress);
    const startProgress = span >= 1 - EPS ? 0 : wrapProgress(arc.startProgress);
    return { ...arc, startProgress, endProgress: startProgress + span };
  });
}

export function progressInLens(progress: number, lens: Pick<TrackLens, 'startProgress' | 'endProgress'>): boolean {
  let p = wrapProgress(progress);
  if (p < lens.startProgress - EPS) p += 1;
  return p >= lens.startProgress - EPS && p <= lens.endProgress + EPS;
}
export function closestPointOnSegment(point: Point2, a: Point2, b: Point2): { point: Point2; t: number; distanceSquared: number } {
  const dx = b.x - a.x, dy = b.y - a.y, squareLength = dx * dx + dy * dy;
  const t = squareLength > EPS ? clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / squareLength, 0, 1) : 0;
  const projected = { x: a.x + dx * t, y: a.y + dy * t };
  return { point: projected, t, distanceSquared: (projected.x - point.x) ** 2 + (projected.y - point.y) ** 2 };
}
export function closestPointOnTrack(points: readonly ProgressPoint[], target: Point2): (ProgressPoint & { distance: number }) | null {
  if (!points.length) return null;
  let best: (ProgressPoint & { distance: number }) | null = null;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const result = closestPointOnSegment(target, a, b);
    if (!best || result.distanceSquared < best.distance * best.distance) {
      const endProgress = b.progress + (i === points.length - 1 ? 1 : 0);
      best = { ...result.point, progress: wrapProgress(a.progress + result.t * (endProgress - a.progress)), distance: Math.sqrt(result.distanceSquared) };
    }
  }
  return best;
}

/** Prefer the car's connected arc. If it is offscreen, choose the spatially closest visible segment. */
export function selectTrackLens(arcs: readonly VisibleTrackArc[], view: CameraView, car: ProgressPoint): TrackLens {
  const screenCar = worldToScreen(car, view), carVisible = pointInRect(screenCar, viewportRect(view));
  if (!arcs.length) return { startProgress: 0, endProgress: 1, empty: true, fullLap: false, carVisible };
  let selected = carVisible ? arcs.find(arc => progressInLens(car.progress, arc)) : undefined;
  if (!selected) {
    let nearest = Infinity;
    for (const arc of arcs) for (const segment of arc.segments) {
      const distance = closestPointOnSegment(screenCar, segment.start, segment.end).distanceSquared;
      if (distance < nearest) { nearest = distance; selected = arc; }
    }
  }
  const { startProgress, endProgress } = selected!;
  return { startProgress, endProgress, empty: false, fullLap: endProgress - startProgress >= 1 - EPS, carVisible };
}
export function deriveTrackLens(points: readonly ProgressPoint[], view: CameraView, car: ProgressPoint): TrackLens {
  return selectTrackLens(clipTrackToViewport(points, view), view, car);
}

/** Keep the world point under the old finger midpoint under the new midpoint while scaling/rotating. */
export function transformCameraAt(camera: CameraPose, view: CameraView, oldFocus: Point2, newFocus: Point2, zoomFactor = 1, rotationDelta = 0): CameraPose {
  const anchor = screenToWorld(oldFocus, view);
  const zoom = clamp(camera.zoom * zoomFactor, .65, 18);
  const rotationRad = Math.atan2(Math.sin(camera.rotationRad + rotationDelta), Math.cos(camera.rotationRad + rotationDelta));
  const nextView = { ...view, rotationRad, pixelsPerMeter: view.pixelsPerMeter * zoom / camera.zoom };
  const shifted = screenToWorld(newFocus, nextView);
  return { x: camera.x + anchor.x - shifted.x, y: camera.y + anchor.y - shifted.y, zoom, rotationRad };
}
export function applyTwoPointerGesture(camera: CameraPose, view: CameraView, before: readonly [Point2, Point2], after: readonly [Point2, Point2]): CameraPose {
  const midpoint = (pair: readonly [Point2, Point2]) => ({ x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2 });
  const dx0 = before[1].x - before[0].x, dy0 = before[1].y - before[0].y;
  const dx1 = after[1].x - after[0].x, dy1 = after[1].y - after[0].y;
  const d0 = Math.hypot(dx0, dy0), d1 = Math.hypot(dx1, dy1);
  if (d0 < 2 || d1 < 2) return transformCameraAt(camera, view, midpoint(before), midpoint(after));
  return transformCameraAt(camera, view, midpoint(before), midpoint(after), d1 / d0, Math.atan2(dy1, dx1) - Math.atan2(dy0, dx0));
}

export interface FollowPan { delta: Point2; velocity: Point2; locked: boolean; }
export function followSafetyRect(view: Pick<CameraView, 'width' | 'height'>): ScreenRect {
  const side = Math.min(24, view.width * .1), top = Math.min(26, view.height * .1);
  return { left: side, right: view.width - side, top, bottom: view.height - Math.min(92, view.height * .32) };
}
/** Screen-space center follow: feed forward the car's motion, then damp position
 * error in a small central band. A final safety catch protects the HUD inset. */
export function followPanStep(view: Pick<CameraView, 'width' | 'height'>, car: Point2, carVelocity: Point2, previousVelocity: Point2, deltaSeconds: number, locked: boolean, strength = 1): FollowPan {
  const dt = clamp(deltaSeconds, .001, .06), hard = followSafetyRect(view);
  const cx = view.width / 2, cy = Math.min(view.height * .47, (hard.top + hard.bottom) / 2 + 16);
  const halfWidth = Math.min(36, view.width * .06), halfHeight = Math.min(26, view.height * .055);
  const safe = { left: Math.max(hard.left, cx - halfWidth), right: Math.min(hard.right, cx + halfWidth),
    top: Math.max(hard.top, cy - halfHeight), bottom: Math.min(hard.bottom, cy + halfHeight) };
  const ahead = { x: car.x + carVelocity.x * .025, y: car.y + carVelocity.y * .025 };
  const error = { x: ahead.x - clamp(ahead.x, safe.left, Math.max(safe.left, safe.right)), y: ahead.y - clamp(ahead.y, safe.top, Math.max(safe.top, safe.bottom)) };
  const blend = 1 - Math.exp(-dt / .07);
  const velocity = { x: previousVelocity.x + ((carVelocity.x + error.x * 8) * strength - previousVelocity.x) * blend,
    y: previousVelocity.y + ((carVelocity.y + error.y * 8) * strength - previousVelocity.y) * blend };
  const delta = { x: velocity.x * dt, y: velocity.y * dt };
  const acquired = locked || pointInRect(car, viewportRect(view));
  if (acquired) {
    const after = { x: car.x - delta.x, y: car.y - delta.y };
    delta.x += after.x - clamp(after.x, hard.left, hard.right);
    delta.y += after.y - clamp(after.y, hard.top, hard.bottom);
  }
  return { delta, velocity, locked: acquired };
}
