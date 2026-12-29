import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Vector3 } from 'three';
import { tracks } from '../src/data';
import { buildTrackGeometry, defaultLineSetup, simulateLap, vehicleProfiles } from '../src/model';
import { buildDistanceBoards } from '../src/lib/distanceBoards';
import { localTrackWindow, minimapTargetScale, MINIMAP_MIN_SCALE, MINIMAP_MAX_SCALE, smoothMinimapScale } from '../src/lib/localTrackWindow';
import { createTrackScene } from '../src/three/trackScene';

const wrap = (value: number, length = 1) => ((value % length) + length) % length;
const track = tracks.find(track => track.id === 'indy-scca-runoffs')!;

test('conventional distance boards measure upstream from turn-in in both directions without crowding linked corners', () => {
  for (const direction of ['forward', 'reverse'] as const) {
    const geometry = buildTrackGeometry(track, direction), boards = buildDistanceBoards(track, geometry);
    assert.ok(boards.length >= 6);
    for (const board of boards) {
      const corner = geometry.corners.find(corner => corner.physicalId === board.cornerId)!;
      const index = geometry.corners.indexOf(corner), previous = geometry.corners[(index + geometry.corners.length - 1) % geometry.corners.length];
      assert.ok(Math.abs(wrap(corner.startM - board.progress * track.lengthM, track.lengthM) - board.distanceM) < 1e-7);
      assert.ok(board.distanceM + 15 <= wrap(corner.startM - previous.endM, track.lengthM) + 1e-7);
      assert.equal(board.side, corner.handedness === 'left' ? 'right' : 'left');
      assert.equal(board.provenance, 'modeled');
      assert.ok(Math.abs(board.offsetM) > (board.side === 'left' ? board.road.widthLeftM : board.road.widthRightM));
    }
  }
});

test('authored board stations override generation, retain source quality and follow canonical coordinates', () => {
  const authored = { ...track, distanceBoards: [{ id: 'surveyed-50', cornerId: 'T1', direction: 'reverse' as const,
    distanceM: 50, canonicalU: .18, side: 'right' as const, quality: 'surveyed' as const, sourceIds: ['survey-2026'] }] };
  const reverse = buildDistanceBoards(authored, buildTrackGeometry(authored, 'reverse'));
  assert.equal(reverse.length, 1);
  assert.ok(Math.abs(reverse[0].progress - .82) < 1e-9);
  assert.equal(reverse[0].side, 'right'); assert.equal(reverse[0].provenance, 'sourced');
  assert.deepEqual(reverse[0].sourceIds, ['survey-2026']);
  assert.equal(buildDistanceBoards(authored, buildTrackGeometry(authored, 'forward')).length, 0);
  assert.equal(buildDistanceBoards({ ...track, distanceBoards: [] }, buildTrackGeometry(track, 'forward')).length, 0);
});

test('distance-board numerals are real geometry facing approaching traffic and standing outside the road', () => {
  const lap = simulateLap(track, vehicleProfiles[0], defaultLineSetup('forward'));
  const scene = createTrackScene(track, lap), geometry = buildTrackGeometry(track, 'forward');
  for (const marker of buildDistanceBoards(track, geometry)) {
    const board = scene.group.getObjectByName(`distance-board-${marker.id}`)!;
    const digits = scene.group.getObjectByName(`distance-board-numerals-${marker.id}`) as Mesh;
    assert.ok(digits instanceof Mesh && digits.geometry.getAttribute('position').count > 30);
    const normal = new Vector3(0, 0, 1).applyQuaternion(board.quaternion);
    assert.ok(normal.dot(new Vector3(marker.road.tangentX, 0, -marker.road.tangentY)) < -.99999);
    assert.ok(Math.abs(board.position.y - marker.elevationM - 1.1) < 1e-9);
    assert.equal(board.userData.provenance, 'modeled');
  }
  scene.dispose();
});

test('local minimap stays local, includes the car and rolls through the lap seam with upcoming turns', () => {
  const lap = simulateLap(track, vehicleProfiles[0], defaultLineSetup('forward'));
  for (const progress of [0, .14, .29, .52, .89, .999]) {
    const window = localTrackWindow(lap, progress, track.lengthM), span = window.endProgress - window.startProgress;
    assert.ok(span > .05 && span < .5);
    const car = window.startProgress + wrap(progress - window.startProgress);
    assert.ok(car > window.startProgress && car < window.endProgress);
    assert.ok(window.upcoming.length >= 0 && window.upcoming.length <= 3);
    for (const corner of window.upcoming) assert.ok(wrap(corner.apexM / track.lengthM - progress) < span);
  }
});

test('minimap scale stays bounded and passes corner exits without a fit-window discontinuity', () => {
  const lap = simulateLap(track, vehicleProfiles[0], defaultLineSetup('forward'));
  for (const speed of [0, 20, 40, 90, 1000]) assert.ok(minimapTargetScale(speed) >= MINIMAP_MIN_SCALE && minimapTargetScale(speed) <= MINIMAP_MAX_SCALE);
  let scale = MINIMAP_MAX_SCALE;
  for (let frame = 0; frame < 240; frame++) {
    const next = smoothMinimapScale(scale, MINIMAP_MIN_SCALE, 1 / 60);
    assert.ok(next >= MINIMAP_MIN_SCALE && next <= scale);
    assert.ok(Math.abs(Math.log(next / scale)) < .026, 'No single-frame zoom snap.');
    scale = next;
  }
  assert.ok(Math.abs(scale - MINIMAP_MIN_SCALE) < .0002);
  for (const corner of lap.corners) {
    const apex = corner.apexM / track.lengthM;
    const before = localTrackWindow(lap, wrap(apex - 1e-5), track.lengthM, .24);
    const after = localTrackWindow(lap, wrap(apex + 1e-5), track.lengthM, .24);
    assert.ok(Math.abs((before.endProgress - before.startProgress) - (after.endProgress - after.startProgress)) < 1e-10);
    assert.ok(Math.abs(wrap(after.startProgress - before.startProgress) - 2e-5) < 1e-10);
  }
});
