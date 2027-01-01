import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {PeriodicSpline,PeriodicPath} from '../src/model/periodicCurve';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,replayStride,type ReplayHeader} from '../src/lib/replayFile';
import {restoreColumns} from '../src/lib/replayCodec';

test('seeking a spline locally is identical to the full cyclic solve, including the closing interval',()=>{
  for(const n of [37,512,513,768,998,2069]){
    const stations=Array.from({length:n},(_,i)=>(i/n)**1.07);
    for(const points of [stations.map(p=>Math.sin(p*121+1.5)*Math.cos(p*34.2)),stations.map(()=>1)]){
      const all=new PeriodicSpline(stations,points);
      const lazy=new PeriodicSpline(stations,points,all.iterations);
      for(const i of [n-1,0,255,256,n-2,511,767,1].filter(j=>j<n)){
        for(const t of [0,.183,.64,1])assert.deepEqual(lazy.segment(i,t),all.segment(i,t));
      }
      assert.deepEqual(lazy.second,all.second);
    }
  }
});

test('every shipped replay records the original X, Y and height iteration counts',()=>{
  let count=0;
  for(const track of tracks)for(const vehicle of vehicleProfiles)for(const direction of ['forward','reverse'] as const){
    const record=optimizationRecordFor(track,vehicle,direction)!;
    const raw=gunzipSync(readFileSync('public'+replayPath(record)));
    const size=raw.readUInt32LE(4);
    const header:ReplayHeader=JSON.parse(raw.toString('utf8',8,8+size));
    const offset=8+Math.ceil(size/8)*8,n=header.count;
    const data=restoreColumns(raw.subarray(offset,offset+n*(replayStride-1)),raw.readUInt32BE(0));
    const points=Array.from({length:n},(_,i)=>({x:data[i],y:data[n+i],elevationM:data[2*n+i]}));
    const reference=new PeriodicPath(points);
    const {x,y,z}=reference;
    assert.deepEqual(header.curvePasses,[x.iterations,y.iterations,z.iterations],record.id);
    const replay=new PeriodicPath(points,undefined,header.curvePasses);
    for(const axis of ['x','y','z'] as const){
      const before=reference[axis].second,after=replay[axis].second;
      assert.ok(Buffer.from(before.buffer).equals(Buffer.from(after.buffer)),record.id+' '+axis);
    }
    count++;
  }
  assert.equal(count,222);
});
