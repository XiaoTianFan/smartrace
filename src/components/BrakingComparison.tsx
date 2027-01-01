import {useI18n} from '../i18n';
import {approachAtBoard} from '../lib/venueMarkers';
import type {BrakingEvent} from '../lib/paceStops';

export type QualifyingStop = BrakingEvent & {
  n:number; returns?:number;
  bands?:Partial<Record<keyof BrakingEvent,number[]>>;
};

export function BrakingComparison({name,field,stop,nearby,length,onSeek,driver,year,pending,trackId,turn,watch}:{
  trackId:string;
  turn:string;
  watch?:(progress:number)=>void;
  pending?:boolean;
  driver?:string;
  year:string|number;
  name:string;
  field:QualifyingStop;
  stop?:BrakingEvent;
  nearby?:string;
  length:number;
  onSeek:(progress:number)=>void;
}){
  const {t}=useI18n();
  const starts=field.bands?.onset;
  const dispersed=!driver&&starts&&starts[1]-starts[0]>70;
  const board=!dispersed&&stop&&watch?approachAtBoard(trackId,length,turn,field.onset,stop.onset):undefined;
  const offset=(delta:number)=>Math.abs(delta)<15?t('Near board'):
    t(delta<0?'≈{m} m before':'≈{m} m after',{m:Math.round(Math.abs(delta)/10)*10});
  const seconds=(x:number)=>x.toFixed(2)+' s';
  const station=(x:number)=>Math.round(x)+' m';
  const speed=(x:number)=>Math.round(x)+' km/h';
  const row=(label:string,key:keyof BrakingEvent,format:(x:number)=>string)=>{
    const current=dispersed?undefined:stop?.[key],median=field[key];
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
      <strong>{name} · {t('Braking and exit')}</strong>
      <span>{driver?driver+' '+year:'Q3 '+year+' · '+t('{n} laps',{n:field.n})}</span>
    </div>
    {dispersed?<p>{t('The middle half of brake points spans over 70 m. These laps may use different stops. Select an individual lap to compare.')}</p>:nearby&&<p>{t('Your line brakes for {turn}. Its slowdown overlaps this one, so both appear here.',{turn:nearby})}</p>}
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
    {dispersed?null:stop?<button className="pace-jump" type="button" disabled={pending} onClick={()=>onSeek(stop.onset/length)}>
      {t('Go to brake point · {distance}',{distance:station(stop.onset)})}
    </button>:<p>{t('No single stop on your line matches this approach. Check the chart for separate brake inputs.')}</p>}
    {board&&watch&&<details className="board-approach" key={turn}>
      <summary>
        <span className="board-face" data-tone={board.tone}>{board.distanceM}</span>
        {t('Brake point vs. board')} · {t(board.side==='both'?'Both sides':board.side==='left'?'Left side':'Right side')}
      </summary>
      <div className="board-offsets">
        <span>{t('Candidate')}<strong>{offset(board.candidateM)}</strong></span>
        <span>{driver??t('Field median')}<strong>{offset(board.referenceM)}</strong></span>
      </div>
      <p>{t('The {sign} m sign is near {station} m in this scene. Its position is estimated from video and can change between events.',{sign:board.distanceM,station:Math.round(board.stationM)})}</p>
      <button type="button" className="board-watch" disabled={pending} onClick={()=>watch(board.begin)}>
        {t('Watch approach in 3D')}
      </button>
    </details>}
    {field.bands&&<p>{t('The range beneath each median spans the middle 50% of the recorded values.')}</p>}
    <p>{t('A positive release means the brakes came off before minimum speed. Recovery measures time from that minimum to 98% throttle within four seconds.')}</p>
    {driver?field.recovery===undefined&&<p>{t('This driver did not reach full throttle in the four-second window.')}</p>:field.recovery===undefined?
       <p>{t('At most half the laps returned to full throttle in time to report a typical exit.')}</p>:
       field.returns!==field.n&&<p>{t('Full throttle was reached on {n} laps within that window.',{n:field.returns??0})}</p>}
  </section>;
}
