import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyElevationProfile, buildTrackGeometry, createElevationProfileTemplate, defaultLineSetup,
  elevationAt, sampleLapAtProgress, sampleLapAtTime, simulateLap, validateElevationProfile, vehicleProfiles,
  type ElevationProfile, type TrackDefinition,
} from '../src/model';
import { PeriodicSpline } from '../src/model/periodicCurve';

const count = 160;
const points = Array.from({ length: count }, (_, i) => {
  const a = i / count * Math.PI * 2;
  return { u: i / count, x: 240 * Math.cos(a), y: 140 * Math.sin(a) + 24 * Math.sin(3 * a), elevationM: 0, widthLeftM: 7, widthRightM: 7, bankDeg: 0 };
});
const lengthM = points.reduce((sum, p, i) => sum + Math.hypot(p.x - points[(i + 1) % count].x, p.y - points[(i + 1) % count].y), 0);
const track: TrackDefinition = { schemaVersion: 1, id: 'synthetic-elevation-test', name: 'Synthetic elevation regression', shortName: 'Test', country: 'Test', description: 'Generated test only.',
  canonicalDirection: 'counterclockwise', lengthM, centerline: points, corners: [], sources: [],
  quality: { geometry: 'estimated', width: 'estimated', elevation: 'flat-assumption', banking: 'flat-assumption' }, modelNotes: ['Elevation and banking are set to zero.'] };
const profile: ElevationProfile = { format: 'smartrace-elevation', schemaVersion: 1, trackId: track.id, canonicalLengthM: lengthM,
  samples: Array.from({ length: 80 }, (_, i) => ({ u: i / 80, elevationM: 220 + 14 * Math.sin(i / 80 * Math.PI * 2) + 3 * Math.sin(i / 80 * Math.PI * 6) })),
  metadata: { datum: { type: 'local', name: 'Synthetic test datum' }, quality: 'estimated', registration: { method: 'manual-stations', verified: true, notes: 'Synthetic analytic test profile; never a surveyed track.' }, resolutionM: lengthM / 80 },
  sources: [{ id: 'synthetic', title: 'Synthetic regression fixture', url: 'https://example.org/synthetic-test', accessed: '2026-11-16', supports: ['elevation'] }] };

const angleDifference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

test('periodic spline has matching first and second derivatives across every knot and the lap seam', () => {
  const stations = [0, .07, .23, .54, .72, .94], values = [0, 4, 1, -6, 2, 1];
  const curve = new PeriodicSpline(stations, values);
  for (let i = 0; i < stations.length; i++) {
    const before = curve.segment((i + stations.length - 1) % stations.length, 1), after = curve.segment(i, 0);
    assert.ok(Math.abs(before.value - after.value) < 1e-10);
    assert.ok(Math.abs(before.first - after.first) < 1e-8);
    assert.ok(Math.abs(before.second - after.second) < 1e-8);
  }
});

test('fine trajectory preserves continuous map heading, curved distance and exact time/progress round trips through S bends', () => {
  const lap = simulateLap(track, vehicleProfiles[0], defaultLineSetup());
  assert.equal(lap.samples.length, Math.ceil(track.lengthM));
  for (const index of [0, 1, 129, Math.floor(lap.samples.length * .29), lap.samples.length - 1]) {
    const u = index / lap.samples.length, eps = 1e-8;
    const before = sampleLapAtProgress(lap, u - eps), at = sampleLapAtProgress(lap, u), after = sampleLapAtProgress(lap, u + eps);
    assert.ok(Math.abs(angleDifference(after.headingRad, before.headingRad)) < 1e-5, 'Heading must not snap at a sample boundary.');
    const leftRate = angleDifference(at.headingRad, before.headingRad) / eps, rightRate = angleDifference(after.headingRad, at.headingRad) / eps;
    assert.ok(Math.abs(leftRate - rightRate) < .01, 'C2 path keeps the heading derivative continuous.');
  }
  for (const u of [.00317, .21739, .50327, .99731]) {
    const a = sampleLapAtProgress(lap, u), b = sampleLapAtTime(lap, a.timeS);
    assert.ok(Math.abs(a.progress - b.progress) < 1e-9);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.elevationM - b.elevationM) < 1e-6);
  }
  assert.ok(lap.samples.every((p, i) => {
    const q = lap.samples[(i + 1) % lap.samples.length];
    return p.segmentLengthM + 1e-9 >= Math.hypot(q.x - p.x, q.y - p.y, q.elevationM - p.elevationM);
  }));
});

