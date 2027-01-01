/** Reconstruct the final validated spatial control polygons independently
 * of the speed solve. Export the half-metre centre and body paths for a
 * swept cross-section check. Optional arcs must match the exact stock hash. */
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {buildTrackGeometry,guideSetup} from '../src/model/engine';
import {vehicleProfiles} from '../src/model/vehicles';
import {setupFingerprint,type OptimizationCatalog} from '../src/model/optimizationCatalog';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {racingOffsets} from '../src/model/racingSpline';
import {reviewedTimeTrial,type TimeTrials} from '../src/lib/timeTrials';
import {validatedArc,type ArcCatalog} from '../src/lib/cornerArc';

const src:OptimizationCatalog=JSON.parse(readFileSync('src/data/optimized-setups.json','utf8'));
const catalogue:ArcCatalog=JSON.parse(readFileSync('src/data/corner-arcs.json','utf8'));
const times=process.argv.includes('--times');
const trials:TimeTrials=times?JSON.parse(readFileSync('src/data/time-options.json','utf8')):{};
const path=times?'qa/pace/time-bodies/':'qa/pace/bodies/';
mkdirSync(path,{recursive:true});
const partial=process.argv.includes('--partial');
const seen=new Set<string>();
const cases=[];
for(const track of tracks)for(const direction of ['forward','reverse'] as const){
  const reference=buildTrackGeometry(track,direction);
  const road=buildTrackGeometry(track,direction,{spacingM:.5});
  const label=track.id+'-'+direction;
  const n=road.samples.length;
  const control=new Float64Array(n*6);
  for(const [i,s] of road.samples.entries()){
    control.set([s.x,s.y,s.widthLeftM,s.widthRightM,s.normalX,s.normalY],6*i);
  }
  writeFileSync(path+label+'.f64',control);
  for(const car of vehicleProfiles){
    const record=optimizationRecordFor(track,car,direction,src);
    if(!record&&partial)continue;
    assert.ok(record);
    const setup=record.setup,base=setupFingerprint(setup);
    if(times&&!trials[base])continue;
    const arcs=catalogue[base]??[];
    if(arcs.length)seen.add(base);
    const left=road.samples.map(s=>s.widthLeftM-car.widthM/2-.25);
    const right=road.samples.map(s=>s.widthRightM-car.widthM/2-.25);
    const variants=times?[{turn:'time',setup:reviewedTimeTrial(record,trials)?.setup}]:[{turn:'default',setup},...arcs.map(a=>({
      turn:a.turn,setup:validatedArc(setup,a)
    }))];
    const pack=new Float64Array(n*variants.length);
    const fingerprints=variants.map((item,i)=>{
      const {turn,setup}=item;
      assert.ok(setup?.spline);
      assert.equal(setupFingerprint(setup),setupFingerprint(guideSetup(setup.spline)));
      const values=racingOffsets(setup.spline,reference,road,left,right,undefined,road,track.centerline);
      assert.ok(values.every((x,k)=>x<=left[k]&&x>=-right[k]),record.id+' '+turn);
      pack.set(values,n*i);
      return {turn,fit:setupFingerprint(setup)};
    });
    writeFileSync(path+label+'-'+car.id+'.f64',pack);
    cases.push({track:track.id,direction,car:car.id,n,width:car.widthM,length:track.lengthM,variants:fingerprints});
  }
}
if(!partial&&!times)assert.equal(seen.size,Object.keys(catalogue).length);
if(!partial)assert.equal(cases.length,times?Object.keys(trials).length:tracks.length*vehicleProfiles.length*2);
writeFileSync(path+'index.json',JSON.stringify(cases)+'\n');
console.log(cases.length,'cases',cases.reduce((s,q)=>s+q.variants.length,0),'body envelopes at 0.5 m');
