import test from 'node:test';
import assert from 'node:assert/strict';
import { exportPreset, importPreset, sessionFromHash, sessionToHash, validateSession } from '../src/lib/persistence';
import type { CircuitStudySession, LineSetup } from '../src/model/schema';

function setup(direction: 'forward' | 'reverse'): LineSetup {
  return { direction, global: { apexShift: 0, entryWidth: .8, exitWidth: .8, turnInShift:0,apexWidth:.78,exitShift:0,straightBias:0,liftDistanceM:0,throttleRiseS:.28,brakeReleaseS:.25,lineBias: 0, brakeUtilization: 1, throttleUtilization: 1 }, gripScale: 1, corners: { T1: { apexShift: .04 } } };
}
function session(): CircuitStudySession {
  return { schemaVersion: 1, trackId: 'indy', vehicleId: 'club-rwd', activeDirection: 'reverse', setupsByDirection: { forward: {base:setup('forward'),candidate:setup('forward')}, reverse: {base:setup('reverse'),candidate:setup('reverse')} } };
}

test('portable preset preserves independent directional controls', () => {
  const source = session();
  source.setupsByDirection.reverse.candidate.global.apexShift = .22;
  const output = importPreset(exportPreset({id:'test',name:'我的测试',updatedAt:'2026-11-16T00:00:00.000Z',session:source}));
  assert.deepEqual(JSON.parse(JSON.stringify(output.session)),source);
  assert.equal(output.session.setupsByDirection.forward.candidate.global.apexShift,0);
});

test('shared link roundtrip includes all setup fields', () => {
  const source = session();
  assert.deepEqual(JSON.parse(JSON.stringify(sessionFromHash(sessionToHash(source)))),source);
  assert.equal(sessionFromHash('#study=invalid'),null);
});

test('invalid version, ranges and direction mismatch are rejected', () => {
  assert.throws(()=>validateSession({...session(),schemaVersion:2}),/schema/);
  const invalid = session();
  invalid.setupsByDirection.reverse.candidate.global.brakeUtilization = 4;
  assert.throws(()=>validateSession(invalid),/brakeUtilization/);
  const mismatch = session();
  mismatch.setupsByDirection.reverse.base.direction = 'forward';
  assert.throws(()=>validateSession(mismatch),/direction/);
});

test('bad JSON and oversized imports have bounded failure', () => {
  assert.throws(()=>importPreset('not-json'),/valid JSON/);
  assert.throws(()=>importPreset(' '.repeat(250001)),/too large/);
});

test('prototype keys and unknown installed data are rejected', () => {
  const poisoned = JSON.parse(JSON.stringify(session()));
  poisoned.setupsByDirection.forward.candidate.corners = JSON.parse('{"__proto__":{"apexShift":0}}');
  assert.throws(()=>validateSession(poisoned),/identifier/);
  assert.throws(()=>validateSession(session(),[],[]),/track is not installed/);
});
