import test from 'node:test';
import assert from 'node:assert/strict';
import {compareBrakes} from '../src/lib/brakeMatching';
import type {BrakingEvent} from '../src/lib/paceStops';

const turns=['T13','T14','T15','T16','T17'].map(id=>({id}));
const event=(onset:number,lead:number):BrakingEvent=>({
  onset,lead,approachKph:345,minKph:90,brakeSeconds:2.7,releaseBeforeMin:.1,
});
const compare=(a:Record<string,BrakingEvent>,b:Record<string,BrakingEvent>)=>
  compareBrakes(turns,6201,a,new Map(Object.entries(b)));

test('Las Vegas T14 and T15 describe overlapping slowdowns on two different lines',()=>{
  const ref={T15:event(5119.971,125.318)},car=event(5060,152);
  const paired=compare(ref,{T14:car});
  assert.deepEqual(Array.from(paired),[['T15',{turn:'T14',stop:car}]]);
  assert.equal(ref.T15.onset,5119.971);
  assert.equal(car.onset,5060);
});

test('direct matches take priority and a brake event is counted only once',()=>{
  const a=event(110,70),b=event(130,90);
  assert.deepEqual([...compare({T14:a,T15:b},{T14:b})],[['T14',{turn:'T14',stop:b}]]);
  assert.deepEqual([...compare({T15:a},{T14:a,T15:b})],[['T15',{turn:'T15',stop:b}]]);
  assert.equal(compare({T14:a,T16:b},{T15:b}).size,0);
  assert.equal(compare({T15:b},{T14:b,T16:a}).size,0);
});

test('brake comparisons handle the timing line and reject distant, disjoint and marginal events',()=>{
  assert.equal(compare({T13:event(4,44)},{T17:event(6192,50)}).get('T13')?.turn,'T17');
  const ref={T15:event(220,40)};
  assert.equal(compare(ref,{T14:event(245,35)}).size,0);
  assert.equal(compare(ref,{T16:event(210,110)}).size,0);
  assert.equal(compare(ref,{T14:event(140,110)}).size,0);
  assert.equal(compare(ref,{T17:event(220,40)}).size,0);
  assert.equal(compare(ref,{T14:event(220,0)}).size,0);
  assert.equal(compare(ref,{}).size,0);
});

test('a late chicane tap does not displace the main stop, and split events stay separate',()=>{
  const lead=event(805,162);
  const full=event(791,150),tap=event(954,24);
  assert.equal(compare({T15:lead},{T14:full,T15:tap}).get('T15')?.turn,'T14');
  assert.equal(compare({T15:lead},{T15:tap}).size,0);
  assert.equal(compare({T15:event(552,256)},{T14:event(494,201),T15:event(645,147)}).size,0);
  // The rules use distance rather than measuring agreement in km/h.
  const slower={...full,approachKph:262,minKph:62};
  assert.equal(compare({T15:lead},{T15:slower}).get('T15')?.stop,slower);
  assert.equal(compare({T15:event(350,30)},{T15:event(386,30)}).size,0);
});
