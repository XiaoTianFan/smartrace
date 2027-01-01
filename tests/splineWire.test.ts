import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brotliCompressSync,constants} from 'node:zlib';
import {packGuide} from '../src/model/racingSpline';
import {compressKnots,expandKnots,lazyCatalog,catalogByTrack} from '../src/lib/splineWire';
import {sessionFromHash,sessionToHash,validateSession} from '../src/lib/persistence';
import {trackDirectory,layoutSummary,prepareRoad} from '../src/lib/trackWire';
import {searchTracks} from '../src/lib/trackSearch';
import {readReplayLink,readReplayTarget,replayAddress} from '../src/lib/replayLink';
import {trackOptimizationFingerprint} from '../src/model/optimizationCatalog';
import {packCatalog,packSetups} from '../scripts/pack-catalog';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import {configurationFromVehicle} from '../src/model/vehicleConfiguration';
import {freshOptimizedStudy} from '../src/lib/optimizedDefaults';
import type {OptimizationCatalog} from '../src/model/optimizationCatalog';

test('opening a failed track switch in another tab keeps a configured car and rebuilds both baselines',()=>{
  const car=vehicleProfiles.find(v=>v.id==='touringRWD')!;
  const track=tracks.find(t=>t.id==='baku-gp')!;
  const config=configurationFromVehicle(car,'试车 #3 / 100%');
  config.parameters.massKg+=10;
  const target={trackId:track.id,vehicleId:car.id,vehicleConfiguration:config,activeDirection:'forward' as const};
  const link=new URL(replayAddress('https://example.com/?turn=T9#study=x',target,'map'));
  assert.ok(link.hash.startsWith('#vehicle='));
  assert.ok(!link.search.includes('massKg'));
  assert.deepEqual(readReplayLink(tracks,link)?.session,freshOptimizedStudy(track,car,config));
  assert.equal(readReplayTarget(tracks,{search:link.search,hash:'#vehicle=%22%'}),undefined);
  assert.equal(readReplayTarget(tracks,{search:link.search,hash:'#vehicle='+'x'.repeat(8192)}),undefined);
  link.searchParams.set('car','aeroFormula');
  assert.equal(readReplayTarget(tracks,link),undefined);
});

