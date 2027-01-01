/** Authoring only. Python proposes geometry. Every ranked lap is timed by
 * exactly the same TypeScript functions that run in the editor and replays. */
import {searchIdentity} from './search-identity';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {buildTrackGeometry, defaultLineSetup, guideSetup, MODEL_VERSION, simulateLap} from '../src/model/engine';
import {packGuide} from '../src/model/racingSpline';
import {trackOptimizationFingerprint, vehicleOptimizationFingerprint} from '../src/model/optimizationCatalog';
import {auditTrajectory, type TrajectoryAudit} from '../src/model/optimizationValidation';
import {LINE_OPTIMIZER_VERSION, OPTIMIZER_DEFAULT_BUDGETS, optimizationLapIsFeasible,
  optimizationResolutionIsStable, summary, type LineOptimizationResult,
  type OptimizationLapSummary, type OptimizationOptions, type OptimizationProgress, type SpatialSearch} from '../src/model/optimizer';
import type {LapResult, LineParameters, LineSetup, TrackDefinition, TravelDirection, VehicleProfile} from '../src/model/schema';

type Source = {
  track:string; vehicle:string; direction:TravelDirection; model:string; inputs:string;
  trackFingerprint:string; vehicleFingerprint:string; elapsedMs:number;
  knots:number; collocation:number; step:number; padding:number; warmIterations:number; warm:number[];
  guidance:{kind:'observed'|'inferred';laps:number;zones:[number,number,number][]};
  candidates:{weight:number; side:number; controls:number[]; iterations:number; evaluations:number; timeS:number}[];
};
type Case = {track:TrackDefinition; vehicle:VehicleProfile; direction:TravelDirection; key:string};
type Result = {result:LineOptimizationResult; legacy:number|null; finalAudit:TrajectoryAudit};
type Trial = {summary:OptimizationLapSummary; penaltyS:number; score:number; source:string; controls?:number[]};
type Stage = keyof LineOptimizationResult['statistics']['byStage'];
type Reference = {records:Record<string,{lapS:number; global:Partial<LineParameters>}>};
type Priors = Record<'quantiles'|'jerkMps3'|'proxyRateDegS'|'releaseBeforeMin'|'recovery',number[]>;
const read = <T>(path:string):T => JSON.parse(readFileSync(path,'utf8'));

function proposals({track,vehicle,direction}:Case):Source {
  const args=['tools/pace/solve.py',track.id,direction,vehicle.id,'--reuse'];
  execFileSync(process.env.PYTHON??'python3',args,{stdio:'inherit'});
  const plan=read<Source>(`qa/pace/solutions/${track.id}-${direction}-${vehicle.id}.json`);
  if(plan.model!==MODEL_VERSION || plan.vehicle!==vehicle.id || plan.track!==track.id || plan.direction!==direction
      || plan.trackFingerprint!==trackOptimizationFingerprint(track)
      || plan.vehicleFingerprint!==vehicleOptimizationFingerprint(vehicle)
      || plan.knots!==plan.warm.length || plan.collocation!==2*plan.knots
      || !plan.guidance || plan.candidates.length!==5
      || plan.candidates.some(c=>c.controls.length!==plan.knots || !(c.timeS>0))) {
    throw new Error('Incomplete or stale spatial search for '+[track.id,vehicle.id,direction].join('/'));
  }
  return plan;
}

/** A small tie-breaker for a difficult choice between similarly quick laps.
 * Penalize repeated fast steering reversals and sharp longitudinal transitions
 * using Q3 quantiles. Look at brake-release and throttle-recovery timing on
 * the actual simulation, without needing a reference lap of this circuit.
 * The timing bands are Formula-specific. No absolute speed, per-turn timer,
 * GPS position or driver identity enters this objective. */
