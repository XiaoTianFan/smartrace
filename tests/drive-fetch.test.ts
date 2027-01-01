import {test} from 'node:test';
import assert from 'node:assert/strict';
import {driveAsset,primeLap,startedProbe,takeLap} from '../src/lib/driveFetch';
import {preloadDrive} from '../src/lib/drivePreload';

test('cold drive shares four downloads even with HTTP caching disabled',async t=>{
  const network:string[]=[];
  const original=globalThis.fetch;
  const local=Object.getOwnPropertyDescriptor(globalThis,'window');
  t.after(()=>{
    globalThis.fetch=original;
    if(local)Object.defineProperty(globalThis,'window',local);
    else Reflect.deleteProperty(globalThis,'window');
  });
  globalThis.fetch=async input=>{
    const url=String(input);
    network.push(url);
    const data=new Uint8Array(28);
    if(url.endsWith('.glb'))data.set([0x67,0x6c,0x54,0x46]);
    if(url.endsWith('.hdr'))data.set([0x23,0x3f]);
    return new Response(data);
  };
  Object.defineProperty(globalThis,'window',{value:{fetch:globalThis.fetch},configurable:true});
  const track='yas-marina-gp',car='aeroFormula';
  const lap='/drive/laps/yas-marina-gp.aeroFormula.forward.slp';
  preloadDrive('map',track,car,true);
  preloadDrive('drive',track,car,false);
  assert.deepEqual(network,[]);
  for(let i=0;i<2;i++){
    primeLap(lap);
    preloadDrive('drive',track,car,true);
  }
  const circuit='/drive/circuits/yas-marina-gp.glb',model='/drive/models/aeroFormula.glb',hdr='/drive/probe-dusk.hdr';
  const first=await driveAsset(circuit);
  assert.equal(await driveAsset(circuit),first);
  assert.equal(await driveAsset(hdr),await startedProbe(hdr));
  await driveAsset(model);
  assert.equal((await takeLap(lap).bytes).byteLength,28);
  assert.deepEqual(network,[lap,circuit,model,hdr]);

  // One-shot handoff: a later reader after a cache reset gets new bytes.
  await takeLap(lap).bytes;
  assert.equal(network.length,5);
  for(let i=0;i<4;i++)await driveAsset('/drive/circuits/test-'+i+'.glb');
  assert.notEqual(await driveAsset(circuit),first);
  assert.equal(network.length,10);
  assert.ok(startedProbe(hdr));
});

test('invalid models, failed transfers and stale lap requests cannot poison the next visit',async t=>{
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original});
  let count=0;
  const model='/drive/circuits/retry.glb';
  const abandoned='/drive/laps/unused.slp';
  let signal:AbortSignal|undefined;
  globalThis.fetch=async(input,options)=>{
    if(input===abandoned)signal=options?.signal??undefined;
    if(++count===1)return new Response('Offline',{status:503});
    if(count===2)return new Response('<html>Misrouted file</html>');
    const data=new Uint8Array(24);
    data.set([0x67,0x6c,0x54,0x46]);
    return new Response(data);
  };
  await assert.rejects(driveAsset(model),/HTTP 503/);
  await assert.rejects(driveAsset(model),/binary glTF/);
  assert.equal((await driveAsset(model)).byteLength,24);
  await assert.rejects(driveAsset('/drive/test.hdr'),/HDR/);
  assert.equal(startedProbe('/drive/test.hdr'),undefined);
  primeLap(abandoned);
  primeLap('/drive/laps/replacement.slp');
  assert.equal(signal?.aborted,true);
  const replacement=takeLap('/drive/laps/replacement.slp');
  assert.equal(replacement.controller.signal.aborted,false);
  assert.equal((await replacement.bytes).byteLength,24);
  assert.equal(count,6);
});
