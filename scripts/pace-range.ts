/** How much can a driver change with the public section controls alone?
 * Keep race car, conditions and line guide fixed. Independent, one-change
 * trials cannot establish that all extremes can coexist on a single lap.
 * This test does not generate a setup and never feeds the optimizer.
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {tracks} from '../src/data';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {vehicleProfiles} from '../src/model/vehicles';
import {simulateLap} from '../src/model/engine';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {optimizationLapIsFeasible,optimizationResolutionIsStable} from '../src/model/optimizer';
import {lapBraking} from '../src/lib/paceStops';
import stops from '../src/data/qualifying-stops.json';
import type {LineParameters} from '../src/model/schema';

const track=tracks.find(t=>t.id==='yas-marina-gp')!;
const car=vehicleProfiles.find(c=>c.id==='aeroFormula')!;
const catalog=process.env.PACE_CATALOG?JSON.parse(readFileSync(process.env.PACE_CATALOG,'utf8')):undefined;
const source=optimizationRecordFor(track,car,'forward',catalog)!;
const changes:Partial<Record<keyof LineParameters,number[]>>={
  entryWidth:[-.16,.08],apexWidth:[-.16,.08],exitWidth:[-.16,.08],
  turnInShift:[-.07,.07],apexShift:[-.07,.07],exitShift:[-.07,.07],
  lineBias:[-.12,.12],straightBias:[-.25,.25],
  brakeUtilization:[-.08,-.2],throttleUtilization:[-.08,-.2],
  liftDistanceM:[15,40],throttleRiseS:[-.15,.5],brakeReleaseS:[-.1,.35]
};

const trialList=Object.entries(changes).flatMap(([key,values])=>values.map(delta=>({key,delta})));
const header=['corner','key','delta','usable','lapS','denseS','clearanceM','onset','minKph','brakeSeconds','releaseBeforeMin','recovery','peakOffsetChangeM'];
const rows=[header.join(',')];
const ref=simulateLap(track,car,source.setup);
const name=process.argv[2]??'docs/pace/control-response.csv';
for(const id of Object.keys(stops['yas-marina-gp'])){
  const c=ref.corners.findIndex(c=>c.id===id);
  const start=ref.corners[c].startM,end=ref.corners[(c+1)%ref.corners.length].startM;
  for(const {key,delta} of [{key:'stock',delta:0},...trialList]){
    if(key==='straightBias' && (end-ref.corners[c].endM+track.lengthM)%track.lengthM<=35)continue;
    const setup=structuredClone(source.setup);
    if(key!=='stock')setup.corners[id]={...setup.corners[id],[key]:delta};
    const lap=simulateLap(track,car,setup);
    const a=auditTrajectory(track,car,lap);
    let usable=a.passed&&a.minimumClearanceM>=.25&&optimizationLapIsFeasible(lap);
    let denseTime:number|undefined;
    if(usable){
      const dense=simulateLap(track,car,setup,{spacingM:.5});
      denseTime=dense.lapTimeS;
      const b=auditTrajectory(track,car,dense,{spacingM:.5});
      usable=optimizationResolutionIsStable(lap.lapTimeS,denseTime)&&optimizationLapIsFeasible(dense)&&
        b.passed&&b.minimumClearanceM>=.25;
    }
    const event=lapBraking(lap,track.lengthM).get(id);
    let displacement=0;
    for(const s of lap.samples) {
      if((s.trackSM-start+track.lengthM)%track.lengthM < (end-start+track.lengthM)%track.lengthM)
        displacement=Math.max(displacement,Math.abs(s.lineOffsetM-ref.samples[s.index].lineOffsetM));
    }
    rows.push([id,key,delta,+usable,lap.lapTimeS,denseTime,a.minimumClearanceM,
      event?.onset,event?.minKph,event?.brakeSeconds,event?.releaseBeforeMin,event?.recovery,displacement]
      .map((v,i)=>i>3&&typeof v==='number'?v.toFixed(3):v).join(','));
  }
  writeFileSync(name,rows.join('\n')+'\n');
  console.log(id,rows.length-1,'solved');
}
