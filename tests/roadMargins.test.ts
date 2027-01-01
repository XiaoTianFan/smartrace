import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tracks} from '../src/data';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {reviewedTimeTrial,type TimeTrials} from '../src/lib/timeTrials';
import {validatedArc,type ArcCatalog} from '../src/lib/cornerArc';
import {setupFingerprint} from '../src/model/optimizationCatalog';
import type {LineSetup} from '../src/model/schema';
import {vehicleProfiles} from '../src/model/vehicles';

test('the road-edge report certifies each published default, time variant and corner option on both grids',()=>{
  const raw=readFileSync('docs/pace/season26/edge-clearance.csv','utf8').trim().split(/\r?\n/);
  const rows=new Map<string,string>();
  const fields=raw.shift()!.split(',');
  for(const line of raw){
    const data=line.split(',');
    assert.equal(data.length,fields.length);
    const row=Object.fromEntries(fields.map((f,i)=>[f,data[i]]));
    const key=[row.layout,row.car,row.direction,row.version,row.spacingM].join('/');
    assert(!rows.has(key),'Repeated margin check '+key);
    assert.equal(row.passed,'1',key);
    assert.ok(+row.boundM>=.25&&+row.sampledClearanceM>=+row.boundM&&
      +row.vertexClearanceM>=+row.sampledClearanceM,key);
    const track=tracks.find(t=>t.id===row.layout)!;
    assert.equal(+row.vertices,track.centerline.length,key);
    assert.ok(+row.pieces>=Math.round(track.lengthM/+row.spacingM),key);
    rows.set(key,row.fit);
  }
  const arcs:ArcCatalog=JSON.parse(readFileSync('src/data/corner-arcs.json','utf8'));
  const times:TimeTrials=JSON.parse(readFileSync('src/data/time-options.json','utf8'));
  for(const track of tracks)for(const car of vehicleProfiles)for(const dir of ['forward','reverse'] as const){
    const record=optimizationRecordFor(track,car,dir)!;
    const check=(setup:LineSetup,version:string)=>{
      for(const step of [1,.5]){
        const spacing=track.lengthM/Math.ceil(track.lengthM/step);
        const key=[track.id,car.id,dir,version,spacing.toFixed(9)].join('/');
        assert.equal(rows.get(key),setupFingerprint(setup),key);
        rows.delete(key);
      }
    };
    check(record.setup,'default');
    const fast=record.search.spatial?.fastest;
    if(fast)check(fast.setup,'time');
    const best=reviewedTimeTrial(record,times);
    if(best)check(best.setup,'reviewed');
    for(const arc of arcs[setupFingerprint(record.setup)]??[]){
      const setup=validatedArc(record.setup,arc);
      assert.ok(setup);
      check(setup,'arc-'+arc.turn);
    }
  }
  assert.equal(rows.size,0,'Old trajectory checks in report');
});
