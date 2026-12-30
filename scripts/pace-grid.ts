/** Recheck the 1 m and 0.5 m solution against an independent 0.25 m
 * discretization. Call through pace-grid.sh. No reoptimization here. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {tracks} from '../src/data';
import {simulateLap,sampleLapAtProgress} from '../src/model/engine';
import type {OptimizationCatalog} from '../src/model/optimizationCatalog';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {vehicleProfiles} from '../src/model/vehicles';

const data:OptimizationCatalog=JSON.parse(readFileSync(process.env.PACE_CATALOG!,'utf8'));
const select=process.argv.slice(2);
const out=['layout,car,direction,version,lap1,lap05,lap025,delta05,delta025,peak1,peak025,maeKph,maxDiffKph,clearanceM,grip,forceExcess,points,passed'];
const fmt=(x:number)=>x.toFixed(6);
for(const r of data.records){
  if(select.length&&!select.includes(r.trackId)&&!select.includes(r.id))continue;
  const track=tracks.find(t=>t.id===r.trackId)!;
  const car=vehicleProfiles.find(v=>v.id===r.vehicleId)!;
  const candidate=r.search.spatial?.fastest;
  const cases=[{setup:r.setup,lapTimeS:r.optimizedTimeS,validationTimeS:r.validation.optimizedTimeS},
    ...(candidate?[candidate]:[])];
  for(const trial of cases){
    const base=simulateLap(track,car,trial.setup);
    const lap=simulateLap(track,car,trial.setup,{spacingM:.25});
    assert.equal(lap.samples.length,Math.ceil(4*track.lengthM));
    assert.ok(Math.abs(base.lapTimeS-trial.lapTimeS)<1e-7);
    const audit=auditTrajectory(track,car,lap,{spacingM:.25});
    let sum=0,max=0;
    for(let i=0;i<base.samples.length;i++){
      const dv=Math.abs(base.samples[i].speedKph-sampleLapAtProgress(lap,i/base.samples.length).speedKph);
      sum+=dv;max=Math.max(dv,max);
    }
    const half=trial.validationTimeS;
    const values=[base.lapTimeS,half,lap.lapTimeS,half-base.lapTimeS,lap.lapTimeS-half,
      base.maxSpeedKph,lap.maxSpeedKph,sum/base.samples.length,max,audit.minimumClearanceM,
      audit.maximumGripUsage,audit.maximumForceViolationMps2];
    assert.ok(values.every(Number.isFinite));
    const row=[r.trackId,r.vehicleId,r.direction,trial===candidate?'time':'default',...values.map(fmt),
               audit.sampleCount,+audit.passed].join(',');
    console.log(row);
    out.push(row);
  }
}
assert.ok(out.length>1);
writeFileSync(process.env.PACE_REPORT!,out.join('\n')+'\n');