test('registered elevation affects 3D geometry, grade forces, length and lap timing in both directions', () => {
  const elevated = applyElevationProfile(track, profile);
  assert.equal(track.quality.elevation, 'flat-assumption', 'Import must not mutate the bundled reference.');
  assert.equal(elevated.quality.elevation, 'estimated');
  assert.ok(elevated.sources.some(s => s.id === 'synthetic'));
  assert.ok(!elevated.modelNotes.some(n => n.includes('Elevation and banking are set to zero')));
  for (const direction of ['forward', 'reverse'] as const) {
    const setup = defaultLineSetup(direction), flat = simulateLap(track, vehicleProfiles[0], setup), hill = simulateLap(elevated, vehicleProfiles[0], setup);
    assert.ok(hill.diagnostics.converged);
    assert.ok(hill.pathLengthM > flat.pathLengthM + 1);
    assert.ok(Math.abs(hill.lapTimeS - flat.lapTimeS) > .01);
    assert.ok(hill.samples.some(s => s.gradeRad > .02) && hill.samples.some(s => s.gradeRad < -.02));
    const potential = hill.samples.reduce((sum, p) => sum + Math.sin(p.gradeRad) * p.segmentLengthM, 0);
    assert.ok(Math.abs(potential) < 1e-8, 'Grade forces conserve elevation change across a closed lap.');
    const ignored = simulateLap(elevated, vehicleProfiles[0], setup, { includeElevation: false });
    assert.ok(Math.abs(ignored.lapTimeS - flat.lapTimeS) < 1e-8);
  }
  const a = buildTrackGeometry(elevated, 'forward'), b = buildTrackGeometry(elevated, 'reverse');
  for (let i = 0; i < a.samples.length; i += 83) assert.ok(Math.abs(a.samples[i].elevationM - b.samples[(b.samples.length - i) % b.samples.length].elevationM) < 1e-8);
});

test('elevation interpolation is periodic and does not invent heights outside neighboring observations', () => {
  for (let i = 0; i < profile.samples.length; i++) {
    const a = profile.samples[i], b = profile.samples[(i + 1) % profile.samples.length];
    for (const fraction of [.1, .3, .7, .9]) {
      const value = elevationAt(profile, a.u + fraction / profile.samples.length);
      assert.ok(value >= Math.min(a.elevationM, b.elevationM) - 1e-9 && value <= Math.max(a.elevationM, b.elevationM) + 1e-9);
    }
  }
  assert.equal(elevationAt(profile, 0), elevationAt(profile, 1));
  assert.ok(Math.abs(elevationAt(profile, 1e-7) - elevationAt(profile, 1 - 1e-7)) < .001);
});

test('elevation imports reject mismatched layouts, unverified templates, missing sources and broken finish seams', () => {
  assert.deepEqual(validateElevationProfile(profile, track), profile);
  assert.deepEqual(validateElevationProfile({...profile,format:['smart','play-elevation'].join('')},track),profile);
  assert.throws(() => validateElevationProfile({ ...profile, trackId: 'different-layout' }, track), /does not match/);
  assert.throws(() => validateElevationProfile({ ...profile, canonicalLengthM: lengthM + 10 }, track), /does not match/);
  assert.throws(() => validateElevationProfile(createElevationProfileTemplate(track), track), /verified:true/);
  assert.throws(() => validateElevationProfile({ ...profile, sources: [] }, track), /source/);
  const badSeam = structuredClone(profile); badSeam.samples[badSeam.samples.length - 1].elevationM += 100;
  assert.throws(() => validateElevationProfile(badSeam, track), /35% grade/);
  const duplicate = structuredClone(profile); duplicate.samples[4].u = duplicate.samples[3].u;
  assert.throws(() => validateElevationProfile(duplicate, track), /strictly increase/);
  const hugeHeight = structuredClone(profile); hugeHeight.samples.forEach(p => { p.elevationM = 1e40; });
  assert.throws(() => validateElevationProfile(hugeHeight, track), /12000/);
});
