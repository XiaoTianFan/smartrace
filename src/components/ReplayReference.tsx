import {memo} from 'react';
import {useI18n} from '../i18n';
import type {LapResult} from '../model/schema';
import type {PaceTarget} from '../lib/replayLink';

/** Immutable copy of the two series already plotted by the chart. A pin
 * belongs to one solved lap and can never supply data to the simulation. */
export interface ReplayTrace {
  lap:LapResult;
  title:string;
  source:string;
  channel:NonNullable<PaceTarget['channel']>;
  units:string;
  target:PaceTarget;
  model:readonly number[];
  observed:readonly (number|null)[];
}
export type WatchTrace=(trace:ReplayTrace,progress:number)=>void;

/** Chart samples represent centred 20 m bins of study distance, not
 * elapsed time, driven distance, or an interpolated instantaneous command. */
export function traceStation(progress:number,count:number){
  return ((Math.round(progress*count)%count)+count)%count;
}

/** The chart and the cockpit share display precision. A trace can cross
 * zero within a bin even when the driver is holding the wheel straight. */
export function traceReading(channel:ReplayTrace['channel'],value:number|null){
  if(value==null)return '—';
  const tenths=channel==='turning';
  const centred=Math.abs(value)<(tenths ? .05 : .5);
  return (centred?0:value).toFixed(tenths?1:0);
}

function horizon(trace:ReplayTrace,bin:number){
  const points=Array.from({length:19},(_,i)=>{
    const k=(bin+i-9+trace.model.length)%trace.model.length;
    return {x:2+5*i,model:trace.model[k],real:trace.observed[k]};
  });
  const values=points.flatMap(p=>p.real==null?[p.model]:[p.model,p.real]);
  const fraction=['throttle','braking','wing'].includes(trace.channel);
  const hi=fraction?100:Math.max(...values),lo=fraction?0:Math.min(...values);
  const pad=Math.max(.5,(hi-lo)*.08);
  const y=(v:number)=>36-32*(v-lo+pad)/(hi-lo+2*pad);
  const path=(k:'model'|'real')=>points.map((p,i)=>{
    const v=p[k];
    return v==null?'':(i===0||points[i-1][k]==null?'M':'L')+p.x+' '+y(v).toFixed(1);
  }).join(' ');
  return <svg aria-hidden="true" viewBox="0 0 94 40" fill="none" className="trace-horizon">
    <path d="M47 0V40" stroke="#ffffff66"/>
    {(['real','model'] as const).map(k=><g key={k} color={k==='real'?'#89cfff':'var(--candidate)'}>
      <path d={path(k)} stroke="currentColor" strokeWidth="1.6"/>
      {points[9][k]!=null&&<circle cx="47" cy={y(points[9][k])} r="2.4" fill="currentColor"/>}
    </g>)}
  </svg>;
}

export const ReplayReference=memo(function ReplayReference({trace,bin,inspect,remove}:{
  trace:ReplayTrace;bin:number;inspect:()=>void;remove:()=>void;
}){
  const {t}=useI18n();
  const format=(value:number|null)=>traceReading(trace.channel,value);
  return <div className="replay-reference" role="group" aria-label={t('Qualifying comparison by distance')}>
    <button type="button" className="trace-examine" onClick={inspect} aria-label={t('Inspect this section in the chart')}
      title={t('Inspect this section in the chart')}>
      {horizon(trace,bin)}
      <span className="trace-kind">{t(trace.title)} {trace.units} · 20 m</span>
      <span className="trace-simulated"><span>{t('Candidate')}</span><b>{format(trace.model[bin])}</b></span>
      <span className="trace-source"><span>{trace.source}</span><b>{format(trace.observed[bin])}</b></span>
    </button>
    <button type="button" className="trace-close" aria-label={t('Remove qualifying comparison')} onClick={remove}>×</button>
  </div>;
});