test('spline compression is exact across block boundaries and large alternating controls',()=>{
  let seed=202630;
  for(const n of [8,9,15,16,17,250,935,1545,4096]){
    for(const values of [
      Array.from({length:n},()=>0),
      Array.from({length:n},(_,i)=>i%2===0?-13:13),
      Array.from({length:n},(_,i)=>5.29*Math.sin(i/15)),
      Array.from({length:n},()=>26*((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32)-13),
    ]){
      const {knots}=packGuide('course','forward',values);
      const encoded=compressKnots(knots);
      assert.equal(expandKnots(encoded),knots);
      assert.throws(()=>expandKnots(encoded.slice(0,-3)));
      assert.throws(()=>expandKnots(encoded+'AAAA'));
    }
  }
  for(const invalid of ['','AA','_wE','____','0'.repeat(20_000)])assert.throws(()=>expandKnots(invalid));
});

test('the production transport checks and restores the complete catalog losslessly',()=>{
  const path='src/data/optimized-setups.json';
  const source=JSON.parse(readFileSync(path,'utf8')) as OptimizationCatalog;
  const plain=JSON.stringify(source);
  const packed=packSetups(source);
  const restored=lazyCatalog(JSON.parse(packed));
  assert.ok(Object.getOwnPropertyDescriptor(restored.records[0].setup.spline!,'knots')?.get);
  assert.deepEqual(structuredClone(restored.records[0]),source.records[0]);
  assert.equal(JSON.stringify(restored),plain);
  const bytes=(text:string)=>brotliCompressSync(text,{params:{[constants.BROTLI_PARAM_QUALITY]:5}}).byteLength;
  const a=bytes(plain),b=bytes(packed);
  assert.ok(b<.88*a);
  console.log(source.records.length,'records, Brotli 5',a,'→',b);
});

test('self-contained browser links deduplicate guides without changing either direction or saved study',()=>{
  const track=tracks.find(t=>t.id==='yas-marina-gp')!;
  const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const session=freshOptimizedStudy(track,car);
  session.setupsByDirection.forward.candidate.corners.T6={straightBias:-.15,entryWidth:-.07};
  const expected=validateSession(session,tracks,vehicleProfiles);
  const raw=JSON.stringify(session);
  const v1='#study='+Buffer.from(JSON.stringify(expected)).toString('base64url');
  const hash=sessionToHash(session);
  assert.equal(JSON.stringify(session),raw);
  const copied=new URL(replayAddress('https://example.com/?track=suzuka-gp&view=driver&panel=pace&turn=T9&at=2450#old',session,'map',hash));
  assert.deepEqual(Object.fromEntries(copied.searchParams),{track:track.id,car:car.id,dir:'forward',view:'map'});
  assert.deepEqual(sessionFromHash(copied.hash,tracks,vehicleProfiles),expected);
  copied.hash='';
  assert.equal(readReplayTarget(tracks,copied)?.track.id,track.id);
  assert.equal(hash.split('.').length,4);
  assert.ok(hash.length<.56*v1.length);
  assert.deepEqual(sessionFromHash(hash,tracks,vehicleProfiles),expected);
  assert.deepEqual(sessionFromHash(v1,tracks,vehicleProfiles),expected);
  assert.equal(sessionFromHash(hash+'.xxx',tracks,vehicleProfiles),null);
  assert.equal(sessionFromHash(hash.slice(0,-10),tracks,vehicleProfiles),null);
  console.log('Shared study',v1.length,'→',hash.length,'characters');
});

test('layout pages are atomic, cached and lossless across all six stock studies',async()=>{
  const plain=JSON.parse(readFileSync('src/data/optimized-setups.json','utf8')) as OptimizationCatalog;
  const {records,...header}=JSON.parse(packSetups(plain)) as OptimizationCatalog;
  const count=new Map<string,number>();
  const pages=Object.fromEntries(tracks.map(t=>[t.id,async()=>{
    count.set(t.id,(count.get(t.id)??0)+1);
    return {default:records.filter(r=>r.trackId===t.id)};
  }]));
  const shipped=catalogByTrack(header,pages);
  assert.equal(shipped.records.length,0);
  for(const track of tracks){
    const id=track.id;
    const p=shipped.prepare!(id);
    assert.equal(shipped.ready!(id),false);
    assert.equal(shipped.prepare!(id),p);
    assert.equal(await p,true);
    assert.ok(shipped.ready!(id));
    assert.equal(shipped.prepare!(id),undefined);
    assert.equal(count.get(id),1);
    assert.equal(shipped.records.length,count.size*6);
    assert.deepEqual(shipped.records.filter(r=>r.trackId===id),plain.records.filter(r=>r.trackId===id));
    for(const car of vehicleProfiles){
      const current=freshOptimizedStudy(track,car,undefined,shipped);
      assert.deepEqual(current,freshOptimizedStudy(track,car,undefined,plain));
    }
  }
});

test('a missing or damaged page leaves the current study intact',async()=>{
  const plain=JSON.parse(readFileSync('src/data/optimized-setups.json','utf8')) as OptimizationCatalog;
  const {records,...header}=JSON.parse(packSetups(plain)) as OptimizationCatalog;
  const id=records[0].trackId;
  const partial=records.filter(r=>r.trackId===id).slice(0,5);
  const shipped=catalogByTrack(header,{
    [id]:async()=>({default:partial}),
    mixed:async()=>({default:records}),
    offline:async()=>{throw Error('Connection lost');},
  });
  for(const k of [id,'mixed','offline','toString']){
    const p=shipped.prepare!(k);
    assert.equal(await p,false);
    assert.equal(shipped.prepare!(k),p);
    assert.equal(shipped.ready!(k),false);
    assert.equal(shipped.records.length,0);
  }
});

test('a failed switch can be retried without racing another request or accepting a missing car',async()=>{
  const source=JSON.parse(readFileSync('src/data/optimized-setups.json','utf8')) as OptimizationCatalog;
  const {records,...header}=JSON.parse(packSetups(source)) as OptimizationCatalog;
  const id=records[0].trackId,good=records.filter(r=>r.trackId===id);
  const missing=good.filter(r=>r.vehicleId!==good[0].vehicleId);
  let calls=0;
  const routed=catalogByTrack(header,{[id]:async()=>{
    calls++;
    if(calls===1)throw Error('Offline');
    return {default:calls===2?missing:good};
  }});
  const first=routed.prepare!(id);
  assert.equal(first,routed.prepare!(id,true));
  assert.equal(await first,false);
  assert.equal(first,routed.prepare!(id));
  assert.equal(await routed.prepare!(id,true),false);
  assert.equal(routed.records.length,0);
  const retry=routed.prepare!(id,true);
  assert.equal(retry,routed.prepare!(id,true));
  assert.equal(await retry,true);
  assert.equal(calls,3);
  assert.equal(routed.records.length,good.length);
  assert.equal(routed.prepare!(id,true),undefined);
});

test('a download publishes its matching coordinates and six setups together even after a failed retry',async()=>{
  const original=JSON.parse(readFileSync('src/data/optimized-setups.json','utf8')) as OptimizationCatalog;
  const {records,...header}=JSON.parse(packSetups(original)) as OptimizationCatalog;
  const [a,b]=tracks.filter(t=>t.id.startsWith('yas-marina-gp'));
  const summaries=[a,b].map(layoutSummary);
  const directory=trackDirectory(summaries);
  const [good,wrong]=packCatalog([a,b]);
  const setups=records.filter(r=>r.trackId===a.id);
  let attempt=0;
  const routed=catalogByTrack(header,{[a.id]:async()=>{
    ++attempt;
    return {default:setups,road:attempt===1?wrong:attempt===2?{id:a.id,centerline:[]}:good};
  }},directory);
  assert.equal(await routed.prepare!(a.id),false);
  assert.equal(await routed.prepare!(a.id,true),false);
  assert.equal(routed.records.length,0);
  assert.throws(()=>directory[0].centerline,/Load the road/);
  assert.equal(await routed.prepare!(a.id,true),true);
  assert.deepEqual(directory[0],a);
  assert.equal(trackOptimizationFingerprint(directory[0]),trackOptimizationFingerprint(a));
  assert.deepEqual(routed.records,original.records.filter(r=>r.trackId===a.id));
  assert.throws(()=>directory[1].centerline,/Load the road/);
});

test('the compact picker retains search, links and corner identity until a validated layout is installed',()=>{
  const packed=packCatalog(tracks);
  const cards=trackDirectory(packed.map(layoutSummary));
  const link=readReplayTarget(cards,{search:'?track=suzuka-gp&car=aeroFormula&turn=T9',hash:''})!;
  const item=searchTracks(cards,'Japanese Grand Prix')[0];
  assert.equal(item,link.track);
  assert.equal(item.corners.find(c=>c.id==='T9')?.apexU,undefined);
  assert.ok(cards.every(t=>!Reflect.has(t,'sources')&&!Reflect.has(t,'modelNotes')));
  const course=packed.find(t=>t.id===item.id)!;
  const bad={...course,corners:course.corners.slice(1)};
  assert.throws(()=>prepareRoad(cards,item.id,bad),/match the directory/);
  assert.throws(()=>item.centerline,/Load the road/);
  for(const [i,road] of packed.entries()){
    assert.ok(!Array.isArray(road.centerline),road.id+' unexpectedly needs a full coordinate table');
    const install=prepareRoad(cards,road.id,road);
    assert.throws(()=>cards[i].centerline,/Load the road/);
    install();
    assert.deepEqual(cards[i],tracks[i],road.id);
    assert.equal(trackOptimizationFingerprint(cards[i]),trackOptimizationFingerprint(tracks[i]));
  }
  assert.equal(searchTracks(cards,'日本 大奖赛')[0],item);
  assert.ok(item.corners.find(c=>c.id==='T9')!.apexU>0);
  assert.equal(link.track.sources,course.sources);
});

test('case-insensitive links resolve the original lettered bends and straight IDs',()=>{
  for(const id of ['hungaroring-gp','madrid-gp']){
    const track=tracks.find(row=>row.id===id)!;
    const extra=track.corners.filter(c=>/a$/i.test(c.id));
    assert.equal(extra.length,2);
    for(const c of extra)for(const arg of ['turn','after']){
      const query={hash:'',search:'?track='+id+'&panel=pace&'+arg+'='+c.id.toUpperCase()};
      assert.equal(readReplayLink(tracks,query)?.paceSection,(arg==='after'?'after-':'')+c.id);
    }
  }
});
