import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Material, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { tracks } from '../src/data';
import { defaultLineSetup, simulateLap, vehicleProfiles } from '../src/model';
import { createCarModel } from '../src/three/carModel';
import { createTrackScene } from '../src/three/trackScene';
import { prepareSoftwareCar, prepareSoftwareTrack, simplifyRibbonGeometry, updateSoftwareBoardOrder } from '../src/three/softwareRenderer';

test('software scene preserves road/line coverage and disposes shared and expanded resources exactly once', () => {
  const track = tracks[0], vehicle = vehicleProfiles[2];
  const lap = simulateLap(track, vehicle, defaultLineSetup('reverse'));
  const road = createTrackScene(track, lap), car = createCarModel(vehicle);
  prepareSoftwareTrack(road.group);
  prepareSoftwareCar(car.group);
  for (const name of ['road', 'racing-line']) {
    const original = road.group.getObjectByName(name) as Mesh;
    const chunks = road.group.children.filter(item => item.name.startsWith(`${name}-software-`)) as Mesh[];
    assert.ok(chunks.length > 1);
    assert.equal(original.visible, false);
    assert.ok(chunks.reduce((sum, item) => sum + item.geometry.getAttribute('position').count, 0) < original.geometry.getAttribute('position').count);
    const sourcePositions = original.geometry.getAttribute('position');
    const firstPositions = chunks[0].geometry.getAttribute('position'), lastPositions = chunks.at(-1)!.geometry.getAttribute('position');
    assert.ok(new Vector3().fromBufferAttribute(sourcePositions, 0).distanceTo(new Vector3().fromBufferAttribute(firstPositions, 0)) < 1e-8);
    assert.ok(new Vector3().fromBufferAttribute(sourcePositions, sourcePositions.count - 1).distanceTo(new Vector3().fromBufferAttribute(lastPositions, lastPositions.count - 1)) < 1e-8);
    assert.ok(chunks.every(item => item.visible && item.renderOrder === original.renderOrder));
  }
  const posts = road.group.getObjectByName('roadside-posts') as InstancedMesh;
  assert.equal(posts.visible, false);
  const expandedPosts = road.group.children.filter(item => item.name.startsWith('roadside-posts-software-'));
  assert.ok(expandedPosts.length > 0 && expandedPosts.length <= posts.count);
  const geometryDisposals = new Map<BufferGeometry, number>();
  const materialDisposals = new Map<Material, number>();
  for (const group of [road.group, car.group]) group.traverse(item => {
    if (!(item instanceof Mesh)) return;
    if (!geometryDisposals.has(item.geometry)) {
      geometryDisposals.set(item.geometry, 0);
      item.geometry.addEventListener('dispose', () => geometryDisposals.set(item.geometry, geometryDisposals.get(item.geometry)! + 1));
    }
    for (const material of Array.isArray(item.material) ? item.material : [item.material]) if (!materialDisposals.has(material)) {
      materialDisposals.set(material, 0);
      material.addEventListener('dispose', () => materialDisposals.set(material, materialDisposals.get(material)! + 1));
    }
  });
  road.dispose(); car.dispose();
  assert.equal(road.group.children.length, 0);
  assert.ok([...geometryDisposals.values()].every(count => count === 1));
  assert.ok([...materialDisposals.values()].every(count => count === 1));
});

