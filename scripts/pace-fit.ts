/** Optional within-lap calibration exercise. The production time search runs
 * first, with no target speeds or lap times. Here only ordinary section
 * sliders can move. No per-station commands are copied to a replay. */
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {driverSignature,eligibleClips} from './driver-sources';
import {tracks} from '../src/data';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {lapBraking,type BrakingEvent} from '../src/lib/paceStops';
import {vehicleProfiles} from '../src/model/vehicles';
import {simulateLap,buildTrackGeometry,parameterRanges,straightAfter} from '../src/model/engine';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {optimizationLapIsFeasible,optimizationResolutionIsStable} from '../src/model/optimizer';
import {setupFingerprint} from '../src/model/optimizationCatalog';
import type {LapResult,LineParameters,LineSetup} from '../src/model/schema';

type Target={
  layout:string; key:string; year:number; driver:string; time:number; length:number;
  trace:number[][]; stops:Record<string,BrakingEvent>; lanes:number[][]; wheel:number[][];
};
const file=<T>(name:string):T=>JSON.parse(readFileSync(name,'utf8'));
const source=process.env.PACE_CATALOG?file<any>(process.env.PACE_CATALOG):undefined;
const dir='qa/pace/drivers/';
const clip=process.argv[2];
const target=file<Target>(dir+clip+'.json');
const meta=eligibleClips[clip];
if(!meta||meta.role!=='guide'||target.key!==clip||target.layout!==meta.layout||target.year!==meta.year||
    target.driver!==meta.driver||target.year>=2026)throw new Error('Only preselected training laps are eligible.');
const track=tracks.find(t=>t.id===target.layout)!;
const car=vehicleProfiles.find(c=>c.id==='aeroFormula')!;
const record=optimizationRecordFor(track,car,'forward',source);
if(!record)throw new Error('Missing current Formula record for '+target.layout);
const road=buildTrackGeometry(track,'forward');
const {lengthM:L,corners}=road;
if(L!==target.length || target.trace.length!==Math.ceil(L/5))throw new Error('Stale road data');
const n=corners.length;
const distance=(s:number,b:number)=>Math.abs((s-b+1.5*L)%L-.5*L);
const nearest=road.samples.map(p=>{
  let r=0;
  for(let i=1;i<n;i++)if(distance(p.trackSM,corners[i].apexM)<distance(p.trackSM,corners[r].apexM))r=i;
  return r;
});
const robust=(x:number)=>Math.hypot(1,x)-1;
const sum=(a:number[])=>a.reduce((x,y)=>x+y,0);

/** Dimensionless robust errors. The local decomposition only accelerates
 * candidate generation. Acceptance always uses one complete simulated lap.
 * A binary brake signal never supplies pedal force. */
