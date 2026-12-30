import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrackGeometry, compareLaps, defaultLineSetup, sampleLapAtProgress, sampleLapAtTime,
  simulateLap, vehicleProfiles, estimateSteering, resolveSteeringParameters, DEFAULT_VEHICLE_ID,
} from '../src/model/index';
import type { TrackDefinition, VehicleProfile } from '../src/model/schema';

function fixture(): TrackDefinition {
  const count = 240;
  const raw = Array.from({ length: count }, (_, i) => {
    const angle = 2 * Math.PI * i / count;
    return { x: 310 * Math.cos(angle) + 36 * Math.cos(2 * angle), y: 135 * Math.sin(angle) };
  });
  const distances = raw.map((p, i) => Math.hypot(raw[(i + 1) % count].x - p.x, raw[(i + 1) % count].y - p.y));
  const lengthM = distances.reduce((a, b) => a + b, 0);
  let s = 0;
  return {
    schemaVersion: 1, id: 'test-ellipse', name: 'Asymmetric test circuit', shortName: 'Test', country: 'Test',
    description: 'A smooth asymmetric closed oval for constraints and reversal.', canonicalDirection: 'counterclockwise', lengthM,
    centerline: raw.map((p, i) => {
      const sample = { u: s / lengthM, ...p, elevationM: 0, widthLeftM: 7.5, widthRightM: 6.5, bankDeg: 3 };
      s += distances[i];
      return sample;
    }),
    corners: [
      { id: 'A', label: 'Narrow end', startU: .9, apexU: 0, endU: .1, handedness: 'left', kind: 'slow' },
      { id: 'B', label: 'Wide end', startU: .39, apexU: .5, endU: .61, handedness: 'left', kind: 'medium' },
    ],
    sources: [], quality: { geometry: 'estimated', width: 'estimated', elevation: 'flat-assumption', banking: 'estimated' }, modelNotes: ['Synthetic test geometry.'],
  };
}

const track = fixture();
const car = vehicleProfiles[0];
const opts = { spacingM: 5 };

test('reversal preserves physical geometry and swaps widths, bank, handedness and corner order', () => {
  const a = buildTrackGeometry(track, 'forward', opts), b = buildTrackGeometry(track, 'reverse', opts);
  assert.equal(a.samples.length, b.samples.length);
  const n = a.samples.length;
  for (let i = 0; i < n; i += 11) {
    const p = a.samples[i], q = b.samples[(n - i) % n];
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1e-8);
    assert.ok(Math.abs(p.normalX + q.normalX) < 1e-8);
    assert.equal(p.widthLeftM, q.widthRightM);
    assert.equal(p.widthRightM, q.widthLeftM);
    assert.ok(Math.abs(p.bankRad + q.bankRad) < 1e-12);
  }
  for (const corner of a.corners) {
    const reversed = b.corners.find(c => c.id === corner.id)!;
    assert.ok(reversed);
    assert.notEqual(corner.handedness, reversed.handedness);
    const oldSpan = (corner.endM - corner.startM + track.lengthM) % track.lengthM;
    const newSpan = (reversed.endM - reversed.startM + track.lengthM) % track.lengthM;
    assert.ok(Math.abs(oldSpan - newSpan) < 1e-8);
  }
});

test('closed-lap speeds, pedals and combined tire force are feasible including the finish seam', () => {
  const lap = simulateLap(track, car, defaultLineSetup(), opts);
  assert.ok(lap.lapTimeS > 0 && Number.isFinite(lap.lapTimeS));
  assert.ok(lap.diagnostics.converged, JSON.stringify(lap.diagnostics));
  assert.ok(lap.diagnostics.maximumConstraintViolationMps2 < .01, JSON.stringify(lap.diagnostics));
  assert.ok(lap.diagnostics.maximumGripUsage < 1.002, JSON.stringify(lap.diagnostics));
  assert.ok(lap.diagnostics.minimumBoundaryClearanceM >= .25);
  for (const sample of lap.samples) {
    assert.ok(sample.segmentTimeS > 0);
    assert.ok(sample.speedKph > 0 && sample.speedKph <= car.maxSpeedKph + 1e-6);
    assert.ok(sample.throttlePct >= 0 && sample.throttlePct <= 100);
    assert.ok(sample.brakePct >= 0 && sample.brakePct <= 100);
    assert.ok(sample.throttlePct === 0 || sample.brakePct === 0);
    const next = lap.samples[(sample.index + 1) % lap.samples.length];
    assert.ok(Math.abs(sample.segmentTimeS - 2 * sample.segmentLengthM / (sample.speedMps + next.speedMps)) < 1e-8);
  }
  assert.ok(Math.abs(lap.samples.reduce((sum, s) => sum + s.segmentTimeS, 0) - lap.lapTimeS) < 1e-8);
  assert.ok(Math.abs(lap.sections.reduce((sum, s) => sum + s.timeS, 0) - lap.lapTimeS) < 1e-7);
});

