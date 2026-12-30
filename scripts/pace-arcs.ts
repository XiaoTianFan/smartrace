/** Corner-radius experiments are separate from the time search. Keep a
 * locally rounder bend only when it produces a meaningful gain in minimum
 * speed in two full simulations and a small whole-lap time difference. */
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {tracks} from '../src/data';
import {applyArc,cornerMinimum,validatedArc,type ArcOption,type ArcCatalog} from '../src/lib/cornerArc';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {simulateLap} from '../src/model/engine';
import {packGuide} from '../src/model/racingSpline';
import {vehicleProfiles} from '../src/model/vehicles';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {optimizationLapIsFeasible,optimizationResolutionIsStable} from '../src/model/optimizer';
import {setupFingerprint,type OptimizationCatalog,type OptimizationCatalogRecord} from '../src/model/optimizationCatalog';
import {maxSlew,steeringLimit} from '../src/model/steeringLimits';
import type {LapResult} from '../src/model/schema';

const cli=process.argv.slice(2);
const root='qa/pace/arcs/';
const read=<T>(file:string):T=>JSON.parse(readFileSync(file,'utf8'));
const source=read<OptimizationCatalog>(resolve(process.env.PACE_CATALOG||'src/data/optimized-setups.json'));
const report=cli.includes('--report'),reuse=cli.includes('--reuse');
const subset=cli.filter(v=>!v.startsWith('--'));
const [part,total]=(cli.find(x=>x.startsWith('--part='))?.slice(7)||'1/1').split('/').map(Number);
assert.ok(part>=1&&part<=total);
const csv=['track,car,direction,turn,priorRadius,trialRadius,status,before,after,deltaS,denseBefore,denseAfter,denseDeltaS,clearanceM,peakWheelRate,fit'];
const entries:ArcCatalog={};
const round=(x:number)=>+x.toFixed(5);
interface Proposal{turn:string;start:number;controls:number[];priorRadius:number;trialRadius:number}
// Simulation, audit, proposal or steering changes invalidate old alternatives
// even if the stock line happens to retain exactly the same control polygon.
const validation=createHash('sha256');
for(const file of ['scripts/pace-arcs.ts','src/model/steeringLimits.ts','src/model/lineSeries.ts','src/lib/cornerArc.ts']){
  validation.update(readFileSync(file,'utf8').replace(/\r\n/g,'\n'));
}
interface Result{base:string;lines:ArcOption[];rows:string[]}

function assess(record:OptimizationCatalogRecord,input:string):Result{
  const {trackId,vehicleId,direction,setup}=record;
  const track=tracks.find(x=>x.id===trackId)!;
  const car=vehicleProfiles.find(x=>x.id===vehicleId)!;
  assert.equal(optimizationRecordFor(track,car,direction,source),record);
  const {source:knots,proposals}=read<{source:string;proposals:Proposal[]}>(input);
  assert.equal(knots,setup.spline!.knots);
  const base=simulateLap(track,car,setup);
  assert.ok(Math.abs(base.lapTimeS-record.optimizedTimeS)<1e-7);
  let denseBase:LapResult|undefined;
  const slew=steeringLimit(base);
  const lines:ArcOption[]=[],rows:string[]=[];
  for(const {turn,start,controls,priorRadius,trialRadius} of proposals){
    const original=cornerMinimum(base,turn,track.lengthM);
    const patch=packGuide(trackId,direction,controls).knots;
    const changed=applyArc(setup,{start,patch});
    const values:(string|number)[]=[round(original)];
    const run=()=>{
      const lap=simulateLap(track,car,changed);
      const after=cornerMinimum(lap,turn,track.lengthM);
      const delta=lap.lapTimeS-base.lapTimeS;
      values.push(round(after),round(delta));
      if(after-original<2)return 'small';
      if(Math.abs(delta)>Math.min(1,base.lapTimeS*.0075))return 'time';
      if(!optimizationLapIsFeasible(lap))return 'limits';
      const rate=maxSlew(lap);
      if(rate>slew)return 'steering';
      const check=auditTrajectory(track,car,lap);
      if(!check.passed||check.minimumClearanceM<.25)return 'clearance';
      denseBase??=simulateLap(track,car,setup,{spacingM:.5});
      assert.ok(Math.abs(denseBase.lapTimeS-record.validation.optimizedTimeS)<1e-7);
      const dense=simulateLap(track,car,changed,{spacingM:.5});
      const a=cornerMinimum(denseBase,turn,track.lengthM),b=cornerMinimum(dense,turn,track.lengthM);
      const dt=dense.lapTimeS-denseBase.lapTimeS;
      const proof=auditTrajectory(track,car,dense,{spacingM:.5});
      const margin=Math.min(proof.minimumClearanceM,check.minimumClearanceM);
      values.push(round(a),round(b),round(dt),round(margin),round(rate));
      if(maxSlew(dense)>steeringLimit(denseBase))return 'steering';
      if(!(optimizationLapIsFeasible(dense)&&margin>=.25&&proof.passed))return 'dense';
      if(b-a<1.5||Math.abs(dt-delta)>.08||!optimizationResolutionIsStable(lap.lapTimeS,dense.lapTimeS))return 'resolution';
      const fit=setupFingerprint(changed);
      lines.push({turn,start,patch,before:round(original),after:round(after),delta:round(delta),fit});
      values.push(fit);
      return 'verified';
    };
    let status:string;
    try {status=run();}
    catch(e){
      if(!(e instanceof Error&&/Racing spline does not (fit|follow)/.test(e.message)))throw e;
      status='road';
    }
    rows.push([trackId,vehicleId,direction,turn,round(priorRadius),round(trialRadius),status,
      ...values,...Array(9-values.length).fill('')].join(','));
  }
  return {base:setupFingerprint(setup),lines,rows};
}

for(const [i,r] of source.records.entries()){
  if(!report&&(i%total!==part-1||subset.length&&!subset.includes(r.id)))continue;
  const name=root+[r.trackId,r.direction,r.vehicleId].join('-');
  const file=name+'-tested.json';
  const inputs=validation.copy().update(readFileSync(name+'.json'))
    .update(JSON.stringify([r.trackFingerprint,r.vehicleFingerprint,r.search.spatial?.authoringId,r.optimizedTimeS,
      r.validation.optimizedTimeS,setupFingerprint(r.setup)])).digest('hex');
  if(report||reuse&&existsSync(file)){
    const data=read<Result&{inputs:string}>(file);
    if(report){
      assert.equal(data.inputs,inputs,'Stale arc simulations for '+r.id);
      assert.equal(data.base,setupFingerprint(r.setup));
      if(data.lines.length)entries[data.base]=data.lines;
      for(const option of data.lines)assert.ok(validatedArc(r.setup,option));
      csv.push(...data.rows);
    }
    if(data.inputs===inputs)continue;
  }
  const data={...assess(r,name+'.json'),inputs};
  writeFileSync(file,JSON.stringify(data)+'\n');
  console.log(r.id,data.lines.length,'of',data.rows.length);
}
if(report){
  assert.equal(source.records.length,tracks.length*vehicleProfiles.length*2);
  writeFileSync('src/data/corner-arcs.json',JSON.stringify(entries)+'\n');
  writeFileSync('docs/pace/corner-arcs.csv',csv.join('\n')+'\n');
  console.log(Object.keys(entries).length,'combinations',Object.values(entries).flat().length,'verified lines');
}