function assess(lap:LapResult){
  const parts=Array.from({length:n},terms);
  const values=Array(n).fill(0) as number[];
  const p=lap.samples,m=p.length;
  const at=(s:number)=>p[Math.round(m*s/L)%m];
  const index=(s:number)=>Math.round(road.samples.length*s/L)%road.samples.length;
  const samples=target.trace.length;
  let speed=0,throttle=0,brake=0,bands=0,shortfall=0,wheel=0;
  for(let i=0;i<samples;i++){
    const [v,t,b]=target.trace[i],a=at(i*5);
    const dv=Math.abs(v-a.speedKph),dt=Math.abs(t-a.throttlePct);
    const db=+((a.brakePct>1)!==(b>.5));
    speed+=dv;throttle+=dt;brake+=db;
    const local=parts[nearest[index(5*i)]];
    local.speed+=dv/samples;local.throttle+=dt/samples;local.brake+=db*100/samples;
    values[nearest[index(5*i)]]+=(robust(dv/9)+.53*robust(dt/25)+dt/80+.55*db)/samples;
  }
  for(const [s,cue] of target.lanes){
    const j=index(s),width=road.samples[j];
    const x=at(s).lineOffsetM;
    const pos=x/((x>=0?width.widthLeftM:width.widthRightM)-car.widthM/2);
    const edge=Math.abs(cue)===2;
    const inward=Math.sign(cue)*pos;
    const gap=Math.max(0,cue?(edge?.60:.18)-inward:Math.abs(pos)-.45);
    shortfall+=gap;
    if(!gap){bands++;parts[nearest[j]].bands++;}
    values[nearest[j]]+=.98*robust(Math.max(0,cue?(edge?.76:.30)-inward:Math.abs(pos)-.34)/.23)/target.lanes.length;
  }
  for(const [s,angle] of target.wheel){
    const delta=Math.abs(at(s).steeringWheelDeg-angle);
    wheel+=delta;parts[nearest[index(s)]].wheel+=delta/target.wheel.length;
    values[nearest[index(s)]]+=.60*robust(delta/14)/target.wheel.length;
  }
  const stops=lapBraking(lap,L),events=Object.keys(target.stops);
  let missed=0,onset=0,trough=0,release=0,recovery=0,count=0;
  for(let i=0;i<n;i++){
    const id=corners[i].id,ref=target.stops[id],actual=stops.get(id);
    if(!ref)continue;
    if(!actual){missed++;parts[i].missed++;values[i]+=1.6/events.length;continue;}
    const ds=distance(actual.onset,ref.onset),dv=Math.abs(actual.minKph-ref.minKph);
    const dt=Math.abs(actual.releaseBeforeMin-ref.releaseBeforeMin);
    const dr=Math.abs((actual.recovery??4)-(ref.recovery??4));
    onset+=ds;trough+=dv;release+=dt;recovery+=dr;count++;
    values[i]+=Math.min(1.4,.23*robust(ds/16)+.33*robust(dv/7)+.12*robust(dt/.32)+
      .11*robust((actual.brakeSeconds-ref.brakeSeconds)/.34)+.10*robust(dr/.52))/events.length;
  }
  const seconds=lap.lapTimeS;
  const cost=sum(values)+.18*robust((seconds-target.time)/(target.time*.01));
  const metrics={cost,seconds,speed:speed/samples,throttle:throttle/samples,brake:brake*100/samples,
    bands,frames:target.lanes.length,shortfall:shortfall/target.lanes.length,
    wheel:target.wheel.length?wheel/target.wheel.length:null,
    stops:events.length,missed,onset:onset/count,minKph:trough/count,release:release/count,recovery:recovery/count};
  for(let i=0;i<n;i++)parts[i].cost=values[i];
  for(let j=0;j<m;j++)parts[nearest[j]].time+=p[j].segmentTimeS;
  return {values,cost,metrics,parts};
}

type Change=Partial<LineParameters>;
type Trial=ReturnType<typeof assess>&{setup:LineSetup};
const tries:Trial[]=[];
const reserve:Trial[]=[];
let attempts=0;
const initial=simulateLap(track,car,record.setup);
if(Math.abs(initial.lapTimeS-record.optimizedTimeS)>1e-7)throw new Error('Check the base setup');
const baseline={...assess(initial),setup:record.setup};
const signature=driverSignature('pace-fit',target,record);
const output=(process.env.PACE_FIT_OUT||dir)+clip+'-fit.json';
const recheck=process.argv.includes('--recheck');
if(recheck||(process.argv.includes('--reuse')&&existsSync(output))){
  const prior=file<{signature?:string;base:string;fit:string;corners:LineSetup['corners'];
    baseline:typeof baseline.metrics;result:typeof baseline.metrics;proof:NonNullable<ReturnType<typeof confirm>>}>(output);
  if(prior.signature===signature||(!prior.signature&&recheck)){
    const setup={...record.setup,corners:prior.corners};
    const replay={...assess(simulateLap(track,car,setup)),setup};
    const proof=confirm(replay);
    const equal=(a:object,b:object)=>Object.entries(a).every(([key,value])=>{
      const saved=(b as Record<string,unknown>)[key];
      return value===saved||(typeof value==='number'&&typeof saved==='number'&&Math.abs(value-saved)<1e-7);
    });
    if(prior.base!==setupFingerprint(record.setup)||prior.fit!==setupFingerprint(setup)||
        !equal(baseline.metrics,prior.baseline)||!equal(replay.metrics,prior.result)||!proof||!equal(proof,prior.proof))
      throw new Error('Driver replay does not reproduce saved metrics or clearance for '+clip);
    if(!prior.signature)writeFileSync(output,JSON.stringify({...prior,signature},null,2)+'\n');
    console.log('Verified driver inputs, full resolution metrics and clearance',clip);
    process.exit(0);
  }
  if(recheck)throw new Error('Driver inputs changed for '+clip);
}
let best=baseline;

