/** Paired road-placement experiment. All paths use the same production
 * evaluator. The direct and transferred proposals are unrefined to avoid
 * confounding the effect of guidance with the extra local search. */
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import schedules from '../src/data/position-guidance.json';
import {vehicleProfiles} from '../src/model/vehicles';
import {guideSetup,simulateLap} from '../src/model/engine';
import {packGuide} from '../src/model/racingSpline';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {optimizationLapIsFeasible} from '../src/model/optimizer';
import {auditTrajectory} from '../src/model/optimizationValidation';

const read=(file:string)=>JSON.parse(readFileSync('qa/pace/'+file+'.json','utf8'));
const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
for(const track of tracks){
  const id=track.id;
  if(schedules[(id+'/forward') as keyof typeof schedules].kind!=='observed')continue;
  const record=optimizationRecordFor(track,car,'forward')!;
  const road=read('solutions/'+id+'-forward-aeroFormula');
  const transferred=read('transfer/'+id);
  assert.equal(transferred.source,road.inputs);
  assert.equal(transferred.cases.length,5);
  assert.ok(transferred.cases.some((c:{model:string})=>c.model===transferred.selected));
  assert.equal(road.candidates[0].side,0);
  assert.equal(road.candidates.at(-1).side,.20);
  assert.equal(road.candidates.at(-1).weight,1);
  const variants=[
    {model:'unconstrained',controls:road.candidates[0].controls},
    {model:'smooth',controls:road.warm},
    ...transferred.cases.map((c:{model:string;controls:number[]})=>({
      model:c.model===transferred.selected?'transfer':c.model,controls:c.controls})),
    {model:'local',controls:road.candidates.at(-1).controls},
    {model:'default',controls:null},
  ];
  const rows=variants.map(({model,controls})=>{
    const setup=controls?guideSetup(packGuide(id,'forward',controls)):record.setup;
    const lap=simulateLap(track,car,setup);
    const proof=auditTrajectory(track,car,lap,{spacingM:1});
    if(!controls)assert.ok(Math.abs(lap.lapTimeS-record.optimizedTimeS)<1e-7);
    return {model,timeS:lap.lapTimeS,clearanceM:proof.minimumClearanceM,
      passed:Number(optimizationLapIsFeasible(lap)&&proof.passed&&proof.minimumClearanceM>=.25),
      offset:lap.samples.map(p=>p.lineOffsetM)};
  });
  writeFileSync('qa/pace/transfer/'+id+'-paths.json',JSON.stringify(rows)+'\n');
  console.log(id,rows.map(row=>row.timeS.toFixed(3)+(row.passed?'':'*')).join(' '));
}
