import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTwoPointerGesture, cameraView, clipSegmentToRect, clipTrackToViewport,
  deriveTrackLens, indexTrackLens, followPanStep, followSafetyRect, pointInRect, progressInLens,
  screenToWorld, selectTrackLens, transformCameraAt, viewportRect, worldToScreen,
  type CameraPose, type CameraView, type Point2, type ProgressPoint,
} from '../src/lib/trackLens';

const close = (actual: number, expected: number, tolerance = 1e-8) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} should equal ${expected} ± ${tolerance}`);
};
const closePoint = (actual: Point2, expected: Point2, tolerance = 1e-8) => {
  close(actual.x, expected.x, tolerance); close(actual.y, expected.y, tolerance);
};
const view: CameraView = { x: 0, y: 0, width: 100, height: 100, pixelsPerMeter: 1, rotationRad: 0 };

test('exact viewport crossings are retained even when neither segment endpoint is visible', () => {
  const rect = {left: 0, top: 0, right: 100, bottom: 100};
  const clipped = clipSegmentToRect({x: -20, y: 50}, {x: 120, y: 50}, rect)!;
  close(clipped.t0, 1 / 7); close(clipped.t1, 6 / 7);
  closePoint(clipped.start, {x: 0, y: 50}); closePoint(clipped.end, {x: 100, y: 50});
  assert.equal(clipSegmentToRect({x: -20, y: -1}, {x: 120, y: -1}, rect), null);
  const points: ProgressPoint[] = [
    {x: -100, y: 0, progress: 0}, {x: 100, y: 0, progress: .25},
    {x: 100, y: -100, progress: .5}, {x: -100, y: -100, progress: .75},
  ];
  assert.ok(points.every(point => !pointInRect(worldToScreen(point, view), viewportRect(view))));
  const arcs = clipTrackToViewport(points, view);
  assert.equal(arcs.length, 1);
  close(arcs[0].startProgress, .0625); close(arcs[0].endProgress, .1875);
  closePoint(arcs[0].segments[0].start, {x: 0, y: 50});
  closePoint(arcs[0].segments[0].end, {x: 100, y: 50});
});

test('a finish-seam crossing forms one continuous unwrapped visible arc', () => {
  const points: ProgressPoint[] = [
    {x: 0, y: 0, progress: 0}, {x: 100, y: 0, progress: .25},
    {x: 100, y: 100, progress: .5}, {x: 0, y: 100, progress: .75},
  ];
  const arcs = clipTrackToViewport(points, view);
  assert.equal(arcs.length, 1);
  close(arcs[0].startProgress, .875); close(arcs[0].endProgress, 1.125);
  assert.ok(arcs[0].segments.every(segment => segment.startProgress >= .875 && segment.endProgress <= 1.125));
  const lens = deriveTrackLens(points, view, {x: 0, y: 0, progress: 0});
  assert.equal(lens.carVisible, true); assert.equal(lens.fullLap, false);
  assert.ok(progressInLens(.95, lens)); assert.ok(progressInLens(.05, lens));
  assert.ok(!progressInLens(.5, lens));
});

test('disconnected visible branches select the car arc, then the geometrically nearest fallback', () => {
  const points: ProgressPoint[] = [
    {x: -100, y: 20, progress: 0}, {x: 100, y: 20, progress: .25},
    {x: 100, y: -20, progress: .5}, {x: -100, y: -20, progress: .75},
  ];
  const arcs = clipTrackToViewport(points, view);
  assert.equal(arcs.length, 2);
  const upper = selectTrackLens(arcs, view, {x: 0, y: 20, progress: .125});
  const lower = selectTrackLens(arcs, view, {x: 0, y: -20, progress: .625});
  close(upper.startProgress, .0625); close(lower.startProgress, .5625);
  assert.equal(upper.carVisible, true); assert.equal(lower.carVisible, true);
  // This point is on the offscreen connector, five meters above the lower branch.
  const offscreen = selectTrackLens(arcs, view, {x: 100, y: -15, progress: .46875});
  assert.equal(offscreen.carVisible, false); close(offscreen.startProgress, .5625);
  close(offscreen.endProgress, .6875);
});

test('whole-track and empty viewport states are distinct', () => {
  const points: ProgressPoint[] = [
    {x: -10, y: -10, progress: 0}, {x: 10, y: -10, progress: .25},
    {x: 10, y: 10, progress: .5}, {x: -10, y: 10, progress: .75},
  ];
  const full = deriveTrackLens(points, view, points[0]);
  assert.equal(full.fullLap, true); assert.equal(full.empty, false);
  close(full.startProgress, 0); close(full.endProgress, 1);
  const empty = deriveTrackLens(points, {...view, x: 200, y: 200}, points[0]);
  assert.equal(empty.empty, true); assert.equal(empty.fullLap, false); assert.equal(empty.carVisible, false);
});

test('rotated projection is invertible and changes orientation by rotation, not reflection', () => {
  for (const rotationRad of [0, Math.PI / 2, -Math.PI / 3, Math.PI]) {
    const rotated: CameraView = {x: 12, y: -35, width: 800, height: 500, pixelsPerMeter: 3.2, rotationRad};
    for (const point of [{x: 12, y: -35}, {x: 42, y: 15}, {x: -70, y: 83}]) {
      closePoint(screenToWorld(worldToScreen(point, rotated), rotated), point);
    }
  }
  const quarter = {...view, rotationRad: Math.PI / 2};
  closePoint(worldToScreen({x: 10, y: 0}, quarter), {x: 50, y: 60});
  closePoint(worldToScreen({x: 0, y: 10}, quarter), {x: 60, y: 50});
});

test('combined two-pointer zoom, rotation and pan preserve both gesture anchors', () => {
  const camera: CameraPose = {x: 30, y: -40, zoom: 2, rotationRad: .2};
  const before: [Point2, Point2] = [{x: 280, y: 200}, {x: 480, y: 200}];
  const angle = Math.PI / 3, midpoint = {x: 420, y: 330};
  const after: [Point2, Point2] = [
    {x: midpoint.x - 150 * Math.cos(angle), y: midpoint.y - 150 * Math.sin(angle)},
    {x: midpoint.x + 150 * Math.cos(angle), y: midpoint.y + 150 * Math.sin(angle)},
  ];
  const originalView = cameraView(camera, 800, 600, 1.5);
  const worldAnchors = before.map(point => screenToWorld(point, originalView));
  const changed = applyTwoPointerGesture(camera, originalView, before, after);
  close(changed.zoom, 3); close(changed.rotationRad, .2 + Math.PI / 3);
  const nextView = cameraView(changed, 800, 600, 1.5);
  closePoint(worldToScreen(worldAnchors[0], nextView), after[0]);
  closePoint(worldToScreen(worldAnchors[1], nextView), after[1]);
  const capped = transformCameraAt(camera, originalView, {x: 380, y: 200}, midpoint, 100, angle);
  close(capped.zoom, 18);
  closePoint(worldToScreen(screenToWorld({x: 380, y: 200}, originalView), cameraView(capped, 800, 600, 1.5)), midpoint);
});

test('soft follow rests in the dead zone and reacquires an offscreen car without rotating', () => {
  const size = {width: 900, height: 580};
  const still = followPanStep(size, {x: 450, y: 260}, {x: 0, y: 0}, {x: 0, y: 0}, 1 / 60, true);
  closePoint(still.delta, {x: 0, y: 0}); closePoint(still.velocity, {x: 0, y: 0});
  const offscreen = {x: 1050, y: 290};
  const first = followPanStep(size, offscreen, {x: 0, y: 0}, {x: 0, y: 0}, 1 / 60, false);
  assert.equal(first.locked, false);
  assert.ok(first.delta.x > 0 && first.delta.x < 150, 'Initial reacquisition should move smoothly toward the offscreen car.');
  close(first.delta.y, 0);
});

test('locked follow keeps the car within HUD-safe bounds at maximum zoom and 4x playback', () => {
  const size = {width: 900, height: 580}, hard = followSafetyRect(size);
  // 300 km/h, 4x playback, 18x zoom over a fit scale of 0.6 px/m.
  const speedPixelsPerSecond = (300 / 3.6) * 4 * 18 * .6;
  let car = {x: 450, y: 260}, velocity = {x: 0, y: 0}, locked = true;
  for (let frame = 0; frame < 90; frame++) {
    const dt = frame % 7 === 0 ? .1 : 1 / 60;
    const angle = frame / 13;
    const carVelocity = {x: Math.cos(angle) * speedPixelsPerSecond, y: Math.sin(angle) * speedPixelsPerSecond};
    car = {x: car.x + carVelocity.x * dt, y: car.y + carVelocity.y * dt};
    const step = followPanStep(size, car, carVelocity, velocity, dt, locked);
    car = {x: car.x - step.delta.x, y: car.y - step.delta.y};
    assert.ok(pointInRect(car, hard), `Frame ${frame}: car should stay inside the safety rectangle.`);
    assert.ok([step.delta.x, step.delta.y, step.velocity.x, step.velocity.y].every(Number.isFinite));
    velocity = step.velocity; locked = step.locked;
  }
});

test('playback follow tracks a moving car near the map center before it reaches an edge', () => {
  const size = { width: 900, height: 580 };
  let car = { x: 450, y: 260 }, velocity = { x: 0, y: 0 };
  for (let frame = 0; frame < 180; frame++) {
    const carVelocity = { x: 320, y: 60 }, dt = 1 / 60;
    car = { x: car.x + carVelocity.x * dt, y: car.y + carVelocity.y * dt };
    const step = followPanStep(size, car, carVelocity, velocity, dt, true);
    car = { x: car.x - step.delta.x, y: car.y - step.delta.y }; velocity = step.velocity;
    assert.ok(Math.abs(car.x - size.width / 2) < 55);
    assert.ok(Math.abs(car.y - size.height * .47) < 40);
  }
});

test('the line index preserves disjoint windows, offscreen selection and continuity at block and lap seams', () => {
  for (const count of [2, 31, 32, 33, 97, 875]) {
    const points = Array.from({length:count}, (_,i) => {
      const p=i/count;
      return {x:115*Math.sin(p*2*Math.PI),y:62*Math.sin(p*4*Math.PI),progress:p};
    });
    const read = indexTrackLens(points);
    for(let k=0;k<28;k++){
      const focus = points[(k*31)%count];
      const view = {
        x: k===0 ? 0 : k===1 ? 350 : focus.x+4,
        y: k===0 ? 0 : focus.y+3, width:190,height:142,
        rotationRad:Math.PI*k/14, pixelsPerMeter:[.45,1.4,3.6,8][k%4],
      };
      const lookup=read(view);
      const arcs=clipTrackToViewport(points,view);
      for(const car of [points[0],focus,points.at(-1)!,{x:130,y:72,progress:.25}]){
        assert.deepEqual(lookup(car),selectTrackLens(arcs,view,car));
      }
    }
  }
});

test('a run cannot be culled by its end points or gain progress from zero-length segments',()=>{
  const points=Array.from({length:64},(_,i)=>({x:240+i,y:40,progress:i/64}));
  points[11].x=2;
  points.at(-1)!.x=-200;
  const view = {x:0,y:40,width:120,height:90,rotationRad:0,pixelsPerMeter:1};
  const car={x:0,y:40,progress:.997};
  const expected=deriveTrackLens(points,view,car);
  assert.ok(!expected.empty && !expected.fullLap);
  assert.deepEqual(indexTrackLens(points)(view)(car),expected);
  const flat=points.map(p=>({...p,x:10}));
  for(const sample of [[],[points[0]],flat,[points[0],...flat],points]){
    const wide={...view,width:1000};
    assert.deepEqual(indexTrackLens(sample)(wide)(car),deriveTrackLens(sample,wide,car));
  }
});
