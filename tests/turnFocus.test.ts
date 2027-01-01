import test from 'node:test';
import assert from 'node:assert/strict';
import { tracks } from '../src/data';
import { defaultLineSetup, sampleLapAtProgress, simulateLap, vehicleProfiles } from '../src/model';
import { focusedCornerId } from '../src/lib/turnFocus';

const wrap = (value: number) => ((value % 1) + 1) % 1;

test('turn focus follows continuous occupied bends, then the next connector target in either direction', () => {
  for (const track of tracks) for (const direction of ['forward', 'reverse'] as const) {
    const lap = simulateLap(track, vehicleProfiles[0], defaultLineSetup(direction));
    for (let i = 0; i < lap.corners.length; i++) {
      const corner = lap.corners[i], next = lap.corners[(i + 1) % lap.corners.length];
      const start = corner.startM / track.lengthM, end = corner.endM / track.lengthM;
      const span = wrap(end - start), connector = wrap(next.startM / track.lengthM - end);
      for (const progress of [start, start + 1e-7, start + span * .5, start + span - 1e-7]) {
        const frame = sampleLapAtProgress(lap, progress);
        assert.equal(focusedCornerId(lap, frame, track.lengthM), corner.physicalId,
          `${track.id} ${direction} occupied ${corner.physicalId} at ${wrap(progress)}`);
      }
      if (connector > 1e-6) for (const progress of [end + 1e-7, end + connector * .5]) {
        const frame = sampleLapAtProgress(lap, progress);
        assert.equal(focusedCornerId(lap, frame, track.lengthM), next.physicalId,
          `${track.id} ${direction} connector after ${corner.physicalId}`);
      }
    }
    // Suzuka T18 and Las Vegas T17 continue beyond the timing line. A
    // crossing bend still occupies the finish in either direction, even
    // when its oriented start sorts last. Elsewhere target the next bend.
    const across = track.corners.find(c => c.startU > c.endU);
    const finish = across ?? track.corners[direction === 'forward' ? 0 : track.corners.length - 1];
    for (const progress of [.999999, 0, .000001]) {
      const frame = sampleLapAtProgress(lap, progress);
      assert.equal(focusedCornerId(lap, frame, track.lengthM), finish.id,
        `${track.id} ${direction} finish timing line`);
    }
  }
});

test('a bend spanning the finish remains focused through wrapping and ends exactly at its exit', () => {
  const track = tracks[0], original = simulateLap(track, vehicleProfiles[0], defaultLineSetup('forward'));
  const lap = { ...original, corners: [
    { ...original.corners[0], physicalId: 'wrap-turn', startM: .95 * track.lengthM, endM: .05 * track.lengthM },
    { ...original.corners[1], physicalId: 'next-turn', startM: .3 * track.lengthM, endM: .4 * track.lengthM },
  ] };
  for (const progress of [.95, .98, .999999, 0, .02, 1.02]) {
    assert.equal(focusedCornerId(lap, { progress }, track.lengthM), 'wrap-turn');
  }
  for (const progress of [.05, .1, .299]) {
    assert.equal(focusedCornerId(lap, { progress }, track.lengthM), 'next-turn');
  }
});
