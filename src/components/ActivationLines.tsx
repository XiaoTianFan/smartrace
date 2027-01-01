import {useI18n} from '../i18n';
import {activationSurvey} from '../lib/activationMarks';
import {hasDeployment} from '../lib/wingStatus';
import type {LapResult,VehicleProfile} from '../model/schema';
import readings from '../data/activation-readings.json';

const values = readings as Record<string, Record<string,number[]>[]>;
const metres = (m:number) => (m<0?'−':m>0?'+':'')+Math.abs(m)+' m';

interface LinesProps {
  lap:LapResult;
  length:number;
  vehicle:VehicleProfile;
  year?:number;
  driver?:string;
  years:string|number;
  pending?:boolean;
  watch?:(progress:number)=>void;
  onSeek:(progress:number)=>void;
}

export function ActivationLines({lap,length,vehicle,year,driver,years,pending,watch,onSeek}:LinesProps) {
  const {t,locale}=useI18n();
  const survey=activationSurvey(lap.trackId,lap.direction);
  if (!survey || lap.vehicleId!=='aeroFormula') return null;
  const straight=survey.plan===2026;
  const key=year ? String(year)+(driver??'') : 'pooled';
  const reference=driver ? driver+' '+year : 'Q3 '+years;
  const live=hasDeployment(lap,vehicle);
  const changed=lap.trackId==='miami-gp'||lap.trackId==='shanghai-gp';
  return <section className={'pace-lines'+(straight?' sm-lines':'')}>
    <h4>{t(straight?'Straight Mode':'DRS activation')} <span>FIA · {survey.plan}</span></h4>
    <div className="line-head">
      <span>{t('Line at')}</span>
      {straight?<span>{t('Zone')}</span>:<><span>{reference}</span><span>{t('Sim · 50%')}</span></>}
      <span>{watch?'3D':t('Jump')}</span>
    </div>
    {survey.marks.map((m,i)=>{
      const value=values[lap.trackId]?.[i]?.[key];
      const station=m.at.toLocaleString(locale)+' m';
      const start=((m.at-105+length)%length)/length;
      return <button type="button" key={m.at} disabled={pending}
        onClick={()=>watch?watch(start):onSeek(start)}
        title={t(watch?'Watch the approach to {station} in 3D':'Replay the approach to {station}',{station})}>
        <b>{station}</b>
        {'half' in m?<><span>{value?metres(value[0]):'—'} {value&&value[1]>1&&<small>×{value[1]}</small>}</span>
          <span>{live?metres(m.half):'—'}</span></>:<span>{i===0?'T3 → T4':'T22 → T1'}</span>}
        <span aria-hidden="true">→</span>
        <span className="sr-only">{t(watch?'Watch the approach to {station} in 3D':'Replay the approach to {station}',{station})}</span>
      </button>;
    })}
    {straight?<p>{t('The two SM signs mark the 2026 dry zones. The simulated car uses an earlier rear wing.')}</p>:<>
      <p>{t(driver?'Distances show the driver’s switch and the simulated half-opening relative to the line. Positive means later.':
        'Distances show the median switch and the simulated half-opening relative to the line. Positive means later. × counts laps.')}</p>
      {changed&&<p>{t('The first zone began 75 m earlier in 2025. Older laps keep their original switch points.')}</p>}
      {lap.trackId==='singapore-gp'&&year===2023&&<p>{t('The zone after T14 was added in 2024.')}</p>}
      <p>{t(live?'Chase shows the moving flap. In Driver, look for DRS below the gear.':'The current car has no active wing.')}</p>
    </>}
  </section>;
}
