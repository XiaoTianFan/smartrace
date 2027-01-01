import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {tracks} from '../src/data';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {vehicleProfiles} from '../src/model/vehicles';
import {readReplayLink} from '../src/lib/replayLink';
import {sectionAt} from '../src/lib/section';
import {buildTrackGeometry} from '../src/model/engine';

const road=(id:string)=>tracks.find(t=>t.id===id)!;
const near=(a:number,b:number,tol=1e-5)=>assert.ok(Math.abs(a-b)<=tol,`${a} and ${b}`);

test('the banked and flatter parts of Hugenholtz have the correct signs and drawn scale',()=>{
  const track=road('zandvoort-gp');
  const s=buildTrackGeometry(track,'forward').samples[850];
  const r=buildTrackGeometry(track,'reverse').samples[track.lengthM-850];
  const f=sectionAt(s,-4.8),b=sectionAt(r,4.8);
  assert.ok(f.left.angle<3&&f.left.angle>0);
  assert.ok(f.right.angle>17.9&&f.right.angle<=19.1);
  assert.ok(f.line.angle>15&&f.line.angle<18);
  assert.ok(f.right.height-f.left.height>2);
  near(f.line.angle,-b.line.angle);
  near(f.left.angle,-b.right.angle);
  near(f.line.height,b.line.height);
  near(f.x(f.line.u)+b.x(b.line.u),432);
  near(f.x(f.right.u)-f.x(f.left.u),396);
  near(f.y(f.left.height)-f.y(f.right.height),f.scale*(f.right.height-f.left.height));
  assert.ok(f.x(f.line.u)>216&&f.y(f.left.height)>f.y(f.right.height));
  const chicane=sectionAt(buildTrackGeometry(track,'forward').samples[3200],0);
  assert.ok(chicane.line.angle>4.9&&chicane.line.angle<6.2);
  near(chicane.line.angle,chicane.left.angle);
  near(chicane.line.angle,chicane.right.angle);
});

test('asymmetric edge limits and wheel position use the same track datum',()=>{
  const point=buildTrackGeometry(road('bahrain-gp'),'forward').samples[740];
  const s=sectionAt(point,1);
  assert.ok(point.widthLeftM>point.widthRightM);
  near(s.x(point.widthLeftM),18);
  near(s.x(-point.widthRightM),414);
  assert.ok(s.x(0)>216);
  near(s.x(0)-s.x(s.line.u),s.scale);
  near(s.line.angle,s.left.angle);
  near(s.line.angle,s.right.angle);
});

test('half-metre and one-metre source grids are identified as estimates in the export',()=>{
  for(const [id,spacing] of Object.entries({miami:1,monaco:.5,imola:.5,interlagos:4,zandvoort:.5,barcelona:.5,montreal:1})){
    const track=road(id+'-gp');
    assert.equal(track.quality.elevation,'estimated');
    assert.equal(track.quality.banking,'estimated');
    const z=track.elevationProfile!;
    assert.equal(z.metadata.resolutionM,spacing);
    assert.ok(z.sources.some(s=>s.id.includes('-terrain')&&s.supports.includes('elevation')));
    assert.equal(z.sources.some(s=>s.id.endsWith('-height')),['miami','monaco'].includes(id));
  }
});

test('a cross-section link selects a station in the chosen direction without opening the timing panel',()=>{
  const param='?track=zandvoort-gp&car=touringRWD&dir=reverse&panel=surface&at=3409&turn=T3';
  const link=readReplayLink(tracks,{search:param,hash:''})!;
  assert.equal(link.surface,true);
  assert.equal(link.paceTarget,undefined);
  assert.equal(link.paceSection,undefined);
  assert.equal(link.session.activeDirection,'reverse');
  assert.equal(link.progress,3409/4259);
  assert.equal(readReplayLink(tracks,{search:param,hash:'#existing'}),undefined);
});

test('every published cross-section matches the 3D stock lap and live banking display',()=>{
  const input=readFileSync('docs/pace/season26/cross-sections.csv','utf8').trim().split(/\r?\n/).slice(1);
  const rows=new Map<string,string[]>();
  for(const line of input){
    const [layout,direction,car,turn,...values]=line.split(',');
    const key=[layout,direction,car,turn].join('/');
    assert(!rows.has(key));
    rows.set(key,values);
  }
  const layouts:{id:string}[]=JSON.parse(readFileSync('src/data/tracks-season26.json','utf8'));
  for(const {id} of layouts)for(const direction of ['forward','reverse'] as const){
    const track=road(id);
    const {samples,corners}=buildTrackGeometry(track,direction);
    for(const vehicle of vehicleProfiles){
      const record=optimizationRecordFor(track,vehicle,direction)!;
      const bytes=Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer;
      const {lap}=unpackReplay(bytes,track,vehicle,record);
      for(const turn of [...corners.map(c=>c.id),'peak']){
        const key=[id,direction,vehicle.id,turn].join('/');
        const data=rows.get(key);
        assert.ok(data,key);
        rows.delete(key);
        const [station,width,rise,left,right,offset,bank,speed]=data.map(Number);
        const sample=lap.samples[station];
        near(sample.trackSM,station);
        const section=sectionAt(samples[station],sample.lineOffsetM);
        const expected=[section.width,section.right.height-section.left.height,
          section.left.angle,section.right.angle,sample.lineOffsetM,section.line.angle];
        [width,rise,left,right,offset,bank].forEach((x,i)=>near(x,expected[i],.000501));
        near(speed,sample.speedKph,.005001);
        const q=new URL(data[8]).searchParams;
        assert.deepEqual(['track','dir','car','at','panel'].map(k=>q.get(k)),[id,direction,vehicle.id,String(station),'surface']);
      }
    }
  }
  assert.equal(rows.size,0);
});
