import test from 'node:test';
import assert from 'node:assert/strict';
import {
  centeredTelemetryWindow, MIN_TELEMETRY_SPAN, normalizeTelemetryWindow,
  panTelemetryWindow, pinchTelemetryWindow, progressInTelemetryWindow,
  revealTelemetryCursor, telemetrySpan, zoomTelemetryWindow,
} from '../src/lib/telemetryWindow';

const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('centered playback keeps its zoom through every lap position and the finish seam', () => {
  const span = .125;
  for (const progress of [0, .001, .04, .5, .94, .999, 1, 1.001, 2.37]) {
    const window = centeredTelemetryWindow(progress, span);
    const cursor = progressInTelemetryWindow(progress, window);
    assert.notEqual(cursor, null);
    close(telemetrySpan(window), span);
    close((cursor! - window.start) / span, .5);
  }
  const crossing = centeredTelemetryWindow(.99, span);
  assert.ok(crossing.end > 1);
  assert.notEqual(progressInTelemetryWindow(.01, crossing), null);
  assert.equal(progressInTelemetryWindow(.5, crossing), null);
});

test('pointer-anchored zoom preserves the physical distance and clamps to useful bounds', () => {
  const original = normalizeTelemetryWindow(.92, .24);
  const anchorFraction = .7, anchor = original.start + telemetrySpan(original) * anchorFraction;
  const zoomed = zoomTelemetryWindow(original, .5, anchorFraction);
  close(telemetrySpan(zoomed), .12);
  close(progressInTelemetryWindow(anchor, zoomed)!, zoomed.start + telemetrySpan(zoomed) * anchorFraction);
  const restored = zoomTelemetryWindow(zoomed, 2, anchorFraction);
  close(restored.start, original.start); close(restored.end, original.end);
  close(telemetrySpan(zoomTelemetryWindow(original, .00001)), MIN_TELEMETRY_SPAN);
  assert.deepEqual(zoomTelemetryWindow(original, 10), { start: 0, end: 1 });
  const minimum = centeredTelemetryWindow(.3, .00001);
  close((progressInTelemetryWindow(.3, minimum)! - minimum.start) / telemetrySpan(minimum), .5);
});

test('panning and two-pointer gestures preserve span or pinch anchor across the seam', () => {
  const original = normalizeTelemetryWindow(.95, .2);
  const panned = panTelemetryWindow(original, .5);
  close(panned.start, .05); close(telemetrySpan(panned), .2);
  const undone = panTelemetryWindow(panned, -.5);
  close(undone.start, original.start);
  const pinched = pinchTelemetryWindow(original, 2, .3, .6);
  close(telemetrySpan(pinched), .1);
  const anchor = original.start + .2 * .3;
  close(progressInTelemetryWindow(anchor, pinched)!, pinched.start + .1 * .6);
  assert.deepEqual(panTelemetryWindow({ start: 0, end: 1 }, .5), { start: 0, end: 1 });
});

test('paused external nudges stay stable in the middle and reveal a distant or edge cursor', () => {
  const original = centeredTelemetryWindow(.99, .2);
  assert.equal(revealTelemetryCursor(original, .01), original);
  for (const progress of [.905, .085, .5]) {
    const revealed = revealTelemetryCursor(original, progress);
    close(telemetrySpan(revealed), .2);
    close((progressInTelemetryWindow(progress, revealed)! - revealed.start) / .2, .5);
  }
  assert.deepEqual(revealTelemetryCursor({ start: 0, end: 1 }, .99), { start: 0, end: 1 });
});
