import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Group, Material, Mesh, Vector3 } from 'three';
import { defaultLineSetup, simulateLap, vehicleProfiles, type TrackDefinition } from '../src/model';
import { computeRacingApexes } from '../src/lib/racingApex';
import { poseAtFrame } from '../src/three/driveMath';
import { createTrackScene } from '../src/three/trackScene';
import { prepareSoftwareTrack } from '../src/three/softwareRenderer';

const radius = 150;
const track: TrackDefinition = {
  schemaVersion: 1, id: 'banked-apex-rings', name: 'Banked apex fixture', shortName: 'Apex fixture', country: 'Test',
  description: 'A sloped and banked fixture with four separately editable bends.', canonicalDirection: 'counterclockwise', lengthM: 2 * Math.PI * radius,
  centerline: Array.from({ length: 120 }, (_, index) => {
    const u = index / 120, theta = u * Math.PI * 2;
    return { u, x: radius * Math.cos(theta), y: radius * Math.sin(theta), elevationM: 5 * Math.sin(theta * 2), widthLeftM: 7, widthRightM: 7, bankDeg: 6 };
  }),
  corners: Array.from({ length: 4 }, (_, index) => ({ id: `T${index + 1}`, label: `T${index + 1}`,
    startU: index * .25 + .01, apexU: index * .25 + .125, endU: index * .25 + .24, handedness: 'left' as const })),
  sources: [], quality: { geometry: 'estimated', width: 'estimated', elevation: 'estimated', banking: 'estimated' }, modelNotes: [],
};
const vehicle = vehicleProfiles[2];

test('3D apex rings share calculated map stations and follow the banked/elevated road pose in both directions', () => {
  for (const direction of ['forward', 'reverse'] as const) {
    const lap = simulateLap(track, vehicle, defaultLineSetup(direction)), apexes = computeRacingApexes(track, lap);
    const scene = createTrackScene(track, lap);
    assert.equal(scene.group.userData.apexCount, track.corners.length);
    for (const apex of apexes) {
      const marker = scene.group.getObjectByName(`racing-apex-${apex.cornerId}`) as Group;
      const pose = poseAtFrame(lap, apex), expected = pose.position.clone().addScaledVector(pose.up, .075);
      assert.ok(marker instanceof Group);
      assert.ok(marker.position.distanceTo(expected) < 1e-10, 'only the normal paint lift is added to the already bank-adjusted line elevation');
      assert.ok(marker.quaternion.angleTo(pose.quaternion) < 1e-7);
      assert.ok(new Vector3(0, 1, 0).applyQuaternion(marker.quaternion).distanceTo(pose.up) < 1e-10);
      assert.equal(marker.userData.progress, apex.progress);
      assert.equal(marker.userData.timeS, apex.timeS);
      assert.equal(marker.userData.method, 'closest-inside-edge');
      const ring = marker.getObjectByName('racing-apex-ring') as Mesh;
      assert.ok(ring instanceof Mesh);
      assert.ok(Array.from(ring.geometry.getAttribute('position').array).every(Number.isFinite));
    }
    scene.dispose();
  }
});

test('rebuilding after a line edit moves the 3D circle to the new calculated apex', () => {
  const early = defaultLineSetup('forward'), late = defaultLineSetup('forward');
  early.corners.T1 = { apexShift: -.25 }; late.corners.T1 = { apexShift: .25 };
  const earlyLap = simulateLap(track, vehicle, early), lateLap = simulateLap(track, vehicle, late);
  const a = createTrackScene(track, earlyLap), b = createTrackScene(track, lateLap);
  const earlyMarker = a.group.getObjectByName('racing-apex-T1') as Group;
  const lateMarker = b.group.getObjectByName('racing-apex-T1') as Group;
  assert.ok(earlyMarker.position.distanceTo(lateMarker.position) > .25, 'the marker must respond to the actual line, not retain the track reference station');
  assert.equal(lateMarker.userData.progress, computeRacingApexes(track, lateLap).find(apex => apex.cornerId === 'T1')!.progress);
  a.dispose(); b.dispose();
});

test('software apex paint stays over the line and under the car, and shared ring resources dispose once', () => {
  const lap = simulateLap(track, vehicle, defaultLineSetup('forward')), scene = createTrackScene(track, lap);
  prepareSoftwareTrack(scene.group);
  const line = scene.group.getObjectByName('racing-line') as Mesh;
  const resources = new Map<BufferGeometry | Material, number>();
  scene.group.traverse(object => {
    if (!(object instanceof Mesh) || !object.name.startsWith('racing-apex-')) return;
    assert.ok(object.visible);
    assert.ok(object.renderOrder > line.renderOrder && object.renderOrder < 1);
    const materialList = Array.isArray(object.material) ? object.material : [object.material];
    for (const resource of [object.geometry, ...materialList]) if (!resources.has(resource)) {
      resources.set(resource, 0);
      resource.addEventListener('dispose', () => resources.set(resource, resources.get(resource)! + 1));
    }
  });
  assert.equal(resources.size, 4, 'all corner rings share two geometries and two materials');
  scene.dispose();
  assert.equal(scene.group.children.length, 0);
  assert.ok([...resources.values()].every(count => count === 1));
});
