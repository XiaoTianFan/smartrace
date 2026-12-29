import {lineSamples} from '../model/lineSeries';
import type {LapResult} from '../model/schema';

export type MetricKey='speedKph'|'throttlePct'|'brakePct'|'steeringWheelDeg';
type Trace={scale:string;path:string};
const laps=new WeakMap<LapResult,{x:string[];traces:Map<MetricKey,Trace>}>();

/** Emit the same piecewise-constant pedal steps and interpolated steering /
 * speed traces across the lap seam. Remove only redundant horizontal
 * segments at the SVG's own precision. Even maximum zoom keeps each change.
 */
export function telemetryTrace(lap:LapResult,key:MetricKey,min:number,max:number,y0:number,y1:number){
  const samples=lineSamples(lap);
  let saved=laps.get(lap);
  if(!saved){
    saved={x:samples.map(s=>s.progress.toFixed(7)),traces:new Map()};
    laps.set(lap,saved);
  }
  const scale=[min,max,y0,y1].join('/');
  const previous=saved.traces.get(key);
  if(previous?.scale===scale)return previous.path;
  const pedal=key==='brakePct'||key==='throttlePct';
  const value=(v:number)=>(y1-(Math.max(min,Math.min(max,v))-min)/(max-min)*(y1-y0)).toFixed(2);
  const {x}=saved;
  const first=value(samples[0][key]);
  let last=first,flat=false;
  const commands=['M'+x[0]+','+first];
  for(let i=1;i<samples.length;i++){
    const y=value(samples[i][key]);
    if(y===last){flat=true;continue}
    if(pedal)commands.push('H'+x[i]+'V'+y);
    else{
      if(flat)commands.push('H'+x[i-1]);
      commands.push('L'+x[i]+','+y);
    }
    last=y;flat=false;
  }
  if(!pedal&&flat)commands.push('H'+x[x.length-1]);
  commands.push(pedal?'H1V'+first:'L1,'+first);
  const path=commands.join('');
  saved.traces.set(key,{scale,path});
  return path;
}