test('time playback and distance playback agree with the integrated trajectory', () => {
  const lap = simulateLap(track, car, defaultLineSetup(), opts);
  for (const progress of [.001, .13, .497, .98, .9999]) {
    const atProgress = sampleLapAtProgress(lap, progress);
    const atTime = sampleLapAtTime(lap, atProgress.timeS);
    assert.ok(Math.hypot(atTime.x - atProgress.x, atTime.y - atProgress.y) < 1e-6);
    assert.ok(Math.abs(atTime.speedMps - atProgress.speedMps) < 1e-6);
    assert.ok(Math.abs(atTime.progress - progress) < 1e-8);
  }
  const start = sampleLapAtTime(lap, 0), repeat = sampleLapAtTime(lap, lap.lapTimeS);
  assert.ok(Math.hypot(start.x - repeat.x, start.y - repeat.y) < 1e-8);
  assert.ok(Number.isFinite(sampleLapAtTime(lap, -1).headingRad));
});

test('local apex edits change measured geometry and timing while distant geometry remains stable', () => {
  const base = defaultLineSetup(), candidate = structuredClone(base);
  candidate.corners.A = { apexShift: .18, entryWidth: -.2 };
  const comparison = compareLaps(track, car, base, candidate, opts);
  const near = comparison.base.samples.map((s, i) => ({ p: s.progress, d: Math.hypot(s.x - comparison.candidate.samples[i].x, s.y - comparison.candidate.samples[i].y) }));
  assert.ok(near.some(p => (p.p < .1 || p.p > .9) && p.d > .25));
  const distantChange = Math.max(...near.filter(p => p.p > .42 && p.p < .58).map(p => p.d));
  assert.ok(distantChange < .1, `Distant line displacement ${distantChange} m should remain small.`);
  assert.ok(Math.abs(comparison.deltaTimeS) > .005);
  assert.ok(Math.abs(comparison.base.pathLengthM - comparison.candidate.pathLengthM) > .01);
});

test('lower usable braking or propulsion changes force-limited timing without arbitrary penalties', () => {
  const base = defaultLineSetup(), weakBrake = structuredClone(base), weakThrottle = structuredClone(base);
  weakBrake.global.brakeUtilization = .55;
  weakThrottle.global.throttleUtilization = .55;
  const a = simulateLap(track, car, base, opts), b = simulateLap(track, car, weakBrake, opts), c = simulateLap(track, car, weakThrottle, opts);
  assert.ok(b.lapTimeS > a.lapTimeS + .01);
  assert.ok(c.lapTimeS > a.lapTimeS + .01);
  assert.equal(a.pathLengthM, b.pathLengthM);
  assert.equal(a.pathLengthM, c.pathLengthM);
  assert.ok(b.diagnostics.maximumConstraintViolationMps2 < .01);
  assert.ok(c.diagnostics.maximumConstraintViolationMps2 < .01);
});

