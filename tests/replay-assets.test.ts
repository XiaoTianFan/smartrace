import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {tracks} from '../src/data';
import {vehicleProfiles, sampleLapAtProgress, simulateLap, sampleLapAtTime} from '../src/model';
import {optimizationRecordFor, optimizedSetupFor} from '../src/lib/optimizedDefaults';
import {replayPath, unpackReplay} from '../src/lib/replayFile';
import {getStockLap, replayLaps} from '../src/lib/replayLaps';
import {computeRacingApexes} from '../src/lib/racingApex';
import {lineSamples,type LineSample} from '../src/model/lineSeries';

const track=tracks[0],vehicle=vehicleProfiles[2];
const current=optimizationRecordFor(track,vehicle,'forward')!;
const stockBytes=readFileSync('public'+replayPath(current));

test('all production replay files match their precise setup, vehicle, version and direction',()=>{
  let checked=0;
  for(const t of tracks)for(const v of vehicleProfiles)for(const direction of ['forward','reverse'] as const){
    const record=optimizationRecordFor(t,v,direction)!;
    const buffer=Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer;
    const {lap,apexes}=unpackReplay(buffer,t,v,record);
    assert.ok(Math.abs(lap.lapTimeS-record.optimizedTimeS)<.00001,record.id+' changed timing');
    assert.deepEqual(lap.setup,optimizedSetupFor(t,v,direction));
    assert.equal(apexes.length,lap.corners.length);
    const trace=lineSamples(lap);
    assert.equal(trace,lineSamples(lap));
    assert.ok(!('friction' in trace[0]),'plots forced complete telemetry for '+record.id);
    const keys=Object.keys(trace[0]) as (keyof LineSample)[];
    const samples=lap.samples;
    assert.equal(samples.length,trace.length);
    assert.equal(samples,lap.samples);
    assert.equal(lineSamples(lap),samples);
    for(let i=0;i<samples.length;i++){
      for(const key of keys)if(!Object.is(trace[i][key],samples[i][key])){
        assert.fail(record.id+' sample '+i+' '+key+' differs between plot and telemetry');
      }
    }
    assert.ok(lap.samples.every(s=>s.friction?.model==='axle'&&Number.isFinite(s.friction.total.utilization)));
    checked++;
  }
  assert.equal(checked,222);
});

test('stream decoder is lossless and gracefully rejects a truncated or stale file',async t=>{
  const backup=globalThis.fetch;
  t.after(()=>{globalThis.fetch=backup});
  globalThis.fetch=async url=>{
    assert.equal(url,replayPath(current));
    return new Response(Uint8Array.from(stockBytes));
  };
  const stock=await getStockLap(track,vehicle,current);
  assert.ok(stock);
  const live=simulateLap(track,vehicle,current.setup);
  assert.deepEqual(stock.samples,live.samples);
  assert.equal(stock.lapTimeS,live.lapTimeS);
  const apexes=computeRacingApexes(track,stock);
  assert.deepEqual(JSON.parse(JSON.stringify(apexes)),JSON.parse(JSON.stringify(computeRacingApexes(track,live))));
  for(const progress of [0,.005,.7,.9999,1]){
    const f=sampleLapAtProgress(stock,progress);
    assert.deepEqual(f,sampleLapAtProgress(live,progress));
    assert.deepEqual(sampleLapAtTime(stock,f.timeS),sampleLapAtTime(live,f.timeS));
  }
  assert.equal(await getStockLap(track,vehicle,{...current,vehicleFingerprint:'stale'}),undefined);
  globalThis.fetch=async()=>new Response(Uint8Array.from(stockBytes.subarray(0,59)));
  assert.equal(await getStockLap(track,vehicle,current),undefined);
});

test('identical pinned baselines and restored defaults are reused, edits have distinct trajectories',()=>{
  const stock=unpackReplay(Uint8Array.from(gunzipSync(stockBytes)).buffer,track,vehicle,current).lap;
  const solve=replayLaps(track,vehicle,stock);
  const setup=structuredClone(current.setup);
  assert.equal(solve(setup),stock);
  assert.equal(solve({...setup,gripScale:setup.gripScale??1}),stock);
  setup.global.exitWidth=.41;
  const changed=solve(setup);
  assert.notEqual(changed,stock);
  assert.notEqual(changed.lapTimeS,stock.lapTimeS);
  assert.equal(solve(structuredClone(setup)),changed);
  const base=structuredClone(current.setup);
  assert.equal(solve(base),stock);
  assert.ok(stock.samples[0]!==changed.samples[0]);
});