function trial(setup:LineSetup){
  if(setupFingerprint(setup)===setupFingerprint(best.setup))return;
  attempts++;
  let lap:LapResult;
  try{lap=simulateLap(track,car,setup);}catch(err){
    if(err instanceof Error&&/Racing spline does not fit/.test(err.message))return;
    throw err;
  }
  if(!optimizationLapIsFeasible(lap))return;
  const value={setup,...assess(lap)};
  // Retain a diverse shortlist for the independent half-metre checks.
  if(value.cost<baseline.cost && lap.lapTimeS<=initial.lapTimeS*1.04 &&
      value.metrics.missed<=baseline.metrics.missed && value.metrics.speed<=baseline.metrics.speed+.25 &&
      value.metrics.throttle<=baseline.metrics.throttle+.40 && value.metrics.brake<=baseline.metrics.brake+.5 &&
      value.metrics.bands>=baseline.metrics.bands-1 && value.metrics.shortfall<=baseline.metrics.shortfall+.005 &&
      (!value.metrics.wheel||value.metrics.wheel<=baseline.metrics.wheel!+.25)){
    tries.push(value);
    reserve.push(value);
  }
  return value;
}

const hundredths=(x:number)=>Math.round(x*100)/100;
function apply(base:LineSetup,i:number,delta:Change,targetSetup:LineSetup){
  const id=corners[i].id;
  const edits={...base.corners[id]};
  for(const key of Object.keys(delta) as (keyof LineParameters)[]){
    if(key==='straightBias'&&!straightAfter(corners,i,L))continue;
    const {min,max}=parameterRanges[key],global=base.global[key];
    const value=global+(edits[key]??0)+delta[key]!;
    const result=hundredths(Math.max(min,Math.min(max,value))-global);
    if(result)edits[key]=result;
    else delete edits[key];
  }
  if(Object.keys(edits).length)targetSetup.corners[id]=edits;
  else delete targetSetup.corners[id];
}