function drivingCost(lap:LapResult, car:VehicleProfile, p:Priors, wheelRate95:number) {
  const q=(k:keyof Priors,n:number)=>p[k][p.quantiles.indexOf(n)];
  const points=lap.samples, n=points.length;
  const wheelRate=Math.max(q('proxyRateDegS',95),
    car.id==='aeroFormula'?wheelRate95/car.steeringRatio!:0);
  const jerk=q('jerkMps3',99)*Math.sqrt(car.maxBrakeDecelMps2/36);
  let roughness=0,timing=0;
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%n];
    const dt=(a.segmentTimeS+b.segmentTimeS)*.5;
    const rate=(b.roadWheelDeg-a.roadWheelDeg)/dt;
    const j=(b.longitudinalAccelMps2-a.longitudinalAccelMps2)/dt;
    roughness+=dt*(Math.min(25,(rate/wheelRate)**2)+Math.min(25,(j/jerk)**2));
    if(car.id!=='aeroFormula' || a.brakePct>1 || b.brakePct<=1)continue;
    let jx=i+1,elapsed=0,slow=i+1;
    while(jx<i+n && points[jx%n].brakePct>1) {
      elapsed+=points[jx%n].segmentTimeS;
      jx++;
    }
    if(elapsed<.24)continue;
    const timeFromStart=(k:number)=>(points[k%n].timeS-points[(i+1)%n].timeS+lap.lapTimeS)%lap.lapTimeS;
    for(let k=i+1;k<i+n&&timeFromStart(k)<=elapsed+1.05;k++) {
      if(points[k%n].speedMps<points[slow%n].speedMps)slow=k;
    }
    if(b.speedKph-points[slow%n].speedKph<65)continue;
    const release=timeFromStart(slow)-elapsed;
    let recovery=4;
    for(let k=slow;k<i+n && timeFromStart(k)<=timeFromStart(slow)+4;k++){
      if(points[k%n].throttlePct>=98){recovery=timeFromStart(k)-timeFromStart(slow);break;}
    }
    const tail=(value:number,key:'releaseBeforeMin'|'recovery')=>{
      const distance=Math.max(0,q(key,10)-value,value-q(key,90));
      return Math.min(1,(distance/(q(key,75)-q(key,25)))**2);
    };
    timing+=tail(release,'releaseBeforeMin')+tail(recovery,'recovery');
  }
  return Math.min(lap.lapTimeS*.001, .0012*roughness+.004*timing);
}

function globalShapes(index:number,previous?:Partial<LineParameters>):Partial<LineParameters>{
  if(index===1 && previous)return previous;
  const sequence=(prime:number)=>{let k=index,t=1,s=0;while(k>0){t/=prime;s+=t*(k%prime);k=Math.floor(k/prime);}return s;};
  const round=(x:number)=>Math.round(100*x)/100;
  return {
    entryWidth:round(.68+.32*sequence(2)), apexWidth:round(.66+.34*sequence(3)),
    exitWidth:round(.68+.32*sequence(5)), apexShift:round(.24*sequence(7)-.08),
    lineBias:round(.24*sequence(11)-.12), turnInShift:round(.2*sequence(13)-.10),
    exitShift:round(.16*sequence(17)-.08),
  };
}

/** Explore whole-lap mixtures, then exchange local pieces of the alternative
 * solutions. The smooth window wraps the seam. Small two-sided adjustments
 * also test earlier and later placement at slow corners and their exits. */
function refine(best:number[], plan:Source, i:number, apex:number[]) {
  const n=best.length, alternatives=plan.candidates;
  const phase=Math.floor(i/Math.max(1,apex.length));
  const other=alternatives[(i+phase)%alternatives.length].controls;
  if(i<8){
    const a=alternatives[i%4].controls, b=alternatives[4].controls;
    const ratio=i<4?.55:.82;
    return a.map((v,k)=>v+(b[k]-v)*ratio);
  }
  const pass=Math.floor((i-8)/2);
  const c=apex[pass%apex.length];
  const side=i%2===0?1:-1;
  const span=plan.step*n;
  const mode=Math.floor(pass/apex.length)%3;
  const radius=mode===0?89:mode===1?44:63;
  return best.map((v,k)=>{
    const d=((k*plan.step-c+1.5*span)%span)-span*.5;
    if(Math.abs(d)>radius)return v;
    const blend=(1-(d/radius)**2)**3;
    if(mode===0) {
      const target=alternatives[side>0?4:pass%4].controls[k];
      return v+blend*(.90*(target-v)+side*.005);
    }
    if(mode===1)return v+blend*side*.032;
    return v+blend*side*.022*(other[k]-v+3*d/radius);
  });
}