test('mirror-symmetric, flat, constant-width circle has equal forward and reverse model time', () => {
  const radius = 110, lengthM = 2 * Math.PI * radius;
  const circle: TrackDefinition = {
    ...track, lengthM, corners: [], centerline: Array.from({ length: 100 }, (_, i) => ({
      u: i / 100, x: radius * Math.cos(i / 100 * 2 * Math.PI), y: radius * Math.sin(i / 100 * 2 * Math.PI),
      elevationM: 0, widthLeftM: 6, widthRightM: 6, bankDeg: 0,
    })),
  };
  const symmetric: VehicleProfile = { ...car, dragCoefficientAreaM2: .5 };
  const a = simulateLap(circle, symmetric, defaultLineSetup('forward'), opts);
  const b = simulateLap(circle, symmetric, defaultLineSetup('reverse'), opts);
  assert.ok(Math.abs(a.lapTimeS - b.lapTimeS) < .001);
  assert.ok(a.diagnostics.converged && b.diagnostics.converged);
  assert.ok(a.samples.every(sample => sample.steeringWheelDeg > 0), 'Counterclockwise circle should steer left.');
  assert.ok(b.samples.every(sample => sample.steeringWheelDeg < 0), 'Reverse circle should steer right.');
  assert.ok(Math.abs(Math.abs(a.samples[20].steeringWheelDeg) - Math.abs(b.samples[b.samples.length - 20].steeringWheelDeg)) < .001);
});

test('steering estimate has a physical sign and ratio, with explicit legacy defaults', () => {
  const parameters = resolveSteeringParameters({wheelbaseM: 3.1, steeringRatio: 12});
  assert.deepEqual(estimateSteering(0, parameters), {roadWheelDeg: 0, steeringWheelDeg: 0});
  const left = estimateSteering(.02, parameters), right = estimateSteering(-.02, parameters);
  assert.ok(Math.abs(Math.tan(left.roadWheelDeg * Math.PI / 180) / parameters.wheelbaseM - .02) < 1e-12);
  assert.equal(left.steeringWheelDeg, left.roadWheelDeg * 12);
  assert.equal(right.steeringWheelDeg, -left.steeringWheelDeg);
  assert.deepEqual(resolveSteeringParameters({}), {method: 'kinematic-bicycle', wheelbaseM: 2.7, steeringRatio: 14, positiveDirection: 'left', usesFallback: true});
  assert.equal(resolveSteeringParameters({wheelbaseM: 3, steeringRatio: 10}).usesFallback, false);
  assert.throws(() => resolveSteeringParameters({wheelbaseM: 0}), /positive/);
  assert.throws(() => resolveSteeringParameters({steeringRatio: Infinity}), /positive/);
  assert.equal(DEFAULT_VEHICLE_ID, 'aeroFormula');
});

test('steering ratio changes playback steering channels without changing the speed solution', () => {
  const lap = simulateLap(track, car, defaultLineSetup(), opts);
  const changed = simulateLap(track, {...car, steeringRatio: 20}, defaultLineSetup(), opts);
  assert.equal(changed.lapTimeS, lap.lapTimeS);
  assert.equal(changed.pathLengthM, lap.pathLengthM);
  assert.equal(lap.steeringModel?.usesFallback, false);
  assert.ok(Math.abs(changed.samples[0].steeringWheelDeg) > Math.abs(lap.samples[0].steeringWheelDeg));
  for (const sample of lap.samples) {
    const expected = estimateSteering(sample.curvature1pm, lap.steeringModel!,sample.speedMps,sample.gradeRad,sample.bankRad);
    assert.equal(sample.steeringWheelDeg, expected.steeringWheelDeg);
    assert.equal(sample.roadWheelDeg, expected.roadWheelDeg);
  }
  for (const progress of [.001, .2015, .724, .9998]) {
    const frame = sampleLapAtProgress(lap, progress);
    const expected = estimateSteering(frame.curvature1pm, lap.steeringModel!,frame.speedMps,frame.gradeRad,frame.bankRad);
    assert.equal(frame.steeringWheelDeg, expected.steeringWheelDeg);
    const timeFrame = sampleLapAtTime(lap, frame.timeS);
    assert.ok(Math.abs(timeFrame.steeringWheelDeg - frame.steeringWheelDeg) < 1e-8);
  }
  const legacy = structuredClone(lap);
  delete legacy.steeringModel;
  const frame = sampleLapAtProgress(legacy, .234);
  assert.equal(frame.steeringWheelDeg, estimateSteering(frame.curvature1pm, resolveSteeringParameters({})).steeringWheelDeg);
});
