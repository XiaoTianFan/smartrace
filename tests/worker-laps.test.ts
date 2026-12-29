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
import {simulateLap,vehicleProfiles,type LineSetup} from '../src/model';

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