// Try perturbations at well-separated corners together and retain improvements
// in each neighbourhood. This makes the number of full simulations per pass
// nearly independent of the number of corners.
const patterns:Change[]=[
  {entryWidth:.08},{entryWidth:-.12},{exitWidth:.08},{exitWidth:-.12},
  {apexWidth:.08},{apexWidth:-.12},{apexShift:.04},{apexShift:-.04},
  {turnInShift:.05},{turnInShift:-.05},{exitShift:.05},{exitShift:-.05},
  {lineBias:.12},{lineBias:-.12},{straightBias:.32},{straightBias:-.32},
  {brakeUtilization:-.08},{throttleUtilization:-.02},
  {liftDistanceM:16},{throttleRiseS:.6},{throttleRiseS:-.16},
  {brakeReleaseS:.56},{brakeReleaseS:-.12},
  {apexShift:.04,turnInShift:.06,exitShift:.06},
  {apexShift:-.04,turnInShift:-.06,exitShift:-.06},
  {entryWidth:.08,exitWidth:.08,exitShift:-.04},
  {turnInShift:.06,exitShift:-.06,apexWidth:-.08},
];
const local=(a:Trial,i:number)=>a.values[i]+.33*(a.values[(i+n-1)%n]+a.values[(i+1)%n]);
function choose(){
  for(const candidate of tries)if(candidate.cost<best.cost-1e-9)best=candidate;
}
for(const scale of [1,.5,.25]){
  for(let group=0;group<3;group++){
    const seed=best;
    const indexes=corners.map((_,i)=>i).filter(i=>i%3===group);
    const proposals=new Map<number,{change:Change;gain:number}>();
    for(const pattern of patterns){
      const change:Change={};
      for(const k of Object.keys(pattern) as (keyof LineParameters)[])change[k]=hundredths(pattern[k]!*scale);
      const adjusted=structuredClone(seed.setup);
      for(const i of indexes)apply(seed.setup,i,change,adjusted);
      const test=trial(adjusted);
      if(!test)continue;
      for(const i of indexes){
        const gain=local(seed,i)-local(test,i);
        if(gain>(proposals.get(i)?.gain??.00008))proposals.set(i,{change,gain});
      }
    }
    const order=[...proposals.entries()].sort((a,b)=>b[1].gain-a[1].gain);
    // Merge, then fall back to a smaller block if neighbouring changes interact.
    for(let size=order.length;size>0;size=Math.floor(size/2)){
      const combined=structuredClone(seed.setup);
      for(const [i,{change}] of order.slice(0,size))apply(seed.setup,i,change,combined);
      const result=trial(combined);
      if(result&&result.cost<seed.cost&&tries.at(-1)===result)break;
    }
    choose();
    console.log(clip,scale,group,attempts,best.cost.toFixed(5),best.metrics.seconds.toFixed(3));
  }
}

