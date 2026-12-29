import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {act,createElement,Suspense} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {tracks} from '../src/data';
import {type LapResult,type LineSetup,vehicleProfiles} from '../src/model';
import {liveQueue} from '../src/lib/liveReplay';
import type {SolveRequest} from '../src/lib/solve.worker';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {usePreparedLaps} from '../src/lib/usePreparedLaps';

const track=tracks[0],vehicle=vehicleProfiles[2];
const record=optimizationRecordFor(track,vehicle,'forward')!;
const {lap:stock}=unpackReplay(Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer,track,vehicle,record);
const setup=(bias:number)=>({...stock.setup,global:{...stock.setup.global,lineBias:bias}});
const queue:SolveRequest[]=[];
class HeldWorker {
  static owner:HeldWorker;
  onmessage?:(e:{data:{lap:LapResult}})=>void;
  constructor(){HeldWorker.owner=this}
  postMessage(packet:SolveRequest){queue.push(packet)}
  finish(){
    const task=queue.shift()!;
    const lap={...stock,setup:task.record.setup};
    this.onmessage!({data:{lap}});
  }
  terminate(){}
}
function Studio({candidate,base}:{candidate:LineSetup;base:LineSetup}){
  const state=usePreparedLaps(track,vehicle,base,candidate,stock);
  return createElement('output',{'aria-busy':state.pending,
    'data-shared':state.baseLap===state.candidateLap},state.candidateLap.setup.global.lineBias);
}

test('rapid slider edits coalesce, ignore obsolete solves and preserve a pinned result',async context=>{
  let ui:ReactTestRenderer|undefined;
  const original=globalThis.Worker;
  Object.assign(globalThis,{Worker:HeldWorker,IS_REACT_ACT_ENVIRONMENT:true});
  const output=()=>ui!.root.findByType('output');
  const edit=async(candidate:LineSetup,base=stock.setup)=>{
    const view=createElement(Suspense,{fallback:'loading'},createElement(Studio,{candidate,base}));
    await act(async()=>{if(ui)ui.update(view);else ui=create(view)});
  };
  context.mock.timers.enable({apis:['setTimeout']});
  const tick=async(ms=100)=>act(async()=>{context.mock.timers.tick(ms)});
  try{
    await edit(stock.setup);
    assert.equal(output().props['data-shared'],true);
    await edit(setup(.22));await tick(25);
    await edit(setup(.21));await tick(25);
    await edit(setup(.20));await tick(25);
    assert.equal(queue.length,0);
    assert.equal(output().props['aria-busy'],true);
    await tick();
    assert.equal(queue.length,1);
    assert.equal(queue[0].record.setup.global.lineBias,.2);
    await edit(setup(.19));await tick();
    const latest=setup(.18);
    await edit(latest);await tick();
    assert.equal(queue.length,1);
    await act(async()=>{HeldWorker.owner.finish()});
    assert.equal(queue.length,1);
    assert.equal(queue[0].record.setup.global.lineBias,.18);
    assert.deepEqual(output().children,[String(stock.setup.global.lineBias)]);
    await act(async()=>{HeldWorker.owner.finish()});
    assert.equal(output().props['aria-busy'],false);
    assert.deepEqual(output().children,['0.18']);
    await edit(latest,structuredClone(latest));
    assert.equal(output().props['data-shared'],true);
    await edit(stock.setup);await tick();
    assert.equal(output().props['data-shared'],true);
    assert.equal(queue.length,0);
  }finally{
    liveQueue.close();
    if(ui)await act(async()=>ui!.unmount());
    context.mock.timers.reset();
    Object.assign(globalThis,{Worker:original});
  }
});
