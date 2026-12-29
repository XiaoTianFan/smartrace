import test from 'node:test';
import assert from 'node:assert/strict';
import { tracks } from '../src/data';
import { buildTrackGeometry, defaultLineSetup, sampleLapAtProgress, simulateLap, vehicleProfiles, type LapResult, type LapSample, type TrackDefinition, type TravelDirection } from '../src/model';
import { PeriodicPath } from '../src/model/periodicCurve';
import { computeRacingApexes } from '../src/lib/racingApex';

const wrap = (value: number) => ((value % 1) + 1) % 1;
const track = tracks.find(track => track.id === 'indy-scca-runoffs')!;
const vehicle = vehicleProfiles.find(vehicle => vehicle.id === 'aeroFormula')!;
const laps = new Map<TravelDirection, LapResult>();
function defaultLap(direction: TravelDirection) {
  let lap = laps.get(direction);
  if (!lap) { lap = simulateLap(track, vehicle, defaultLineSetup(direction)); laps.set(direction, lap); }
  return lap;
}

test('calculated apexes sit on the shared trajectory at the closest inside-edge approach in both directions', () => {
  for (const direction of ['forward', 'reverse'] as const) {
    const lap = defaultLap(direction), apexes = computeRacingApexes(track, lap), road = buildTrackGeometry(track, direction);
    assert.equal(apexes.length, track.corners.length);
    assert.equal(computeRacingApexes(track, lap), apexes, 'Immutable lap results reuse their calculated marker set.');
    let differsFromReference = false;
    for (const apex of apexes) {
      const corner = lap.corners.find(corner => corner.physicalId === apex.cornerId)!;
      const start = corner.startM / track.lengthM, span = wrap((corner.endM - corner.startM) / track.lengthM);
      assert.ok(wrap(apex.progress - start) < span, `${direction} ${corner.id} stays in its occupied interval.`);
      const at = sampleLapAtProgress(lap, apex.progress);
      assert.ok(Math.hypot(apex.x - at.x, apex.y - at.y, apex.elevationM - at.elevationM) < 1e-10);
      assert.ok(Math.abs(at.timeS - apex.timeS) < 1e-10);
      const gaps = lap.samples.filter(sample => wrap(sample.progress - start) < span).map(sample => {
        const section = road.samples[sample.index];
        return corner.handedness === 'left' ? section.widthLeftM - sample.lineOffsetM : section.widthRightM + sample.lineOffsetM;
      });
      assert.ok(apex.insideClearanceM <= Math.min(...gaps) + .002, `${corner.id}: ${apex.insideClearanceM} vs sampled minimum ${Math.min(...gaps)}`);
      if (Math.abs(apex.progress - apex.referenceProgress) * track.lengthM > 1) differsFromReference = true;
    }
    assert.ok(differsFromReference, 'The marker is not pinned to the authored corner apex station.');
  }
});

test('local and global line changes move the derived contact while pedal-only changes preserve it', () => {
  for (const direction of ['forward', 'reverse'] as const) {
    const lap = defaultLap(direction), before = computeRacingApexes(track, lap).find(apex => apex.cornerId === 'T6')!;
    const edited = defaultLineSetup(direction); edited.corners.T6 = { apexShift: .2, entryWidth: -.2 };
    const afterLap = simulateLap(track, vehicle, edited), after = computeRacingApexes(track, afterLap).find(apex => apex.cornerId === 'T6')!;
    assert.equal(after.referenceProgress, before.referenceProgress);
    assert.ok(Math.hypot(after.x - before.x, after.y - before.y) > .25, `${direction} local apex moves with the new path.`);
    const pedal = structuredClone(edited); pedal.global.brakeUtilization = .7;
    const pedalApex = computeRacingApexes(track, simulateLap(track, vehicle, pedal)).find(apex => apex.cornerId === 'T6')!;
    assert.ok(Math.abs(pedalApex.progress - after.progress) < 1e-12, 'Force-only edits retain geometric apex location.');
  }
  const changed = defaultLineSetup('forward'); changed.global.apexShift = -.2;
  const old = computeRacingApexes(track, defaultLap('forward')), current = computeRacingApexes(track, simulateLap(track, vehicle, changed));
  assert.ok(current.some(apex => Math.hypot(apex.x - old.find(before => before.cornerId === apex.cornerId)!.x, apex.y - old.find(before => before.cornerId === apex.cornerId)!.y) > 1));
});