// A move made at several disjoint corners may leave a redundant slider
// on a flat section. Remove controls that buy less than 0.002% of the
// starting objective, checking the full energy solve after each deletion.
const priority=new Map<Trial,number>();
for(const [id,row] of Object.entries(best.setup.corners)){
  for(const k of Object.keys(row) as (keyof LineParameters)[]){
    const adjusted=structuredClone(best.setup);
    delete adjusted.corners[id][k];
    if(!Object.keys(adjusted.corners[id]).length)delete adjusted.corners[id];
    const candidate=trial(adjusted);
    if(candidate&&tries.at(-1)===candidate&&candidate.cost<=best.cost+baseline.cost*.00002)best=candidate;
  }
}
// Improve the speed, throttle and brake channels together. Simultaneous
// changes at non-adjacent corners provide an estimate of each knob's cost
// in its own part of the lap. A bounded search combines the local estimates,
// then a full dynamics solve tests each of the short-listed combinations.
// The local approximation is never used to publish a result.
type Terms={time:number,speed:number,throttle:number,brake:number,wheel:number,bands:number,cost:number,missed:number};
function terms():Terms{return {time:0,speed:0,throttle:0,brake:0,wheel:0,bands:0,cost:0,missed:0};}
function plus(a:Terms,b:Terms,k=1):Terms {
  return {time:a.time+k*b.time,speed:a.speed+k*b.speed,throttle:a.throttle+k*b.throttle,
    brake:a.brake+k*b.brake,wheel:a.wheel+k*b.wheel,bands:a.bands+k*b.bands,cost:a.cost+k*b.cost,missed:a.missed+k*b.missed};
}
const total=(t:Trial)=>t.parts.reduce((a,b)=>plus(a,b),terms());
const origin=total(baseline);
const timeRange=Math.max(.25,Math.abs(initial.lapTimeS-target.time));
function rank(t:Terms,stress=1){
  const dt=Math.abs(t.time-target.time);
  const over=(x:number)=>Math.max(0,x);
  // Penalize increases in absolute error against the stock setup. A small
  // slack in the target direction reduces the influence of rounding.
  const excess=.84*over(t.throttle-origin.throttle+.03)+.42*over(t.wheel-origin.wheel+.01)
    +.42*over(t.brake-origin.brake+.02)+.14*over(t.speed-origin.speed+.02)
    +.055*over(origin.bands-t.bands)+.2*over(t.missed-origin.missed)+.27*over(dt-timeRange);
  return t.cost+.18*robust(dt/(target.time*.01))+.048*t.throttle+.022*t.speed+.018*t.brake
    +.04*t.wheel-.002*t.bands+stress*excess;
}
const improvement=(t:Trial)=>{
  const a=baseline.metrics,b=t.metrics;
  return b.speed<a.speed&&b.throttle<a.throttle&&b.brake<=a.brake&&b.bands>=a.bands&&
    b.missed<=a.missed&&b.minKph<=a.minKph&&(b.wheel??0)<=(a.wheel??0)&&
    Math.abs(b.seconds-target.time)<=timeRange;
};
function distanceTo(i:number,j:number){
  const delta=Math.abs(i-j);
  return Math.min(delta,n-delta);
}
type Option={delta:Terms,change:Change};
function proposals(seed:Trial,indices:number[],scale:number) {
  // Partition the whole lap, including the last-to-first corner interval.
  const assigned=corners.map((_,i)=>indices.reduce((a,b)=>distanceTo(i,a)<=distanceTo(i,b)?a:b));
  const buckets=indices.map(()=>[{delta:terms(),change:{}}] as Option[]);
  const seen=new Set<string>([setupFingerprint(seed.setup)]);
  function evaluate(changes:Change[],collect=true){
    const adjusted=structuredClone(seed.setup);
    for(const [k,i] of indices.entries())apply(seed.setup,i,changes[k],adjusted);
    const fingerprint=setupFingerprint(adjusted);
    if(seen.has(fingerprint))return;
    seen.add(fingerprint);
    const test=trial(adjusted);
    if(!test||!collect)return;
    const deltas=indices.map(()=>terms());
    for(let i=0;i<n;i++){
      const b=indices.indexOf(assigned[i]);
      deltas[b]=plus(deltas[b],plus(test.parts[i],seed.parts[i],-1));
    }
    for(const [k,i] of indices.entries()){
      const id=corners[i].id;
      if(JSON.stringify(seed.setup.corners[id])===JSON.stringify(adjusted.corners[id]))continue;
      buckets[k].push({delta:deltas[k],change:changes[k]});
    }
  }
  const tweaks:Change[]=[...patterns,{throttleUtilization:.03},{brakeUtilization:.04},
    {throttleRiseS:.14},{throttleRiseS:-.44},{brakeReleaseS:.16},{brakeReleaseS:-.36},
    {liftDistanceM:-24},{liftDistanceM:6}];
  for(const pattern of tweaks) {
    const change:Change={};
    for(const k of Object.keys(pattern) as (keyof LineParameters)[]){
      const raw=pattern[k]!*scale;
      change[k]=k==='liftDistanceM'?Math.round(raw):hundredths(raw);
    }
    evaluate(indices.map(()=>change));
  }
  evaluate(indices.map(i=>{
    const old=seed.setup.corners[corners[i].id]??{};
    return Object.fromEntries(Object.entries(old).map(([key,value])=>[key,-Number(value)]));
  }));
  const unique=new Set<string>();
  for(const weight of [.18,1,6]){
    type Row={guess:Terms,edits:Change[],score:number};
    let beam:Row[]=[{guess:total(seed),edits:[],score:0}];
    for(const options of buckets){
      const next:Row[]=[];
      for(const row of beam)for(const option of options){
        const guess=plus(row.guess,option.delta);
        next.push({guess,edits:[...row.edits,option.change],score:rank(guess,weight)});
      }
      next.sort((a,b)=>a.score-b.score);
      beam=next.slice(0,60);
    }
    for(const row of beam.slice(0,2)){
      const key=JSON.stringify(row.edits);
      if(unique.has(key))continue;
      unique.add(key);
      evaluate(row.edits,false);
    }
  }
}
function refine(balanced:boolean){
  if(balanced){
    // Start from the stock line when trimming a slower fit cannot recover
    // a near-stock time. Splitting up old edits can expose useful subsets.
    const old=best;
    best=baseline;
    for(const mix of [.25,.5,.75]){
      const test=structuredClone(baseline.setup);
      for(let i=0;i<n;i++){
        const edits=old.setup.corners[corners[i].id]??{};
        const scaled=Object.fromEntries(Object.entries(edits).map(([k,v])=>
          [k,k==='liftDistanceM'?Math.round(mix*Number(v)):hundredths(mix*Number(v))]));
        apply(baseline.setup,i,scaled,test);
      }
      trial(test);
    }
  }
  const score=new Map<Trial,number>();
  const get=(t:Trial)=>{
    if(!score.has(t))score.set(t,rank(total(t),balanced?5:1));
    return score.get(t)!;
  };
  for(const scale of balanced?[.7,.35,.18,.1]:[.55,.24,.12]){
    for(let group=0;group<3;group++){
      const indices=corners.map((_,i)=>i).filter(i=>i%3===group);
      proposals(best,indices,scale);
      for(const test of tries)if(get(test)<get(best))best=test;
      const b=best.metrics;
      console.log(clip,'refine',scale,group,attempts,+b.cost.toFixed(4),+b.seconds.toFixed(3),
        +b.speed.toFixed(3),+b.throttle.toFixed(3),+b.brake.toFixed(3),b.bands,b.wheel?.toFixed(3),improvement(best));
    }
  }
  const eligible=tries.filter(improvement).sort((a,b)=>get(a)-get(b));
  if(eligible.length)best=eligible[0];
  for(const [id,row] of Object.entries(best.setup.corners)){
    for(const k of Object.keys(row) as (keyof LineParameters)[]){
      const adjusted=structuredClone(best.setup);
      delete adjusted.corners[id][k];
      if(!Object.keys(adjusted.corners[id]).length)delete adjusted.corners[id];
      const candidate=trial(adjusted);
      if(candidate&&tries.at(-1)===candidate&&improvement(candidate)&&get(candidate)<=get(best)+baseline.cost*.0004)
        best=candidate;
    }
  }
  if(!improvement(best))return;
  for(const t of tries)if(improvement(t))priority.set(t,1/(1+get(t)));
  priority.set(best,2);
  return verified(true);
}
function confirm(trial:Trial){
  const times=[],clearances=[];
  for(const spacingM of [1,.5]){
    const lap=simulateLap(track,car,trial.setup,{spacingM});
    if(!optimizationLapIsFeasible(lap))return;
    const audit=auditTrajectory(track,car,lap,{spacingM});
    if(!audit.passed||audit.minimumClearanceM<.25)return;
    times.push(lap.lapTimeS);clearances.push(audit.minimumClearanceM);
  }
  if(!optimizationResolutionIsStable(times[0],times[1]))return;
  return {denseS:times[1],clearanceM:Math.min(...clearances)};
}
function verified(joint:boolean){
  const seen=new Set<string>();
  for(const candidate of tries.sort((a,b)=>(priority.get(b)??0)-(priority.get(a)??0)||a.cost-b.cost)){
    const key=setupFingerprint(candidate.setup);
    if(seen.has(key)||(joint&&!improvement(candidate)))continue;
    seen.add(key);
    let proof:ReturnType<typeof confirm>;
    try{proof=confirm(candidate);}catch(err){
      if(err instanceof Error&&/Racing spline does not fit/.test(err.message))continue;
      throw err;
    }
    if(!proof)continue;
    return {candidate,proof,key};
  }
}

