import test from 'node:test';
import assert from 'node:assert/strict';
import {formatTime,formatDelta,elapsedSeconds} from '../src/components/Icons';

test('lap display, elapsed clock and gaps use consistent rounding at half a millisecond',()=>{
  // 2026 Barcelona median, 2024–25 Jeddah median and a binary rounding edge.
  assert.equal(formatTime(74.9995),'1:15.000');
  assert.equal(elapsedSeconds(74.9995),'75.000');
  assert.equal(formatTime(87.8265),'1:27.827');
  assert.equal(elapsedSeconds(87.8265),'87.827');
  assert.equal(formatTime(64.0015),'1:04.002');
  assert.equal(elapsedSeconds(64.0015),'64.002');
  assert.equal(formatDelta(.0005),'+0.001');
  assert.equal(formatDelta(-.0005),'−0.001');
  assert.equal(formatDelta(-.00049),'0.000');
});

test('clock carries into the next minute at replay precision',()=>{
  assert.equal(formatTime(59.9995),'1:00.000');
  assert.equal(formatTime(119.995,2),'2:00.00');
  assert.equal(formatTime(59.994,2),'0:59.99');
  assert.equal(formatTime(59.5,0),'1:00');
  assert.equal(formatTime(-.00001),'0:00.000');
  assert.equal(formatTime(NaN),'—');
});
