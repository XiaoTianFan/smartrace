/** Exercise the same point edit as the browser. Request a complete change
 * of side on the longest link of each line and move the slowest point to mid-track. Two named guide examples also
 * exercise a late exit and a straight that crosses the start/finish seam. */
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {placementLimits,placeLine,suggestedReach} from '../src/lib/placeLine';
import {roadPosition} from '../src/lib/roadPosition';
import {simulateLap} from '../src/model/engine';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {optimizationLapIsFeasible,optimizationResolutionIsStable} from '../src/model/optimizer';
import type {OptimizationCatalog} from '../src/model/optimizationCatalog';
import {vehicleProfiles} from '../src/model/vehicles';

import {maxSlew,steeringLimit} from '../src/model/steeringLimits';

const source:OptimizationCatalog=JSON.parse(readFileSync(process.env.PACE_CATALOG||'src/data/optimized-setups.json','utf8'));
const ids=process.argv.slice(2);
const rows=['layout,car,direction,trial,stationM,fromM,targetM,reachM,actualM,errorM,beforeKph,afterKph,deltaS,denseDeltaS,clearanceM,grip,wheelRate,limit,passed'];
for(const r of source.records){
  if(ids.length&&!ids.includes(r.id)&&!ids.includes(r.trackId))continue;
  const track=tracks.find(t=>t.id===r.trackId)!;
  const car=vehicleProfiles.find(c=>c.id===r.vehicleId)!;
  const base=simulateLap(track,car,r.setup);
  assert.ok(Math.abs(base.lapTimeS-r.optimizedTimeS)<1e-7);
  const road=roadPosition(base)!;
  const {length}=road;
  const gaps=base.corners.map((c,i,corners)=>{
    const gap=(corners[(i+1)%corners.length].startM-c.endM+length)%length;
    return {gap,m:(c.endM+gap*.62)%length};
  });
  const trials:[string,number,number?][]=[['across',Math.round(gaps.sort((a,b)=>b.gap-a.gap)[0].m)]];
  const slowest=base.samples.reduce((p,q)=>p.speedMps<q.speedMps?p:q);
  trials.push(['turn',Math.round(slowest.trackSM),0]);
  if(r.direction==='forward'){
    if(track.id==='jarama-gp')trials.push(['wall',285,-1]);
    if(track.id==='brands-hatch-gp')trials.push(['exit',3740,1]);
  }
  for(const [name,m,side] of trials){
    const index=Math.round(m/length*road.n)%road.n,u=index/road.n;
    const start=road.at(u),point=base.samples[index],{left,right}=placementLimits(start,car.widthM);
    const reach=suggestedReach(point.speedMps);
    const chosen=side??(start.offset>0?-1:1);
    const target=chosen===0?0:Math.trunc((chosen>0?left:-right)*100)/100;
    const change=placeLine(r.setup,road,car.widthM,u,target,reach);
    const lap=simulateLap(track,car,change);
    const dense=simulateLap(track,car,change,{spacingM:.5});
    const a=auditTrajectory(track,car,lap),b=auditTrajectory(track,car,dense,{spacingM:.5});
    const slew=maxSlew(lap),limit=steeringLimit(base);
    const ok=slew<=limit&&optimizationLapIsFeasible(lap)&&optimizationLapIsFeasible(dense)&&a.passed&&b.passed&&
      optimizationResolutionIsStable(lap.lapTimeS,dense.lapTimeS);
    const result=lap.samples[index];
    const values=[m,start.offset,target,reach,result.lineOffsetM,Math.abs(target-result.lineOffsetM),
      point.speedKph,result.speedKph,lap.lapTimeS-base.lapTimeS,dense.lapTimeS-r.validation.optimizedTimeS,
      Math.min(a.minimumClearanceM,b.minimumClearanceM),Math.max(a.maximumGripUsage,b.maximumGripUsage),slew,limit];
    const row=[track.id,car.id,r.direction,name,...values.map(v=>v.toFixed(4)),+ok].join(',');
    console.log(row);
    rows.push(row);
  }
}
writeFileSync(process.env.PACE_REPORT||'docs/pace/placement.csv',rows.join('\n')+'\n');