// If a tightly matched lap has no joint winner, identify changes that solve
// different parts of the problem. A whole-lap trial at a single corner
// measures its effect on the next straight, braking minima and wheel inputs.
// Combine these estimates with a bounded beam. Only ordinary lap simulations
// can enter the shortlist, and the acceptance and clearance tests stay fixed.
function localRepair(){
  priority.clear();
  tries.length=0;
  tries.push(...reserve);
  const prior=verified(true);
  if(prior)return prior;
  best=baseline;
  const a=baseline.metrics;
  const values=(t:Trial)=>{
    const b=t.metrics;
    return [b.cost-a.cost,b.speed-a.speed,b.throttle-a.throttle,b.brake-a.brake,
      a.bands-b.bands,b.missed-a.missed,b.minKph-a.minKph,(b.wheel??0)-(a.wheel??0),
      b.seconds-a.seconds,b.shortfall-a.shortfall];
  };
  const over=(x:number)=>Math.max(0,x);
  function loss(v:number[],pressure:number){
    const [cost,speed,gas,brake,lanes,missing,minimum,wheel,time,band]=v;
    const delay=over(Math.abs(time+a.seconds-target.time)-timeRange);
    const debt=over(cost)+.12*over(speed)+.22*over(gas)+.1*over(brake)+
      .075*over(lanes)+.8*over(missing)+.06*over(minimum)+.14*over(wheel)+
      .8*delay+2*over(band-.005);
    return pressure*debt+cost+.01*speed+.03*gas+.014*brake+.008*wheel+.01*minimum+.006*lanes;
  }

  const measured=new Map<string,Trial>();
  const zero=values(baseline);
  const options=corners.map((_,i)=>{
    const out=[{change:{} as Change,delta:zero}];
    const moves:Change[]=[{apexShift:.01},{apexShift:-.01},{turnInShift:.02},{turnInShift:-.02},
      {exitShift:.02},{exitShift:-.02},{entryWidth:.03},{entryWidth:-.03},
      {apexWidth:.03},{apexWidth:-.03},{exitWidth:.03},{exitWidth:-.03},
      {lineBias:.03},{lineBias:-.03},{throttleRiseS:-.06},{throttleRiseS:.08},
      {brakeReleaseS:-.05},{brakeReleaseS:.05},{throttleUtilization:-.01},
      {brakeUtilization:-.01},{liftDistanceM:3}];
    for(const change of moves){
      const line=structuredClone(baseline.setup);
      apply(baseline.setup,i,change,line);
      const key=setupFingerprint(line);
      if(measured.has(key))continue;
      const entry=trial(line);
      if(!entry)continue;
      measured.set(key,entry);
      out.push({change,delta:values(entry)});
    }
    return out;
  });
  type State={edits:Change[],value:number[],score:number};
  for(const weight of [1,6,40,300]){
    let beam:State[]=[{edits:[],value:zero,score:0}];
    for(const choices of options){
      const next:State[]=[];
      for(const row of beam)for(const {change,delta} of choices){
        const value=row.value.map((v,i)=>v+delta[i]);
        next.push({edits:[...row.edits,change],value,score:loss(value,weight)});
      }
      next.sort((a,b)=>a.score-b.score);
      beam=next.slice(0,60);
    }
    for(const {edits} of beam.slice(0,12)){
      const setup=structuredClone(baseline.setup);
      edits.forEach((change,i)=>apply(baseline.setup,i,change,setup));
      const key=setupFingerprint(setup);
      if(measured.has(key))continue;
      const test=trial(setup);
      if(test)measured.set(key,test);
    }
  }
  console.log(clip,'joint recovery',attempts,tries.filter(improvement).length,'eligible');
  return verified(true);
}

// The exploration pass supplies a seed, never a UI preset. Re-run with a
// stronger penalty starting at the stock line if the first pass cannot
// preserve speed, pedal, wheel, lane and time constraints simultaneously.
priority.set(best,1);
const seed=verified(false);
function search(start:Trial,balanced:boolean){
  best=start;
  tries.length=0;
  tries.push(start);
  priority.clear();
  return refine(balanced);
}
const solution=(seed&&(search(seed.candidate,false)??search(seed.candidate,true)))??localRepair();
if(!solution)throw new Error('No verified joint improvement for '+clip);
const {candidate,proof,key}=solution;
const row={clip,signature,layout:track.id,year:target.year,driver:target.driver,referenceS:target.time,attempts,
  base:setupFingerprint(record.setup),fit:key,corners:candidate.setup.corners,proof,
  baseline:baseline.metrics,result:candidate.metrics};
writeFileSync(output,JSON.stringify(row,null,2)+'\n');
console.log(clip,JSON.stringify(row));
