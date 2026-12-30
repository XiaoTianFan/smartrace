import oldCars from './fixtures/old-cars.json';
import {replayLaps} from '../src/lib/replayLaps';
import {Thread} from './worker-client';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createLapQueue} from '../src/lib/liveReplay';
import {computeRacingApexes} from '../src/lib/racingApex';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {unpackReplay,replayPath} from '../src/lib/replayFile';
import {tracks} from '../src/data';
import {simulateLap,vehicleProfiles,type VehicleProfile,type LineSetup} from '../src/model';

const vehicle=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const track=tracks[0];
const record=optimizationRecordFor(track,vehicle,'forward')!;
const buffer=Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer;
const stock=unpackReplay(buffer,track,vehicle,record).lap;
test('a dedicated lap thread preserves all samples and apexes, reuses the track and invalidates grip',async()=>{
  const workers:Thread[]=[];
  const queue=createLapQueue(()=>{
    const worker=new Thread();
    workers.push(worker);return worker as unknown as Worker;
  });
  try{
    const requests=queue.forStudy(track,vehicle,stock);
    assert.equal(requests.get(structuredClone(stock.setup)),stock);
    assert.equal(workers.length,0);
    const edit=structuredClone(stock.setup);
    edit.global.entryWidth=.64;edit.global.brakeUtilization=.84;
    const first=requests.get(edit);
    assert.equal(requests.get(structuredClone(edit)),first);
    const changed:LineSetup={...edit,gripScale:.91};
    const next=requests.get(changed);
    const a=await first,b=await next;
    assert.equal(workers.length,1);
    assert.ok(workers[0].messages[0].track);
    assert.equal(workers[0].messages[1].track,undefined);
    assert.deepEqual(workers[0].messages[0].initial?.fit,stock.vehicleLineFit);
    assert.ok(workers[0].replies.every(len=>len>10000&&len<track.lengthM*130));
    assert.equal(workers[0].replies.length,2);
    for(const [setup,lap] of [[edit,a],[changed,b]] as const){
      // A separate object also forces a cold ten-way line search.
      const reference=simulateLap(structuredClone(track),vehicle,setup);
      assert.deepEqual(lap.samples,reference.samples);
      assert.deepEqual(lap.vehicleLineFit,reference.vehicleLineFit);
      assert.deepEqual(lap.sections,reference.sections);
      assert.deepEqual(computeRacingApexes(track,lap),computeRacingApexes(track,reference));
      assert.equal(lap.lapTimeS,reference.lapTimeS);
    }
    assert.notEqual(a.lapTimeS,b.lapTimeS);
    assert.equal(queue.forStudy(structuredClone(track),{...vehicle},stock).get(edit),first);
    assert.equal(queue.forStudy(track,{...vehicle,massKg:vehicle.massKg+100}).has(edit),false);
  }finally{queue.close()}
});

test('a blocked worker preserves the original edited solution',async()=>{
  const queue=createLapQueue(()=>{throw new Error('Worker unavailable')});
  try{
    const source=queue.forStudy(track,vehicle,stock);
    const edit=structuredClone(stock.setup);
    edit.global.lineBias=.015;
    const lap=await source.get(edit);
    assert.deepEqual(lap,simulateLap(track,vehicle,edit));
  }finally{queue.close()}
});

test('a slow search keeps its worker only while completed stages advance',async context=>{
  context.mock.timers.enable({apis:['setTimeout']});
  let stopped=false;
  const worker={
    onmessage:null as null|((event:{data:unknown})=>void),
    postMessage(){},
    terminate(){stopped=true},
  };
  const queue=createLapQueue(()=>worker as unknown as Worker);
  const send=(data:unknown)=>worker.onmessage?.({data});
  const tick=(milliseconds:number)=>context.mock.timers.tick(milliseconds);
  try{
    const study=queue.forStudy(track,vehicle,stock);
    const edit=structuredClone(stock.setup);
    edit.global.lineBias=.027;
    const solve=study.get(edit);
    await Promise.resolve();
    assert.ok(worker.onmessage);
    tick(22000);send({completed:3});
    tick(22000);send({completed:7});
    tick(22000);send({completed:11});
    tick(22000);
    assert.equal(stopped,false);
    const result={...stock,setup:edit};
    send({lap:result});
    assert.equal(await solve,result);
    await queue.idle();
    // Repeating a stage, a malformed counter, an out-of-order update or
    // an impossible number of stages must not keep a stalled worker alive.
    const held=structuredClone(stock.setup);
    held.global.lineBias=-.017;
    const pending=study.get(held);
    await Promise.resolve();
    tick(15000);send({completed:4});
    tick(20000);
    for(const completed of [4,3,Infinity,4.5,14])send({completed});
    tick(9999);
    assert.equal(stopped,false);
    tick(1);
    assert.equal(stopped,true);
    assert.deepEqual((await pending).setup,held);
  }finally{
    queue.close();
    context.mock.timers.reset();
  }
});

test('an edited Cup on the reverse Spielberg grade retries at half spacing in both replay paths',async()=>{
  const layout=tracks.find(t=>t.id==='red-bull-ring-gp')!;
  const cup=vehicleProfiles.find(v=>v.id==='momentumFWD')!;
  const old={...oldCars.find(v=>v.id===cup.id)!,widthM:cup.widthM,
    name:cup.name,description:'',assumptions:[]} as VehicleProfile;
  const setup=optimizationRecordFor(layout,cup,'reverse')!.setup;
  const study=replayLaps(layout,old);
  const lap=study(setup);
  assert.equal(study(structuredClone(setup)),lap);
  assert.equal(lap.samples.length,Math.ceil(layout.lengthM*2));
  assert.ok(lap.diagnostics.converged && lap.diagnostics.maximumGripUsage<=1.0005);
  assert.ok(lap.diagnostics.maximumConstraintViolationMps2<.0001);
  assert.ok(lap.diagnostics.minimumBoundaryClearanceM>.25);
  assert.ok(Math.abs(lap.lapTimeS-115.56471148)<.001);
  assert.match(lap.assumptions.at(-1)!,/0\.5 m/);
  const worker=new Thread();
  const queue=createLapQueue(()=>worker as unknown as Worker);
  try{
    const other=await queue.forStudy(layout,old).get(setup);
    assert.equal(worker.replies.length,1);
    assert.equal(other.samples.length,lap.samples.length);
    assert.equal(other.lapTimeS,lap.lapTimeS);
    assert.deepEqual(other.samples[6118],lap.samples[6118]);
    assert.deepEqual(other.diagnostics,lap.diagnostics);
    assert.deepEqual(other.setup,setup);
  }finally{queue.close()}
});
