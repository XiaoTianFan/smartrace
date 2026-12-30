import {useI18n} from '../i18n';
import type {BrakingEvent} from '../lib/paceStops';

export type QualifyingStop = BrakingEvent & {
  n:number; returns?:number;
  bands?:Partial<Record<keyof BrakingEvent,number[]>>;
};

export function BrakingComparison({name,field,stop,length,onSeek,driver,pending}:{
  pending?:boolean;
  driver?:string;
  name:string;
  field:QualifyingStop;
  stop?:BrakingEvent;
  length:number;
  onSeek:(progress:number)=>void;
}){
  const {t}=useI18n();
  const seconds=(x:number)=>x.toFixed(2)+' s';
  const station=(x:number)=>Math.round(x)+' m';
  const speed=(x:number)=>Math.round(x)+' km/h';
  const row=(label:string,key:keyof BrakingEvent,format:(x:number)=>string)=>{
    const current=stop?.[key],median=field[key];
    const band=field.bands?.[key];
    return <tr>
      <th scope="row">{t(label)}</th>
      <td>{current===undefined?'—':format(current)}</td>
      <td>{median===undefined?'—':format(median)}
        {band&&<small>{format(band[0]).split(' ')[0]}–{format(band[1])}</small>}
      </td>
    </tr>;
  };
  return <section className="braking-comparison">
    <div className="position-label">
      <strong>{t(name)} · {t('Braking and exit')}</strong>
      <span>{driver??t('{n} laps',{n:field.n})}</span>
    </div>
    <table className="qualifying-comparison">
      <thead><tr><th scope="col">{t('Metric')}</th><th scope="col">{t('Candidate')}</th><th scope="col">{driver??t('Field median')}</th></tr></thead>
      <tbody>
        {row('Approach speed','approachKph',speed)}
        {row('Brake point','onset',station)}
        {row('To minimum speed','lead',station)}
        {row('Time on brakes','brakeSeconds',seconds)}
        {row('Release to minimum','releaseBeforeMin',seconds)}
        {row('Minimum speed','minKph',speed)}
        {row('Back to full throttle','recovery',seconds)}
      </tbody>
    </table>
    {stop?<button className="pace-jump" type="button" disabled={pending} onClick={()=>onSeek(stop.onset/length)}>
      {t('Go to brake point · {distance}',{distance:station(stop.onset)})}
    </button>:<p>{t('No sustained brake application matched this turn on your line.')}</p>}
    {field.bands&&<p>{t('The range beneath each median spans the middle 50% of the recorded values.')}</p>}
    <p>{t('A positive release means the brakes came off before minimum speed. Recovery measures time from that minimum to 98% throttle within four seconds.')}</p>
    {driver?field.recovery===undefined&&<p>{t('This driver did not reach full throttle in the four-second window.')}</p>:field.recovery===undefined?
       <p>{t('At most half the laps returned to full throttle in time to report a typical exit.')}</p>:
       field.returns!==field.n&&<p>{t('Full throttle was reached on {n} laps within that window.',{n:field.returns??0})}</p>}
  </section>;
}
