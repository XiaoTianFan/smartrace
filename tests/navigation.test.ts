import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Vector3 } from 'three';
import { tracks } from '../src/data';
import { buildTrackGeometry, defaultLineSetup, simulateLap, vehicleProfiles } from '../src/model';
import { approachAtBoard, brakingLabel, forwardMarkers } from '../src/lib/venueMarkers';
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

test('filmed forward sequences use independent stations, sides and face colours', () => {
  const from = (id: string, direction: 'forward' | 'reverse' = 'forward') => {
    const circuit = tracks.find(item => item.id === id)!;
    const geometry = buildTrackGeometry(circuit, direction);
    const markers = buildDistanceBoards(circuit, geometry);
    return {
      circuit, geometry, markers,
      turn: (cornerId: string) => markers.filter(item => item.cornerId === cornerId),
      station: (marker: typeof markers[number]) => Math.round(marker.progress * circuit.lengthM),
    };
  };
  const suzuka = from('suzuka-gp');
  assert.equal(suzuka.turn('T10').length, 0);
  const signs = suzuka.turn('T15');
  assert.deepEqual(signs.map(suzuka.station), [4770,4770,4820,4820,4870,4870]);
  assert.deepEqual(signs.map(item => item.side), ['left','right','left','right','left','right']);
  for (const marker of signs) {
    assert.equal(marker.placement, 'film');
    assert.equal(marker.upright, true);
    assert.equal(marker.tone, marker.distanceM === 100 ? 'blue' : undefined);
    assert.equal(marker.provenance, 'modeled');
  }
  assert.deepEqual(buildDistanceBoards({...suzuka.circuit, distanceBoards: []}, suzuka.geometry), []);
  const madrid = from('madrid-gp');
  assert.deepEqual(madrid.turn('T5a').map(madrid.station), [1290,1340,1390,1440,1490]);
  assert.equal(madrid.turn('T4').length, 0);
  const imola = from('imola-gp');
  assert.deepEqual(imola.turn('T11').map(imola.station), [2847,2847,2897,2897]);
  assert.equal(imola.turn('T16').length, 0);
  const melbourne = from('albert-park-gp');
  assert.deepEqual(melbourne.turn('T12').map(melbourne.station), [4320]);
  const bahrain = from('bahrain-gp');
  assert.deepEqual(bahrain.turn('T1').map(m => m.tone), ['dark','blue','dark']);
  const baku = from('baku-gp');
  assert.equal(baku.turn('T8').length + baku.turn('T15').length, 0);
  assert.ok(from('las-vegas-gp').turn('T12').every(m => m.placement === 'study'));
});

test('forward filming notes never alter the reverse study distances or imply surveyed positions', () => {
  for (const circuit of tracks.filter(track => track.conditions)) {
    for (const direction of ['forward','reverse'] as const) {
      const road = buildTrackGeometry(circuit, direction);
      const markers = buildDistanceBoards(circuit, road);
      const occupied = new Set<string>();
      for (const marker of markers) {
        const place = marker.side + '/' + Math.round(marker.progress * circuit.lengthM);
        assert.ok(!occupied.has(place), circuit.id + '/' + place);
        occupied.add(place);
        if (direction === 'reverse') assert.equal(marker.placement, undefined);
        if (!marker.placement) {
          const corner = road.corners.find(item => item.physicalId === marker.cornerId)!;
          assert.ok(Math.abs(wrap(corner.startM - marker.progress * circuit.lengthM,circuit.lengthM) - marker.distanceM) < 1e-6);
        } else {
          assert.equal(marker.provenance,'modeled');
          assert.equal(marker.id, 'forward-' + marker.cornerId + '-' + marker.distanceM + '-' + marker.side);
        }
      }
    }
  }
});

