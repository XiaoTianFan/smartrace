/** Evaluate intermediate lines without feeding the comparison films or
 * reference times to the optimizer. Every trial is run in the playback model
 * on the same 1 m grid with the same car and atmospheric setup. */
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {tracks} from '../src/data';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {reviewedTimeTrial,type TimeTrials} from '../src/lib/timeTrials';
import timeOptions from '../src/data/time-options.json';
import {buildTrackGeometry, defaultLineSetup, guideSetup, simulateLap} from '../src/model/engine';
import {vehicleProfiles} from '../src/model/vehicles';
import type {LineSetup} from '../src/model/schema';
import type {OptimizationCatalog} from '../src/model/optimizationCatalog';
import {packGuide} from '../src/model/racingSpline';
import {optimizationLapIsFeasible} from '../src/model/optimizer';
import {searchIdentity} from './search-identity';

const source:OptimizationCatalog|undefined=process.env.PACE_CATALOG?
  JSON.parse(readFileSync(process.env.PACE_CATALOG,'utf8')):undefined;
const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const output='qa/pace/line-comparisons/';
const chosen=process.argv.slice(2);
mkdirSync(output,{recursive:true});
for(const track of tracks){
  const {id}=track;
  if(!track.conditions||chosen.length&&!chosen.includes(id))continue;
  const rec=optimizationRecordFor(track,car,'forward',source);
  const study=rec?.search.spatial;
  assert.ok(rec&&study,id);
  assert.equal(study.authoringId,searchIdentity(id,'forward'),id);
  const plan=JSON.parse(readFileSync('qa/pace/solutions/'+id+'-forward-aeroFormula.json','utf8'));
  assert.equal(plan.trackFingerprint,rec.trackFingerprint);
  assert.equal(plan.vehicleFingerprint,rec.vehicleFingerprint);
  assert.equal(plan.candidates.length,study.contenders.length);
  assert.equal(study.guidance.kind,'observed');
  const road=buildTrackGeometry(track,'forward');
  const fromKnots=(knots:number[])=>guideSetup(packGuide(id,'forward',knots));
  const stages:Record<string,unknown>={};
  const run=(stage:string,setup:LineSetup,expected:number|null,tolerance=1e-7)=>{
    const lap=simulateLap(track,car,setup);
    if(expected===null){
      assert.ok(!optimizationLapIsFeasible(lap));
      stages[stage]=null;
      return;
    }
    assert.ok(optimizationLapIsFeasible(lap)&&Math.abs(lap.lapTimeS-expected)<tolerance,id+'/'+stage);
    // Compact subset of pace-results. Positive offset is to driver's left.
    stages[stage]={time:lap.lapTimeS,peak:lap.maxSpeedKph,data:lap.samples.map((s,i)=>{
      const p=road.samples[i];
      const free=(s.lineOffsetM>=0?p.widthLeftM:p.widthRightM)-car.widthM/2;
      const x=s.lineOffsetM;
      return [s.trackSM,s.speedKph,s.throttlePct,+(s.brakePct>1),x,x/free,free-Math.abs(x)];
    })};
  };
  run('reference',defaultLineSetup('forward'),rec.referenceTimeS);
  run('minimum-curvature',fromKnots(plan.warm),study.warmTimeS);
  const names=['time','light-smoothing','heavy-smoothing','light-guidance','strong-guidance'];
  const weights=[[1,0],[.35,0],[2.8,0],[1,.04],[1,.20]];
  for(const [i,test] of study.contenders.entries()){
    const {weight,side,controls}=plan.candidates[i];
    assert.equal(weight,test.regularization);
    assert.equal(side,test.sideWeight);
    assert.ok(weight===weights[i][0]&&Math.abs(side-weights[i][1])<1e-8);
    run(names[i],fromKnots(controls),test.timeS);
  }
  // Match the actual Try fastest line button, including any later radius
  // trial that survived the quarter-metre audit. Trial seconds are rounded.
  const reviewed=reviewedTimeTrial(rec,timeOptions as TimeTrials);
  const fast=reviewed??study.fastest;
  run('fastest',fast?.setup??rec.setup,fast?.lapTimeS??rec.optimizedTimeS,reviewed?1.1e-6:1e-7);
  run('selected',rec.setup,rec.optimizedTimeS);
  writeFileSync(output+id+'.json',JSON.stringify(stages)+'\n');
  console.log(id,'checked',Object.values(stages).filter(Boolean).length,'intermediate and final lines');
}