/** Constant lateral offset and speed, with a deliberately changing road width. */
function analyticalFixture(direction: TravelDirection): { track: TrackDefinition; lap: LapResult } {
  const radius = 100, lengthM = radius * 2 * Math.PI;
  const fixture: TrackDefinition = {
    schemaVersion: 1, id: 'apex-width-fixture', name: 'Variable width circle', shortName: 'Circle', country: 'Test', description: 'Analytical test geometry',
    canonicalDirection: 'counterclockwise', lengthM,
    centerline: Array.from({length: 200}, (_, index) => {
      const u = index / 200, angle = 2 * Math.PI * u;
      return {u, x: radius * Math.cos(angle), y: radius * Math.sin(angle), elevationM: 0,
        widthLeftM: 8 + 2 * (1 - Math.cos(2 * Math.PI * (u - .98))), widthRightM: 8, bankDeg: 0};
    }),
    corners: [{id: 'A', label: 'A', startU: .9, apexU: .95, endU: .1, handedness: 'left'}], sources: [],
    quality: {geometry: 'estimated', width: 'estimated', elevation: 'flat-assumption', banking: 'flat-assumption'}, modelNotes: [],
  };
  const geometry = buildTrackGeometry(fixture, direction), offset = direction === 'forward' ? 2 : -2;
  const points = geometry.samples.map(point => ({...point, x: point.x + point.normalX * offset, y: point.y + point.normalY * offset}));
  const curve = new PeriodicPath(points); let sM = 0;
  const samples: LapSample[] = points.map((point, index) => {
    const segmentLengthM = curve.length(index);
    const sample: LapSample = {
      ...point, sM, lineOffsetM: offset, curvature1pm: direction === 'forward' ? .01 : -.01, roadWheelDeg: 0, steeringWheelDeg: 0,
      gradeRad: 0, speedMps: 20, speedKph: 72, timeS: sM / 20, segmentLengthM, segmentTimeS: segmentLengthM / 20,
      longitudinalAccelMps2: 0, lateralAccelMps2: 4, availableGripMps2: 10, gripUsage: .4, throttlePct: 0, brakePct: 0, physicalCornerId: null,
    };
    sM += segmentLengthM; return sample;
  });
  const lap: LapResult = {modelVersion: 'test', trackId: fixture.id, vehicleId: 'test', direction, setup: defaultLineSetup(direction), samples, corners: geometry.corners,
    sections: [], lapTimeS: sM / 20, pathLengthM: sM, meanSpeedKph: 72, maxSpeedKph: 72,
    diagnostics: {converged: true, iterations: 1, maximumConstraintViolationMps2: 0, maximumGripUsage: .4, minimumBoundaryClearanceM: 4}, assumptions: []};
  return {track: fixture, lap};
}

test('varying road width and a finish-spanning corner select the physical inside edge, independently of speed and reference apex', () => {
  const forward = analyticalFixture('forward'), reverse = analyticalFixture('reverse');
  const a = computeRacingApexes(forward.track, forward.lap)[0], b = computeRacingApexes(reverse.track, reverse.lap)[0];
  assert.ok(Math.abs(a.progress - .98) < .001);
  assert.ok(Math.abs(b.progress - .02) < .001);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < .05, 'Reversal finds the same physical closest edge on this symmetric line.');
  assert.ok(a.progress > .9 && b.progress < .1);
  assert.ok(Math.abs(a.insideClearanceM - 6) < .002);
  assert.ok(Math.abs(b.insideClearanceM - 6) < .002);
});