test('3D approach pin uses the same measured stations as the road and starts upstream of both stops', () => {
  const imola = approachAtBoard('imola-gp', 4909, 'T17', 4262, 4190)!;
  assert.equal(imola.side, 'right');
  assert.equal(imola.distanceM, 100);
  assert.equal(imola.tone, 'blue');
  assert.equal(Math.round(imola.stationM), 4235);
  assert.equal(Math.round(imola.candidateM), -45);
  assert.equal(Math.round(imola.referenceM), 27);
  assert.equal(Math.round(imola.begin * 4909), 4065);
  const melbourne = approachAtBoard('albert-park-gp', 5278, 'T12', 4340, 4321)!;
  assert.equal(melbourne.distanceM, 50);
  assert.equal(melbourne.side, 'left');
  assert.equal(approachAtBoard('las-vegas-gp', 6201, 'T12', 3172, 3180), undefined);
  assert.equal(approachAtBoard('monza-gp', 5793, 'T3', 1220, 1221), undefined);
  assert.equal(approachAtBoard('madrid-gp', 5416, 'T5a', 1080, 1130), undefined);
  const first = approachAtBoard('interlagos-gp', 4309, 'T1', 122, 67)!;
  assert.equal(Math.round(first.begin * 4309), 4256);
  assert.equal(approachAtBoard('suzuka-gp', 5807, 'T15', 4800, 4840)?.side, 'both');
});

test('a chicane has one physical sign sequence even if the stop was assigned to the adjoining bend', () => {
  const pairs = [
    ['suzuka-gp','T16','T17'],['jeddah-gp','T1','T2'],
    ['imola-gp','T5','T6'],['imola-gp','T11','T12'],['imola-gp','T14','T15'],
    ['montreal-gp','T13','T14'],['monza-gp','T1','T2'],['madrid-gp','T5a','T5'],
  ];
  for (const [id, owner, other] of pairs) {
    const layout = tracks.find(t => t.id === id)!;
    const order = layout.corners.map(c => c.id);
    assert.equal(Math.abs(order.indexOf(owner) - order.indexOf(other)), 1);
    const length = layout.lengthM;
    const sign = forwardMarkers(id, length, owner)!.find(p => p.distanceM === 100)!;
    const station = sign.canonicalU! * length;
    assert.equal(sign.placement, 'film');
    assert.equal(forwardMarkers(id, length, other)?.length ?? 0, 0);
    const approach = approachAtBoard(id, length, other, station + 5, station - 8)!;
    assert.equal(approach.distanceM, 100);
    assert.deepEqual(approach, approachAtBoard(id, length, owner, station + 5, station - 8));
    const reference = {[other]:{onset:station + 5}};
    const matches = new Map([[other,{stop:{onset:station - 8}}]]);
    assert.equal(brakingLabel(id, length, owner, reference, matches), other);
    assert.equal(brakingLabel(id, length, owner, reference, new Map()), owner);
    assert.equal(brakingLabel(id, length, owner, {...reference,[owner]:{onset:station}}, matches), owner);
    const far = new Map([[other,{stop:{onset:station - 340}}]]);
    assert.equal(brakingLabel(id, length, owner, reference, far), owner);
  }
});

test('Madrid retains the Norris and Q3 labels while showing the same five IFEMA boards', () => {
  const id = 'madrid-gp', length = 5416;
  const car = {stop:{onset:1427}};
  const driver = brakingLabel(id, length, 'T5a', {T5:{onset:1455.557}}, new Map([['T5', car]]));
  const field = brakingLabel(id, length, 'T5', {T5a:{onset:1458.803}}, new Map([['T5a', car]]));
  assert.equal(driver, 'T5');
  assert.equal(field, 'T5a');
  for (const label of [driver, field]) {
    const p = approachAtBoard(id, length, label, 1456, 1427)!;
    assert.equal(Math.round(p.stationM), 1440);
    assert.equal(Math.round(p.begin * length), 1170);
    assert.equal(p.side, 'right');
  }
  assert.equal(approachAtBoard(id, length, 'T4', 1456, 1427), undefined);
});
