import test from 'node:test';
import assert from 'node:assert/strict';
import { tracks } from '../src/data';
import { createElevationProfileTemplate, type ElevationProfile } from '../src/model';
import {trackDirectory,prepareRoad} from '../src/lib/trackWire';
import {elevationDirectory} from '../src/lib/elevationPersistence';
import { loadElevationProfiles, saveElevationProfiles, tracksWithElevation } from '../src/lib/elevationPersistence';

function profileFor(index:number):ElevationProfile {
  const profile=createElevationProfileTemplate(tracks[index]);
  profile.metadata.registration={method:'manual-stations',verified:true,notes:'Synthetic unit-test profile; not measured track data.'};
  profile.metadata.datum={type:'local',name:'Test datum'};
  profile.samples=Array.from({length:32},(_,i)=>({u:i/32,elevationM:3*Math.sin(i/32*2*Math.PI)}));
  profile.sources=[{id:'test-fixture',title:'Synthetic test fixture',url:'https://example.test/fixture',accessed:'2026-11-16',supports:['elevation']}];
  return profile;
}

test('imported height profiles persist independently by layout and ignore an invalid saved neighbor',()=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let saved='{}';
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>saved,setItem:(_key:string,value:string)=>{saved=value;}}});
  try{
    const profile=profileFor(0);
    assert.equal(saveElevationProfiles({[tracks[0].id]:profile}),true);
    const raw=JSON.parse(saved);raw[tracks[1].id]={...profile,trackId:tracks[1].id,canonicalLengthM:0};saved=JSON.stringify(raw);
    const restored=loadElevationProfiles(tracks);
    assert.deepEqual(Object.keys(restored),[tracks[0].id]);
    const applied=tracksWithElevation(tracks,restored);
    assert.equal(applied[0].quality.elevation,'estimated');
    assert.equal(applied[1],tracks[1]);
    assert.equal(tracks[0].quality.elevation,'flat-assumption');
    assert.equal(saveElevationProfiles({}),true);
    assert.deepEqual(loadElevationProfiles(tracks),{});
  } finally {if(before)Object.defineProperty(globalThis,'localStorage',before);else Reflect.deleteProperty(globalThis,'localStorage');}
});

test('unavailable browser storage fails softly and reports an unsaved profile',()=>{
  const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('storage unavailable');}});
  try{assert.deepEqual(loadElevationProfiles(tracks),{});assert.equal(saveElevationProfiles({}),false);}
  finally{if(before)Object.defineProperty(globalThis,'localStorage',before);else Reflect.deleteProperty(globalThis,'localStorage');}
});

test('two saved elevation imports wait for their own road before applying any heights',()=>{
  const selected=tracks.slice(0,3);
  const dir=trackDirectory(selected.map(({centerline,elevationProfile,...meta})=>meta));
  const first=selected[0],second=selected[1];
  const profiles={[first.id]:profileFor(0),[second.id]:profileFor(1)};
  const resolve=elevationDirectory(dir,profiles);
  assert.throws(()=>dir[0].centerline,/Load the road/);
  prepareRoad(dir,first.id,first)();
  const a=resolve(first.id);
  assert.deepEqual(a[0],tracksWithElevation(selected,profiles)[0]);
  assert.equal(a,resolve(first.id));
  assert.throws(()=>dir[1].centerline,/Load the road/);
  prepareRoad(dir,second.id,second)();
  assert.deepEqual(resolve(second.id)[1],tracksWithElevation(selected,profiles)[1]);
  assert.deepEqual(dir.slice(0,2),selected.slice(0,2));
  assert.throws(()=>dir[2].centerline,/Load the road/);
});
