/** Optional single-turn experiments, separate from the time search and
 * from the driver fit whose acceptance criteria couple the entire lap.
 * For a missed or shallow slowdown, try legal, editable turn controls.
 * Recompute the complete lap. Never prescribe speed or pedal samples. */
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {simulateLap,buildTrackGeometry,parameterRanges} from '../src/model/engine';
import {optimizationLapIsFeasible,optimizationResolutionIsStable} from '../src/model/optimizer';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {setupFingerprint,type OptimizationCatalog} from '../src/model/optimizationCatalog';
import type {LapResult,LineSetup,LineParameters} from '../src/model/schema';
import type {BrakingEvent} from '../src/lib/paceStops';
import {eligibleClips} from './driver-sources';

type Target={layout:string;key:string;year:number;driver:string;length:number;
  trace:number[][];stops:Record<string,BrakingEvent>;lanes:number[][]};
type Delta=Partial<LineParameters>;
const read=<T>(path:string):T=>JSON.parse(readFileSync(path,'utf8'));
const catalog=process.env.PACE_CATALOG?read<OptimizationCatalog>(process.env.PACE_CATALOG):undefined;
const car=vehicleProfiles.find(c=>c.id==='aeroFormula')!;
const additions=read<{layouts:Record<string,unknown>}>('data-sources/season26/calendar.json').layouts;
const folder='qa/pace/braking-trials';
const clips=Object.entries(eligibleClips).filter(([,v])=>v.layout in additions);
const requested=process.argv.slice(2).filter(a=>!a.startsWith('--'));
const reuse=process.argv.includes('--reuse');
const near=(d:number,n:number)=>d-n*Math.round(d/n);
const sum=(a:number[])=>a.reduce((u,v)=>u+v,0);
const shape:Delta[]=[];
for(const sign of [-1,1]){
  for(const amount of [.02,.04,.06,.09,.13])shape.push({apexShift:sign*amount});
  for(const amount of [.04,.08,.12,.18]){
    shape.push({turnInShift:sign*amount},{exitShift:sign*amount},{lineBias:sign*amount});
  }
  for(const amount of [.04,.08]){
    shape.push({entryWidth:sign*amount},{apexWidth:sign*amount},{exitWidth:sign*amount});
  }
}
shape.push({entryWidth:-.18},{exitWidth:-.18},{apexWidth:-.18});
mkdirSync(folder,{recursive:true});
if(requested.some(k=>!clips.some(([tag])=>tag===k)))throw new Error('Unknown braking trial');
const source=readFileSync('scripts/season-braking.ts');
for(const [clip,meta] of clips){
  if(requested.length&&!requested.includes(clip))continue;
  const target=read<Target>('qa/pace/drivers/'+clip+'.json');
  if(meta.layout!==target.layout||meta.driver!==target.driver||meta.year!==target.year||
      target.key!==clip||meta.role!=='guide'||meta.year>=2026)throw new Error('Expected a current guide lap');
  const track=tracks.find(t=>t.id===target.layout)!;
  const stock=optimizationRecordFor(track,car,'forward',catalog);
  if(!stock||target.length!==track.lengthM)throw new Error('Verify current track and car at '+clip);
  const setup=stock.setup;
  const base=setupFingerprint(setup);
  const file=folder+'/'+clip+'.json';
  const signature=createHash('sha256').update(source).update(JSON.stringify([target,base,
    stock.trackFingerprint,stock.vehicleFingerprint,stock.optimizedTimeS])).digest('hex');
  if(reuse&&existsSync(file)&&read<{signature:string}>(file).signature===signature)continue;
  const original=simulateLap(track,car,setup);
  const L=track.lengthM;
  const current=buildTrackGeometry(track,'forward');
  if(Math.abs(stock.optimizedTimeS-original.lapTimeS)>1e-7)throw new Error('Stale base '+clip);
  const selected=[];
  const screened=[];
  for(const [turn,obs] of Object.entries(target.stops)){
    const ref=obs.onset+obs.lead;
    const rows=target.trace.map(([v,t,b],i)=>({s:i*5,v,t,brake:b>.5,d:near(i*5-ref,L)}))
      .filter(r=>r.d>=-obs.lead-30&&r.d<=115);
    const lanes=target.lanes.filter(([s])=>near(s-ref,L)>=-obs.lead-30&&near(s-ref,L)<=115);
    const trough=rows.filter(r=>r.d>=-60&&r.d<=100);
    const observed=Math.min(...trough.map(r=>r.v));
    if(!trough.length||rows.length<10||!Number.isFinite(observed))throw new Error('Incomplete stop');
    function metrics(lap:LapResult){
      const at=(s:number)=>lap.samples[Math.round(s*lap.samples.length/L)%lap.samples.length];
      const minimum=Math.min(...trough.map(r=>at(r.s).speedKph));
      const average=(f:(r:typeof rows[number])=>number)=>sum(rows.map(f))/rows.length;
      const speed=average(r=>Math.abs(at(r.s).speedKph-r.v));
      const throttle=average(r=>Math.abs(at(r.s).throttlePct-r.t));
      const brake=average(r=>100*+((at(r.s).brakePct>1)!==r.brake));
      const missed=rows.every(r=>at(r.s).brakePct<=1);
      let hits=0;
      for(const [s,cue] of lanes){
        const x=at(s).lineOffsetM;
        const r=current.samples[Math.round(s*current.samples.length/L)%current.samples.length];
        const f=x/((x>=0?r.widthLeftM:r.widthRightM)-car.widthM/2);
        hits+=+(cue?f*Math.sign(cue)>=(Math.abs(cue)===2?.60:.18):Math.abs(f)<=.45);
      }
      return {minimum,speed,throttle,brake,hits,missed};
    }
    const before=metrics(original);
    const gap=before.minimum-observed;
    if(gap<15)continue;
    const seen=new Set<string>();
    type Trial={loss:number;change:Delta;after:ReturnType<typeof metrics>;seconds:number};
    const trials:Trial[]=[],frontier:Trial[]=[];
    const withDelta=(change:Delta):LineSetup=>({...setup,corners:{...setup.corners,[turn]:change}});
    function propose(change:Delta){
      for(const k of Object.keys(change) as (keyof LineParameters)[]){
        const value=setup.global[k]+change[k]!;
        if(value<parameterRanges[k].min-1e-7||value>parameterRanges[k].max+1e-7)return;
      }
      const key=JSON.stringify(change,Object.keys(change).sort());
      if(seen.has(key))return;
      seen.add(key);
      let lap:LapResult;
      try{lap=simulateLap(track,car,withDelta(change));}
      catch(e){if(e instanceof Error&&/Racing spline does not fit/.test(e.message))return;throw e;}
      const delay=lap.lapTimeS-original.lapTimeS;
      if(delay>1.2||!optimizationLapIsFeasible(lap))return;
      const after=metrics(lap);
      const residual=Math.abs(after.minimum-observed);
      // Prefer a plausible brake event and a smaller error at fixed stations.
      // Lane measurements are coarse. Allow at most one lost half-second vote.
      const loss=after.speed+.48*residual+.36*after.throttle+.31*after.brake+
        1.4*(lanes.length-after.hits)+2*Math.max(0,delay);
      const penalty=Math.max(0,after.speed-before.speed+1.5)*2+Math.max(0,after.throttle-before.throttle)
        +Math.max(0,after.brake-before.brake)+Math.max(0,before.hits-1-after.hits)*4+Number(after.missed)*5;
      frontier.push({loss:loss+penalty,change,after,seconds:lap.lapTimeS});
      if(residual>gap*.67||after.speed>before.speed-1.5||after.missed||after.hits<before.hits-1)return;
      trials.push({loss,change,after,seconds:lap.lapTimeS});
    }
    for(const d of shape)propose(d);
    // Refine only near the three most promising moves. All edits use the
    // regular controls at one corner and are reversible in the viewer.
    for(const {change} of trials.sort((a,b)=>a.loss-b.loss).slice(0,3)){
      const k=Object.keys(change)[0] as keyof LineParameters;
      for(const d of [-.02,-.01,.01,.02])propose({[k]:Math.round((change[k]!+d)*100)/100});
      for(const more of [{liftDistanceM:10},{brakeUtilization:-.05},{throttleRiseS:-.12},
        {throttleRiseS:.24},{brakeReleaseS:-.1},{brakeReleaseS:.22}]){
        propose({...change,...more});
      }
    }
    function *ordered(){
      const compare=(a:Trial,b:Trial)=>a.loss-b.loss;
      yield* trials.splice(0).sort(compare);
      // When no single-axis move survives, explore combinations of steering
      // and pedal changes near the frontier. A beam of three distinct seeds
      // can escape a poor local fit. Acceptance and audits remain unchanged.
      for(const step of [6,3,1]){
        const parents:Trial[]=[];
        const axes=new Set<string>();
        for(const t of frontier.sort(compare)){
          const family=Object.keys(t.change).sort().join('/');
          if(axes.has(family))continue;
          parents.push(t);
          axes.add(family);
          if(parents.length===3)break;
        }
        const stride:Partial<LineParameters>={turnInShift:1,apexShift:1,exitShift:1,lineBias:1.5,
          entryWidth:1,apexWidth:1,exitWidth:1,throttleUtilization:.5,
          brakeUtilization:1,throttleRiseS:5,brakeReleaseS:4,liftDistanceM:2};
        for(const {change} of parents){
          for(const k of Object.keys(stride) as (keyof LineParameters)[]){
            for(const sign of [-1,1]){
              const nudge=sign*Math.max(1,Math.round(step*stride[k]!))*parameterRanges[k].step;
              const updated={...change,[k]:Math.round(((change[k]??0)+nudge)*100)/100};
              if(!updated[k])delete updated[k];
              if(Object.keys(updated).length)propose(updated);
            }
          }
        }
        yield* trials.splice(0).sort(compare);
      }
    }
    let approved=false;
    for(const item of ordered()){
      const {change,seconds,after}=item;
      if(after.throttle>before.throttle+.01||after.brake>before.brake+.01)continue;
      const variant=withDelta(change);
      const fine=simulateLap(track,car,variant);
      let dense:LapResult;
      try{dense=simulateLap(track,car,variant,{spacingM:.5});}
      catch(e){if(e instanceof Error&&/Racing spline does not fit/.test(e.message))continue;throw e;}
      if(!optimizationResolutionIsStable(seconds,dense.lapTimeS)||!optimizationLapIsFeasible(dense))continue;
      const proof=[auditTrajectory(track,car,fine,{spacingM:1}),auditTrajectory(track,car,dense,{spacingM:.5})];
      if(proof.some(a=>!a.passed||a.minimumClearanceM<.25))continue;
      const denseResult=metrics(dense);
      if(denseResult.speed>=before.speed||Math.abs(denseResult.minimum-observed)>=gap*.8)continue;
      const path=folder+'/'+clip+'-'+turn+'.f64';
      writeFileSync(path,new Uint8Array(Float64Array.from(fine.samples.flatMap(s=>[s.x,s.y])).buffer));
      const fit=setupFingerprint(variant);
      selected.push({turn,fit,change,seconds,delay:seconds-original.lapTimeS,observed,before,after,
        denseS:dense.lapTimeS,clearanceM:Math.min(...proof.map(p=>p.minimumClearanceM)),
        stationM:ref%L,startM:(obs.onset-30+L)%L,endM:(ref+115)%L,labels:lanes.length});
      approved=true;
      break;
    }
    screened.push({turn,observed,before,trials:seen.size,approved});
    console.log(clip,turn,'stock / observed',before.minimum.toFixed(1),observed.toFixed(1),seen.size,
      approved?selected.at(-1)?.after.minimum.toFixed(1):'no joint gain');
  }
  writeFileSync(file,JSON.stringify({clip,layout:meta.layout,driver:meta.driver,year:meta.year,base,
    signature,screened,selected},null,2)+'\n');
}
