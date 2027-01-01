import type {LapResult} from '../model/schema';
import {sampleLapAtProgress} from '../model/engine';

/** Milliseconds between adjacent stations. The sum is the published lap
 * time, with each sector anchored before resampling the feed. */
export interface LapClock {
  year:number;
  driver:string;
  dt:number[];
  /** Mean absolute longitudinal mismatch against the held-out XY trace.
   * Null means the lap is timed but lacks a crossing. No key on older data. */
  positionMAEM?:number|null;
}
export interface ClockPage {length:number;laps:LapClock[];pooledYears?:number[]}
export type ClockFilter={year?:number;driver?:string};

export async function readClocks(layout:string):Promise<ClockPage>{
  const part=await import(`../data/elapsed/${layout}.json`);
  return part.default;
}

/** Match the field shown in the speed chart. Newly added circuits use
 * available 2024–25 laps. Older pages specify their own qualifying years,
 * including 2023 for Yas Marina. 2026 is always a separate field. */
export function selectClocks(page:ClockPage,filter:ClockFilter){
  const {driver,year}=filter;
  const pool=page.pooledYears??[2024,2025];
  return page.laps.filter(r=>(year?r.year===year:pool.includes(r.year))&&(!driver||r.driver===driver));
}

function quantile(ordered:number[],p:number){
  const x=(ordered.length-1)*p,i=Math.floor(x);
  return ordered[i]+(x-i)*(ordered[Math.ceil(x)]-ordered[i]);
}

function elapsed(dt:number[],origin:number){
  const times=[0];
  for(let j=0;j<dt.length;j++)times.push(times[j]+dt[(origin+j)%dt.length]);
  return times;
}

/** Use the replay's own road coordinate and clock, including at the seam.
 * Both the section chart and the 3D pin need n+1 points for a full cycle. */
export function modelClock(lap:LapResult,n:number,start:number){
  const origin=(start%n+n)%n;
  const base=sampleLapAtProgress(lap,origin/n).timeS;
  const values=[0];
  for(let i=1;i<n;i++){
    const j=origin+i;
    values.push(sampleLapAtProgress(lap,(j%n)/n).timeS+(j>=n?lap.lapTimeS:0)-base);
  }
  values.push(lap.lapTimeS);
  return values;
}

export function compareClocks(model:number[],rows:LapClock[],start:number,span:number){
  const n=model.length-1;
  if(!rows.length||rows.some(c=>c.dt.length!==n)||span<1||span>n)return;
  const origin=(start%n+n)%n;
  const laps=rows.map(r=>elapsed(r.dt,origin));
  // Subtract integer milliseconds before interpolating field quartiles.
  const ordered=(i:number,j=0)=>laps.map(v=>v[i]-v[j]).sort((a,b)=>a-b);
  const seconds=(a:number[],p:number)=>quantile(a,p)/1000;
  const stations=model.map((_,i)=>ordered(i));
  const observed=stations.map(a=>seconds(a,.5));
  const gap=model.map((t,i)=>t-observed[i]);
  // Spread in reference time relative to the reference median. Thus a
  // point inside the band means its elapsed time is in the middle half.
  const lower=stations.map((a,i)=>seconds(a,.25)-observed[i]);
  const upper=stations.map((a,i)=>seconds(a,.75)-observed[i]);
  const width=Math.min(span,10);
  // First subtract on each actual lap. Subtracting two field medians can
  // silently mix different drivers, especially through a braking zone.
  const windows=Array.from({length:span-width+1},(_,i)=>{
    const end=i+width;
    const field=ordered(end,i);
    const time=model[end]-model[i];
    const median=seconds(field,.5);
    return {start:i,end,time,median,seconds:time-median};
  });
  const sorted=windows.slice().sort((a,b)=>a.seconds-b.seconds);
  const gain=sorted[0].seconds<-.0005?sorted[0]:undefined;
  const loss=sorted.at(-1)!.seconds>.0005?sorted.at(-1):undefined;
  const scale=Math.max(...[gap,lower,upper].flatMap(v=>v.slice(0,span+1).map(Math.abs)));
  const step=scale<.2 ? .05 : scale<=1 ? .1 : scale<=3 ? .25 : .5;
  const limit=step*Math.max(1,Math.ceil(scale/step));
  const errors=rows.flatMap(r=>typeof r.positionMAEM==='number'?[r.positionMAEM]:[]);
  const positions=rows.some(r=>r.positionMAEM!==undefined)?{
    total:rows.length,checked:errors.length,
    mean:errors.length?errors.reduce((s,m)=>s+m,0)/errors.length:null,
  }:undefined;
  return {origin,model,observed,gap,lower,upper,limit,gain,loss,windows,positions};
}

/** Keep the candidate interval fixed. Shift only the measured comparison
 * one bin either way. No wrapping past the ends of the visible section. */
export function intervalSensitivity(windows:{time:number;median:number}[],index:number){
  const sample=windows[index];
  if(!sample)return;
  const offsets=[-1,0,1].map(d=>windows[index+d]?sample.time-windows[index+d].median:null);
  const direction=(v:number)=>Math.abs(v)<.0005?0:Math.sign(v);
  const aligned=direction(sample.time-sample.median);
  return {
    offsets,
    changes:offsets.some(v=>v!==null&&direction(v)!==aligned),
    both:offsets.every(v=>v!==null),
  };
}