export function searchPace(c:Case, options:OptimizationOptions={}):Result {
  const {track,vehicle,direction}=c;
  const previous=read<Reference>('docs/pace/previous.json').records[c.key];
  const priors=read<Priors>('docs/pace/priors.json');
  const wheel=read<{p95DegS:number;understeerDegPerG:number}>('docs/pace/wheel-prior.json');
  if(vehicle.id==='aeroFormula' && wheel.understeerDegPerG!==vehicle.understeerDegPerG)
    throw new Error('Check the Formula steering calibration before searching.');
  const plan=proposals(c);
  const start=performance.now();
  const settings={
    globalBudget:options.globalBudget??OPTIMIZER_DEFAULT_BUDGETS.global,
    jointBudget:options.jointBudget??OPTIMIZER_DEFAULT_BUDGETS.joint,
    fineBudget:options.fineBudget??OPTIMIZER_DEFAULT_BUDGETS.fine,
    validationSpacingM:.5,coarseSpacingM:1,fineSpacingM:1,shortlistSize:8,sequenceOffset:0,simulation:{},
  };
  const byStage={global:0,joint:0,fine:0,validation:0};
  const history:OptimizationProgress[]=[];
  const count=()=>Object.values(byStage).reduce((a,b)=>a+b,0);
  let rejected=0, bestTime=Infinity;
  function progress(stage:Stage|'complete', time:number, reference:number) {
    bestTime=Math.min(bestTime,time);
    const event={stage,spacingM:stage==='validation'?.5:1,evaluations:count(),
      bestLapTimeS:bestTime,improvementS:reference-bestTime};
    history.push(event);
    options.onProgress?.(event);
  }
  function evaluate(setup:LineSetup, stage:Stage, spacingM:number) {
    byStage[stage]++;
    let lap:LapResult;
    try{
      lap=simulateLap(track,vehicle,setup,{spacingM});
    }catch(error){
      // A proposed spline can be infeasible between collocation stations.
      // Reject that curve at either resolution and keep validating the
      // shortlist. Malformed inputs and unexpected solver errors still fail.
      if(setup.spline&&error instanceof Error&&(
          error.message==='Racing spline does not fit inside the road.'||
          error.message==='Racing spline does not follow the road cross-sections.')){
        rejected++;
        return;
      }
      throw error;
    }
    if(!optimizationLapIsFeasible(lap)){rejected++;return;}
    return lap;
  }
  function audited(setup:LineSetup,spacingM:number) {
    const lap=evaluate(setup,'validation',spacingM);
    if(!lap)return;
    const audit=auditTrajectory(track,vehicle,lap,{spacingM});
    if(!audit.passed){rejected++;return;}
    return {summary:summary(lap),audit};
  }
  // Keep the independent reference. The optimiser must also beat the
  // global-only family at both resolutions.
  const base=defaultLineSetup(direction);
  const reference=audited(base,1)?.summary;
  const denseReference=audited(base,.5)?.summary;
  if(!reference || !denseReference)throw new Error('Reference failed feasibility or audit: '+c.key);
  let global=reference,denseGlobal=denseReference;
  const globals:OptimizationLapSummary[]=[];
  for(let i=1;i<=settings.globalBudget;i++) {
    const lap=evaluate({...base,global:{...base.global,...globalShapes(i,previous?.global)}},'global',1);
    if(lap && lap.lapTimeS<reference.lapTimeS)globals.push(summary(lap));
  }
  for(const trial of globals.sort((a,b)=>a.lapTimeS-b.lapTimeS)) {
    const dense=audited(trial.setup,.5)?.summary;
    if(dense && dense.lapTimeS<=denseReference.lapTimeS && optimizationResolutionIsStable(trial.lapTimeS,dense.lapTimeS)
        && audited(trial.setup,1)) {
      global=trial; denseGlobal=dense; break;
    }
  }
  progress('global',global.lapTimeS,reference.lapTimeS);

  const road=buildTrackGeometry(track,direction);
  const contenders:Trial[]=[];
  const sideWeight=Math.max(...plan.candidates.map(a=>a.side));
  const cues=new Int8Array(road.samples.length).fill(-3);
  const direct=plan.guidance.kind==='observed';
  for(const [a,b,cue] of plan.guidance.zones){
    if(a<0 || b<=a || b>track.lengthM || !Number.isInteger(cue) || Math.abs(cue)>2)
      throw new Error('Invalid onboard interval for '+c.key);
    cues.fill(cue,Math.ceil(a*cues.length/track.lengthM),Math.ceil(b*cues.length/track.lengthM));
  }
  // Same robust penalty as the collocation proposal. A brief difference
  // near a side change carries much less cost than staying out of lane.
  function sideCost(lap:LapResult){
    let cost=0;
    const hw=vehicle.widthM/2+plan.padding;
    for(let i=0;i<cues.length;i++){
      const cue=cues[i];
      if(cue===-3)continue;
      const sample=lap.samples[i], section=road.samples[i], x=sample.lineOffsetM;
      const left=cue>0 || (!cue && x>0);
      const width=(left?section.widthLeftM:section.widthRightM)-hw;
      const edge=Math.abs(cue)===2;
      const band=direct?(edge?.76:.30):(edge?.72:.42);
      const outside=Math.max(0,cue?band-Math.sign(cue)*x/width:Math.abs(x)/width-.34);
      cost+=sample.segmentTimeS*2*.35**2*(Math.sqrt(1+(outside/.35)**2)-1);
    }
    return cost*sideWeight;
  }
  function attempt(controls:number[],source:string,stage:'joint'|'fine') {
    const setup=guideSetup(packGuide(track.id,direction,controls));
    const lap=evaluate(setup,stage,1);
    if(!lap)return null;
    const penaltyS=drivingCost(lap,vehicle,priors,wheel.p95DegS)+sideCost(lap);
    contenders.push({summary:summary(lap), penaltyS,score:lap.lapTimeS+penaltyS,source,controls});
    return lap.lapTimeS;
  }
  const spatial:SpatialSearch={
    authoringId:searchIdentity(track.id,direction)!,
    knots:plan.knots,stepM:plan.step,collocation:plan.collocation,paddingM:plan.padding,
    warmIterations:plan.warmIterations,
    warmTimeS:attempt(plan.warm,'minimum-curvature','joint'),
    guidance:{kind:plan.guidance.kind,laps:plan.guidance.laps,windows:plan.guidance.zones.length,
      lengthM:plan.guidance.zones.reduce((s,[a,b])=>s+b-a,0)},
    contenders:plan.candidates.map(a=>({
      sideWeight:a.side,
      regularization:a.weight,iterations:a.iterations,evaluations:a.evaluations,collocationTimeS:a.timeS,
      timeS:attempt(a.controls,'collocation-'+a.weight+'-side-'+a.side,'joint'),
    })),penaltyS:0,source:'',
  };
  const rank=()=>contenders.sort((a,b)=>a.score-b.score || a.summary.lapTimeS-b.summary.lapTimeS)[0];
  if(!rank())throw new Error('No spatial candidate was feasible: '+c.key);
  progress('joint',rank().summary.lapTimeS,reference.lapTimeS);
  // Treat the slowest turns first. Work with the same geometry that the
  // driver sees, never a smoothed surrogate for the scored trajectory.
  const shape=evaluate(rank().summary.setup,'validation',1)!;
  const apex=road.corners.map(corner=>{
    const i=Math.round(corner.apexM/track.lengthM*shape.samples.length)%shape.samples.length;
    return {s:corner.apexM,v:shape.samples[i].speedMps};
  }).sort((a,b)=>a.v-b.v).map(corner=>corner.s);
  if(!apex.length)apex.push(0);
  for(let i=0;i<settings.jointBudget-6;i++) {
    const a=plan.candidates[i%3].controls;
    attempt(a.map((v,k)=>v+(plan.warm[k]-v)*.10/(i+1)),'blend-'+i,'joint');
  }
  for(let i=0;i<settings.fineBudget;i++){
    attempt(refine(rank().controls!,plan,i,apex),'refinement-'+i,'fine');
    if((i+1)%8===0 || i+1===settings.fineBudget)progress('fine',rank().summary.lapTimeS,reference.lapTimeS);
  }

  // Recompute and independently test the leading candidates at both 1 m and
  // 0.5 m. Rejection never silently substitutes a weaker, unaudited path.
  rank();
  const observedFormula=plan.guidance.kind==='observed' && vehicle.id==='aeroFormula';
  const allowance=observedFormula?.005:.002;
  const orderedByTime=[...contenders].sort((a,b)=>a.summary.lapTimeS-b.summary.lapTimeS);
  const hardTimeLimit=orderedByTime[0].summary.lapTimeS*(1+allowance);
  for(const trial of contenders){
    const best=trial.summary;
    if(best.lapTimeS>global.lapTimeS+.0001||best.lapTimeS>hardTimeLimit)continue;
    const fine=audited(best.setup,1);
    if(!fine || fine.audit.minimumClearanceM<.25 || Math.abs(fine.summary.lapTimeS-best.lapTimeS)>1e-8)continue;
    const dense=audited(best.setup,.5);
    if(!dense || dense.audit.minimumClearanceM<.25 || dense.summary.lapTimeS>denseGlobal.lapTimeS+.0001 ||
        !optimizationResolutionIsStable(best.lapTimeS,dense.summary.lapTimeS))continue;
    // Offer an editable pace-only trial for every class and direction
    // when its advantage survives the grid change. Skip differences of
    // less than 5 ms, where a change of sampling can reverse the order.
    if(orderedByTime[0].summary.lapTimeS<=best.lapTimeS-.005){
      for(const {summary:alt} of orderedByTime){
        if(alt.lapTimeS>best.lapTimeS-.005)break;
        const other=audited(alt.setup,1);
        if(!other || other.audit.minimumClearanceM<.25)continue;
        const exact=audited(alt.setup,.5);
        if(!exact || exact.audit.minimumClearanceM<.25 || exact.summary.lapTimeS>dense.summary.lapTimeS-.005
            || !optimizationResolutionIsStable(alt.lapTimeS,exact.summary.lapTimeS))continue;
        spatial.fastest={setup:alt.setup,lapTimeS:alt.lapTimeS,validationTimeS:exact.summary.lapTimeS,
          minimumClearanceM:Math.min(other.audit.minimumClearanceM,exact.audit.minimumClearanceM)};
        break;
      }
    }
    progress('validation',best.lapTimeS,reference.lapTimeS);
    spatial.penaltyS=trial.penaltyS;
    spatial.source=trial.source;
    const result:LineOptimizationResult={
      algorithmVersion:LINE_OPTIMIZER_VERSION,trackId:track.id,vehicleId:vehicle.id,direction,
      reference,global,optimized:best,spatial,history,settings,
      validation:{spacingM:.5,reference:denseReference,global:denseGlobal,optimized:dense.summary,
        retainedGainS:denseReference.lapTimeS-dense.summary.lapTimeS},
      statistics:{evaluations:count(),byStage,rejected,cacheHits:0,
        elapsedMs:plan.elapsedMs+Math.round(performance.now()-start),stopReason:'scheduled-search-complete'},
    };
    // A brand-new layout has no production history.
    return {result,legacy:previous?.lapS??null,finalAudit:dense.audit};
  }
  throw new Error('No spatial improvement survived both resolutions: '+c.key);
}