test('fallback simplification keeps elevation/planar chord error below 2 cm and preserves input-color boundaries', () => {
  const positions: number[] = [], colors: number[] = [];
  const at = (s: number, edge: number) => new Vector3(s, Math.sin(s / 18) * 2, Math.sin(s / 25) * 3 + edge * 6);
  for (let s = 0; s < 120; s++) {
    const a = at(s, 1), b = at(s, -1), c = at(s + 1, -1), d = at(s + 1, 1);
    for (const point of [a, b, c, a, c, d]) { positions.push(...point.toArray()); colors.push(s < 60 ? 1 : 0, s < 60 ? 0 : 1, 0); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const simplified = simplifyRibbonGeometry(geometry)!;
  assert.ok(simplified && simplified.getAttribute('position').count < positions.length / 3 / 2);
  const p = simplified.getAttribute('position'), c = simplified.getAttribute('color');
  for (let i = 0; i < p.count; i += 6) {
    const start = new Vector3().fromBufferAttribute(p, i), end = new Vector3().fromBufferAttribute(p, i + 5);
    assert.ok(start.distanceTo(end) <= 18.001);
    assert.ok(!(start.x < 60 && end.x > 60), 'a quad must not cross the brake/throttle boundary');
    assert.equal(c.getX(i), start.x < 60 ? 1 : 0);
    for (const [startIndex, endIndex, edge] of [[i, i + 5, 1], [i + 1, i + 2, -1]]) {
      const a = new Vector3().fromBufferAttribute(p, startIndex), b = new Vector3().fromBufferAttribute(p, endIndex), ab = b.clone().sub(a);
      for (let station = Math.ceil(a.x); station <= b.x; station++) {
        const point = at(station, edge), t = point.clone().sub(a).dot(ab) / ab.lengthSq();
        assert.ok(point.distanceTo(a.clone().addScaledVector(ab, t)) <= .02001);
      }
    }
  }
  simplified.dispose(); geometry.dispose();
});

test('software boards keep numerals over their own face while preserving depth order between boards', () => {
  const lap = simulateLap(tracks[2], vehicleProfiles[2], defaultLineSetup('forward'));
  const road = createTrackScene(tracks[2], lap);
  prepareSoftwareTrack(road.group);
  const camera = new PerspectiveCamera();
  const boards = road.group.children.filter((item): item is Group => item instanceof Group && item.name.startsWith('distance-board-'));
  assert.ok(boards.length > 2);
  for (const heading of [new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, 0, 1)]) {
    camera.position.set(20, 2, 30); camera.lookAt(camera.position.clone().add(heading));
    updateSoftwareBoardOrder(road.group, camera);
    const ordered = boards.map(board => ({ board, depth: board.position.clone().sub(camera.position).dot(heading) }))
      .sort((a, b) => b.depth - a.depth);
    let precedingMaximum = -Infinity;
    for (const { board } of ordered) {
      const face = board.children.find(item => item.name.startsWith('distance-board-face-')) as Mesh;
      const digits = board.children.find(item => item.name.startsWith('distance-board-numerals-')) as Mesh;
      const pole = board.children.find(item => item instanceof Mesh && item !== face && item !== digits) as Mesh;
      assert.ok(pole.renderOrder > precedingMaximum);
      assert.ok(pole.renderOrder < face.renderOrder && face.renderOrder < digits.renderOrder);
      assert.ok(digits.renderOrder < 1, 'boards stay below the car overlay layer');
      precedingMaximum = digits.renderOrder;
    }
  }
  road.dispose();
});

test('SVG keeps every observed DRS and SM board and paints the stripe beneath the line', () => {
  // Singapore has three pairs of identical signs. Madrid has no confirmed
  // stripe, so the two SM signs are the only visible cues for the zones.
  for (const [id, direction, legend, count] of [
    ['singapore-gp', 'forward', 'DRS', 6],
    ['madrid-gp', 'forward', 'SM', 2],
    ['madrid-gp', 'reverse', 'SM', 0],
  ] as const) {
    const track = tracks.find(t => t.id === id)!;
    // Use the inexpensive point-mass model for this rendering test.
    const lap = simulateLap(track, { ...vehicleProfiles[0], cgHeightM: undefined }, defaultLineSetup(direction), { spacingM: 5 });
    const road = createTrackScene(track, lap);
    prepareSoftwareTrack(road.group);
    const signs = road.group.children.filter(o => o.visible && o.name.startsWith('activation-' + legend));
    assert.equal(signs.length, count, id + ' ' + direction);
    assert.ok(signs.every(o => o instanceof Mesh && !(o instanceof InstancedMesh)));
    const stripe = road.group.getObjectByName('activation-stripes');
    if (id === 'singapore-gp') {
      assert.ok(stripe && stripe.renderOrder > road.group.getObjectByName('road')!.renderOrder);
      assert.ok(stripe.renderOrder < road.group.getObjectByName('racing-line')!.renderOrder);
    } else assert.equal(stripe, undefined);
    road.dispose();
  }
});
