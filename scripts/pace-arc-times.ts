/** Check the time cost of rounder corners at intermediate settings.
 * This pass never chooses the default, changes the car or uses a target
 * speed. A low loss at one corner can conceal a loss at the next. */
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import {simulateLap} from '../src/model/engine';
import {setupFingerprint,type OptimizationCatalog} from '../src/model/optimizationCatalog';
import {optimizationLapIsFeasible,optimizationResolutionIsStable} from '../src/model/optimizer';
import {packGuide,unpackGuide} from '../src/model/racingSpline';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {maxSlew,steeringLimit} from '../src/model/steeringLimits';
import type {LineSetup} from '../src/model/schema';
import {applyArc,type ArcCatalog,type ArcOption} from '../src/lib/cornerArc';

type Patch=Pick<ArcOption,'start'|'patch'>;
type Change=Patch&{turn:string;fraction:number};
type Trial={setup:LineSetup;changes:Change[];seed:'default'|'time';time:number};
const hash=createHash('sha256');
for(const file of ['scripts/pace-arc-times.ts','src/lib/cornerArc.ts','src/model/steeringLimits.ts',
  'src/model/engine.ts','src/model/vehicleDynamics.ts','src/model/optimizer.ts','src/model/optimizationValidation.ts']){
  hash.update(readFileSync(file));
}
const root=process.env.PACE_TIME_DIR||'qa/pace/arc-times/';
const read=<T>(p:string):T=>JSON.parse(readFileSync(p,'utf8'));
const {records}=read<OptimizationCatalog>('src/data/optimized-setups.json');
const arcs=read<ArcCatalog>('src/data/corner-arcs.json');
const args=process.argv.slice(2);
const select=args.filter(s=>!s.startsWith('--'));
const round=(s:number)=>Number(s.toFixed(6));
mkdirSync(root,{recursive:true});
for(const record of [...records].sort((a,b)=>Number(b.trackId==='spa-francorchamps-gp')-Number(a.trackId==='spa-francorchamps-gp'))){
  if(select.length&&!select.includes(record.id)&&!select.includes(record.trackId))continue;
  const track=tracks.find(t=>t.id===record.trackId)!;
  const car=vehicleProfiles.find(v=>v.id===record.vehicleId)!;
  const {setup,direction}=record;
  const stock=setupFingerprint(setup),options=arcs[stock]??[];
  const version=hash.copy().update(JSON.stringify([record,options])).digest('hex');
  const path=root+'/'+record.id.replaceAll('/','.')+'.json';
  if(args.includes('--reuse')&&existsSync(path)&&read<{version:string}>(path).version===version)continue;
  const baseline=simulateLap(track,car,setup);
  const alt=record.search.spatial?.fastest;
  assert.ok(Math.abs(baseline.lapTimeS-record.optimizedTimeS)<1e-7);
  const ref=alt?.lapTimeS??baseline.lapTimeS;
  const samples: {turn:string;fraction:number;deltaS:number|null}[]=[];
  const deltas:Change[]=[];
  const trials:Trial[]=[];
  const limit=steeringLimit(baseline);
  let attempts=0;
  function evaluate(seed:'default'|'time',changes:Change[]){
    const result=changes.reduce((guide,change)=>applyArc(guide,change),seed==='default'?setup:alt!.setup);
    let time=Infinity;
    attempts++;
    try{
      const lap=simulateLap(track,car,result);
      if(optimizationLapIsFeasible(lap)&&maxSlew(lap)<=limit)time=lap.lapTimeS;
    }catch(e){
      if(!(e instanceof Error&&/Racing spline does not (fit|follow)/.test(e.message)))throw e;
    }
    if(time<=ref-.005)trials.push({changes,seed,setup:result,time});
    return time;
  }
  const origin=unpackGuide(setup.spline!);
  for(const arc of options){
    const rounder=applyArc(setup,arc);
    assert.equal(setupFingerprint(rounder),arc.fit);
    const knots=unpackGuide(rounder.spline!);
    let best=baseline.lapTimeS-.0008;
    let choice:Change|undefined;
    for(const fraction of [.125,.375,.625,1]){
      if(fraction===1&&arc.delta>=0){
        samples.push({turn:arc.turn,fraction,deltaS:arc.delta});continue;
      }
      const control=Array.from({length:arc.patch.length/4},(_,i)=>{
        const j=(arc.start+i)%origin.length;
        return origin[j]+fraction*(knots[j]-origin[j]);
      });
      const change={turn:arc.turn,start:arc.start,patch:packGuide(track.id,direction,control).knots,fraction};
      const lap=evaluate('default',[change]);
      samples.push({turn:arc.turn,fraction,deltaS:Number.isFinite(lap)?round(lap-baseline.lapTimeS):null});
      if(lap<best){choice=change;best=lap;}
    }
    if(choice)deltas.push(choice);
  }
  // Only carry a patch onto an alternative when it is faster on the stock
  // car. Replacing its entire local span also retests the joins at both ends.
  for(const seed of (alt?['time','default']:['default']) as ('time'|'default')[]){
    let best=seed==='time'?ref:baseline.lapTimeS;
    let changes:Change[]=[];
    if(seed==='default'&&deltas.length<2)continue;
    for(const d of deltas){
      const candidate=[...changes,d];
      const time=evaluate(seed,candidate);
      if(time<best-.0005){best=time;changes=candidate;}
    }
  }
  let winner;
  if(trials.length){
    const original=alt?.setup??setup;
    const other=simulateLap(track,car,original,{spacingM:.5});
    const fine=simulateLap(track,car,original,{spacingM:.25});
    assert.equal(fine.samples.length,Math.ceil(4*track.lengthM));
    const compare=[ref,other.lapTimeS,fine.lapTimeS];
    const allowed=[limit,steeringLimit(other),steeringLimit(fine)];
    const visited=new Set<string>();
    for(const t of trials.sort((a,b)=>a.time-b.time)){
      const fit=setupFingerprint(t.setup);
      if(visited.has(fit))continue;
      visited.add(fit);
      const times:number[]=[],rates:number[]=[],clearances:number[]=[];
      for(const [i,spacingM] of [1,.5,.25].entries()){
        const lap=simulateLap(track,car,t.setup,{spacingM});
        if(!optimizationLapIsFeasible(lap)||compare[i]-lap.lapTimeS<.005)break;
        const check=auditTrajectory(track,car,lap,{spacingM}),rate=maxSlew(lap);
        if(!check.passed||check.minimumClearanceM<.25||rate>allowed[i])break;
        clearances.push(check.minimumClearanceM);
        times.push(lap.lapTimeS);rates.push(rate);
      }
      if(times.length!==3||!optimizationResolutionIsStable(times[0],times[1])||!optimizationResolutionIsStable(times[1],times[2]))continue;
      const savings=compare.map((v,i)=>v-times[i]);
      if(Math.max(...savings)-Math.min(...savings)>.015)continue;
      winner={seed:t.seed,changes:t.changes,fit,times:times.map(round),savings:savings.map(round),
        clearance:round(Math.min(...clearances)),rate:round(Math.max(...rates))};
      break;
    }
  }
  const result={version,id:record.id,stock,attempts,ref,samples,winner};
  writeFileSync(path+'.tmp',JSON.stringify(result)+'\n');
  renameSync(path+'.tmp',path);
  console.log(record.id,samples.length,attempts,winner?.savings??'');
}
