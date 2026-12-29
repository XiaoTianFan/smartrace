import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Vector3 } from 'three';
import { buildTrackGeometry, defaultLineSetup, sampleLapAtProgress, simulateLap, vehicleProfiles, type TrackDefinition } from '../src/model';
import { poseAtFrame, racingPhase, surfacePoint } from '../src/three/driveMath';
import { createTrackScene } from '../src/three/trackScene';

function fixture(): TrackDefinition {
  const count = 120, radius = 160;
  return {
    schemaVersion: 1, id: '3d-test-circle', name: '3D test circle', shortName: 'Circle', country: 'Test',
    description: 'Banked test loop.', canonicalDirection: 'counterclockwise', lengthM: 2 * Math.PI * radius,
    centerline: Array.from({ length: count }, (_, i) => {
      const theta = i / count * Math.PI * 2;
      return { u: i / count, x: radius * Math.cos(theta), y: radius * Math.sin(theta), elevationM: 3 * Math.sin(theta * 2), widthLeftM: 6, widthRightM: 7, bankDeg: 4 };
    }), corners: [], sources: [],
    quality: { geometry: 'estimated', width: 'estimated', elevation: 'estimated', banking: 'estimated' }, modelNotes: [],
  };
}
const track = fixture();
const forward = simulateLap(track, vehicleProfiles[0], defaultLineSetup('forward'));
const reverse = simulateLap(track, vehicleProfiles[0], defaultLineSetup('reverse'));

test('3D pose shares exact telemetry position and maps local forward/up with a proper rotation', () => {
  for (const lap of [forward, reverse]) for (const progress of [0, .157, .499, .713, .99999]) {
    const frame = sampleLapAtProgress(lap, progress), pose = poseAtFrame(lap, frame);
    assert.deepEqual(pose.position.toArray(), [frame.x, frame.elevationM, -frame.y]);
    assert.ok(new Vector3(0, 0, -1).applyQuaternion(pose.quaternion).distanceTo(pose.forward) < 1e-10);
    assert.ok(new Vector3(0, 1, 0).applyQuaternion(pose.quaternion).distanceTo(pose.up) < 1e-10);
    assert.ok(new Vector3(1, 0, 0).applyQuaternion(pose.quaternion).distanceTo(pose.right) < 1e-10);
    assert.ok(Math.abs(pose.forward.dot(pose.up)) < 1e-10);
    assert.ok(Math.abs(pose.quaternion.length() - 1) < 1e-10);
  }
});

test('driver orientation is continuous across sample boundaries and the closed lap seam', () => {
  for (const lap of [forward, reverse]) {
    for (const index of [0, 1, 37, lap.samples.length - 1]) {
      const progress = index / lap.samples.length;
      const before = poseAtFrame(lap, sampleLapAtProgress(lap, progress - 1e-8));
      const after = poseAtFrame(lap, sampleLapAtProgress(lap, progress + 1e-8));
      assert.ok(before.quaternion.angleTo(after.quaternion) < 1e-5);
      assert.ok(before.position.distanceTo(after.position) < .001);
    }
  }
});

test('reversed 3D driving stays at the same physical point and faces the opposite direction', () => {
  for (const progress of [.04, .27, .61, .94]) {
    const a = poseAtFrame(forward, sampleLapAtProgress(forward, progress));
    const b = poseAtFrame(reverse, sampleLapAtProgress(reverse, 1 - progress));
    assert.ok(a.position.distanceTo(b.position) < 1e-8);
    assert.ok(a.forward.dot(b.forward) < -.999999);
    assert.ok(a.up.dot(b.up) > .999999);
  }
});

test('road cross-slope matches the engine banking convention in either direction', () => {
  const a = buildTrackGeometry(track, 'forward').samples[0];
  const b = buildTrackGeometry(track, 'reverse').samples[0];
  assert.ok(surfacePoint(a, 2).y < surfacePoint(a, -2).y);
  assert.ok(surfacePoint(a, 2).distanceTo(surfacePoint(b, -2)) < 1e-9);
  assert.ok(Math.abs(surfacePoint(a, 2).y - (a.elevationM - 2 * Math.sin(a.bankRad))) < 1e-12);
});

test('road and racing-line meshes close the lap and contain finite, bounded geometry', () => {
  const scene = createTrackScene(track, forward);
  for (const name of ['road', 'racing-line']) {
    const mesh = scene.group.getObjectByName(name) as Mesh;
    assert.ok(mesh instanceof Mesh);
    const p = mesh.geometry.getAttribute('position');
    assert.equal(p.count, forward.samples.length * 6);
    assert.ok(Array.from(p.array).every(Number.isFinite));
    const firstLeft = new Vector3().fromBufferAttribute(p, 0), firstRight = new Vector3().fromBufferAttribute(p, 1);
    const closingLeft = new Vector3().fromBufferAttribute(p, p.count - 1), closingRight = new Vector3().fromBufferAttribute(p, p.count - 2);
    assert.ok(firstLeft.distanceTo(closingLeft) < 1e-6);
    assert.ok(firstRight.distanceTo(closingRight) < 1e-6);
  }
  assert.ok(scene.group.children.length < 100);
  scene.dispose();
  assert.equal(scene.group.children.length, 0);
});

test('3D racing-line phase colors obey the same brake/throttle/coast thresholds as the map', () => {
  assert.equal(racingPhase({ brakePct: 4, throttlePct: 100 }), 'brake');
  assert.equal(racingPhase({ brakePct: 0, throttlePct: 6 }), 'throttle');
  assert.equal(racingPhase({ brakePct: 3, throttlePct: 5 }), 'coast');
});
