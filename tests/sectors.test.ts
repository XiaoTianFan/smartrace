import test from 'node:test';
import assert from 'node:assert/strict';
import { tracks } from '../src/data';
import { buildTrackGeometry, defaultLineSetup, sampleLapAtProgress, simulateLap, vehicleProfiles, type TrackDefinition } from '../src/model';
import { buildTimingSectors, completedTimingSectors, sectorElapsedS, timingSectorAtProgress, timingSectorMarkers, validTimingSectors } from '../src/lib/sectors';

const original = tracks.find(item => item.id === 'indy-scca-runoffs')!;
const track: TrackDefinition = { ...original, timingSectors: [
  { id: 'S1', label: 'S1', startU: 0, endU: .31, quality: 'estimated' },
  { id: 'S2', label: 'S2', startU: .31, endU: .76, quality: 'estimated' },
  { id: 'S3', label: 'S3', startU: .76, endU: 0, quality: 'estimated' },
] };

test('timing sectors partition the complete lap and retain physical divisions in reverse', () => {
  for (const direction of ['forward', 'reverse'] as const) {
    const lap = simulateLap(track, vehicleProfiles[0], defaultLineSetup(direction));
    const sectors = buildTimingSectors(track, lap);
    assert.equal(sectors.length, 3);
    assert.ok(Math.abs(sectors.reduce((sum, sector) => sum + sector.timeS, 0) - lap.lapTimeS) < 1e-7);
    assert.deepEqual(sectors.map(sector => sector.id), direction === 'forward' ? ['S1', 'S2', 'S3'] : ['S3', 'S2', 'S1']);
    for (const sector of sectors) {
      assert.equal(timingSectorAtProgress(sectors, sector.startProgress)?.id, sector.id);
      const frame = sampleLapAtProgress(lap, sector.startProgress);
      assert.ok(sectorElapsedS(sector, frame, lap.lapTimeS) < 1e-7);
      const middle = sampleLapAtProgress(lap, (sector.startProgress + sector.span * .5) % 1);
      assert.ok(sectorElapsedS(sector, middle, lap.lapTimeS) > 0 && sectorElapsedS(sector, middle, lap.lapTimeS) < sector.timeS);
    }
    const markers = timingSectorMarkers(sectors, buildTrackGeometry(track, direction));
    assert.equal(markers.length, 3);
    assert.ok(markers.every(marker => Math.hypot(marker.left.x - marker.right.x, marker.left.y - marker.right.y) > 10));
  }
});

test('sector completion handles exact crossings, multiple boundaries and the finish seam once', () => {
  const lap = simulateLap(track, vehicleProfiles[0], defaultLineSetup('forward'));
  const sectors = buildTimingSectors(track, lap);
  assert.deepEqual(completedTimingSectors(sectors, .30, .31).map(s => s.id), ['S1']);
  assert.deepEqual(completedTimingSectors(sectors, .31, .32), []);
  assert.deepEqual(completedTimingSectors(sectors, .30, .77).map(s => s.id), ['S1', 'S2']);
  assert.deepEqual(completedTimingSectors(sectors, .999, .001).map(s => s.id), ['S3']);
  assert.deepEqual(completedTimingSectors(sectors, .31, .31), []);
});

test('missing, overlapping or incomplete timing definitions cannot create misleading sector times', () => {
  assert.equal(validTimingSectors(undefined), false);
  assert.equal(validTimingSectors([]), false);
  assert.equal(validTimingSectors(track.timingSectors), true);
  assert.equal(validTimingSectors(track.timingSectors!.slice(0, 2)), false);
  assert.equal(validTimingSectors([{ ...track.timingSectors![0], endU: .4 }, ...track.timingSectors!.slice(1)]), false);
  assert.equal(validTimingSectors([{ id: 'lap', label: 'Lap', startU: .2, endU: .2, quality: 'estimated' }]), true);
});
