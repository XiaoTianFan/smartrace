/** Screen physically plausible Formula configurations in the shipping
 * engine. Every fit is on the stock geometry. No target trace enters here. */
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import {simulateLap} from '../src/model/engine';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {optimizationLapIsFeasible} from '../src/model/optimizer';
import type {VehicleProfile} from '../src/model/schema';

const dir=(process.env.PACE_STUDY_DIR??'qa/pace/formula')+'/';
mkdirSync(dir,{recursive:true});
type Study={layouts:string[];cars:Partial<VehicleProfile>[]};
const {layouts,cars}=JSON.parse(readFileSync(dir+'plan.json','utf8')) as Study;
const base=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const keep=process.argv.slice(2);
for(const id of layouts){
  if(keep.length&&!keep.includes(id))continue;
  const track=tracks.find(t=>t.id===id)!;
  const record=optimizationRecordFor(track,base,'forward')!;
  assert.ok(record);
  const n=Math.ceil(track.lengthM/5);
  const width=2+n*3;
  const key=createHash('sha256').update(JSON.stringify([record.id,record.setup,record.optimizedTimeS,
    base,cars,n,record.trackFingerprint,record.vehicleFingerprint])).update(readFileSync('scripts/pace-formula-study.ts')).digest('hex');
  const name=dir+id;
  if(existsSync(name+'.json')&&existsSync(name+'.f32')&&
      JSON.parse(readFileSync(name+'.json','utf8')).key===key){console.log(id,'reused');continue;}
  const output=new Float32Array(width*cars.length);
  let length=0,invalid=0;
  for(const [i,params] of cars.entries()){
    const lap=simulateLap(track,{...base,...params},record.setup);
    if(!i){
      assert.ok(Math.abs(lap.lapTimeS-record.optimizedTimeS)<1e-7);
      length=lap.pathLengthM;
    }
    const start=i*width;
    if(!optimizationLapIsFeasible(lap)){
      assert.notEqual(i,0);
      output.fill(NaN,start,start+width);invalid++;continue;
    }
    assert.ok(Math.abs(lap.pathLengthM-length)<1e-6,'Path moved in '+id);
    output[start]=lap.lapTimeS;output[start+1]=lap.maxSpeedKph;
    // Match compare.py using spatial linear interpolation at 5 m intervals.
    const rows=lap.samples,m=rows.length;
    for(let j=0;j<n;j++){
      const k=5*j*m/track.lengthM,lo=Math.floor(k),u=k-lo;
      const a=rows[lo],b=rows[(lo+1)%m];
      const first=start+2+3*j;
      output[first]=a.speedKph+u*(b.speedKph-a.speedKph);
      output[first+1]=a.throttlePct+u*(b.throttlePct-a.throttlePct);
      output[first+2]=a.brakePct+u*(b.brakePct-a.brakePct);
    }
    if(i%100===0)console.log(id,i,'of',cars.length);
  }
  writeFileSync(name+'.tmp',output);
  renameSync(name+'.tmp',name+'.f32');
  writeFileSync(name+'.json',JSON.stringify({key,n,length,cars:cars.length,invalid}));
  console.log(id,cars.length,'trials',invalid,'infeasible');
}
