/** Evaluate one editable straight on geometry held fixed elsewhere.
 * Camera fractions are approximate and never enter the search. */
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import {simulateLap,effectiveParameters} from '../src/model/engine';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {matchedFits} from '../src/lib/driverFits';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {optimizationLapIsFeasible,optimizationResolutionIsStable} from '../src/model/optimizer';
import {roadPosition,studyWindow} from '../src/lib/roadPosition';
import cameras from '../src/data/camera-lanes.json';

const track=tracks.find(t=>t.id==='yas-marina-gp')!;
const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const stock=optimizationRecordFor(track,car,'forward')!.setup;
const rows=['variant,bias,seconds,denseS,clearanceM,peakKph,year,n,cameraMean,carMean,mae,centeredMae,spanCar'];
const mean=(x:number[])=>x.reduce((a,b)=>a+b,0)/x.length;
const comparison=['stationM,default,adjusted'];
const adjusted: number[]=[];
const variations=Array.from({length:11},(_,i)=>{
  const bias=(i-5)/20;
  const delta={...stock.corners.T5,straightBias:bias-stock.global.straightBias};
  return {id:bias===0?'default':'bias',setup:bias?{...stock,corners:{...stock.corners,T5:delta}}:stock};
});
for(const {setup,driver,year} of matchedFits(stock))variations.push({id:driver+year,setup});
for(const {id,setup} of variations){
  const runs=[1,.5].map(spacingM=>{
    const lap=simulateLap(track,car,setup,{spacingM});
    const audit=auditTrajectory(track,car,lap,{spacingM});
    assert.ok(audit.passed&&audit.minimumClearanceM>=.25&&optimizationLapIsFeasible(lap),id);
    return {lap,gap:audit.minimumClearanceM};
  });
  const [fine,dense]=runs.map(r=>r.lap);
  assert.ok(optimizationResolutionIsStable(fine.lapTimeS,dense.lapTimeS));
  const road=roadPosition(fine)!;
  const {exit,next}=studyWindow(fine,track.lengthM,road.n,'after-T5');
  assert.equal(next?.id,'T6');
  const bias=effectiveParameters(setup,'T5').straightBias;
  const min=Math.min(...runs.map(r=>r.gap));
  if(id==='default'||bias===-.2){
    for(let s=1480;s<=2170;s+=5){
      const {offset,left,right}=road.at(s/road.length);
      const f=(2*offset+right-left)/(left+right);
      if(id==='default')comparison.push([s,f.toFixed(5),adjusted[s].toFixed(5)].join(','));
      else adjusted[s]=f;
    }
  }
  for(const [year,marks] of Object.entries(cameras)){
    const errors:number[]=[],fractions:number[]=[];
    for(const [s,f] of marks){
      assert.ok(s>=exit!.endM&&s<next!.startM);
      const {offset,left,right}=road.at(s/road.length);
      const v=(2*offset+right-left)/(left+right);
      fractions.push(v);
      errors.push(v-f);
    }
    const values=[fine.lapTimeS,dense.lapTimeS,min,fine.maxSpeedKph];
    const metrics=[mean(marks.map(m=>m[1])),mean(fractions),mean(errors.map(Math.abs)),
      mean(errors.map(e=>Math.abs(e-mean(errors)))),Math.max(...fractions)-Math.min(...fractions)];
    rows.push([id,bias,...values.map(v=>v.toFixed(5)),year,marks.length,...metrics.map(v=>v.toFixed(4))].join(','));
  }
  console.log(id,bias,fine.lapTimeS,min);
}
writeFileSync('docs/pace/straight-plan.csv',comparison.join('\n')+'\n');
writeFileSync('docs/pace/straight-control.csv',rows.join('\n')+'\n');
