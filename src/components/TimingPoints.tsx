import {LinkArrow} from './Icons';
import {memo,useEffect,useRef,useState} from 'react';
import {useI18n} from '../i18n';
import {sampleLapAtProgress,type LapResult} from '../model';
import points from '../data/timing-points.json';

const names={finish:'Finish line',int1:'Sector 1',trap:'Speed trap',int2:'Sector 2',int3:'Sector 3'} as const;
type Point=keyof typeof names;
type Speeds=Partial<Record<Point,number[]>>;
export type ClassTiming={
  gates:Partial<Record<Point,number>>;
  speeds:Speeds;
  sources:string[];
  topCount?:number;
  pro:boolean;
};
const measurements=points.sessions as Record<string,Speeds>;
const links=points.links as Record<string,string>;
const keys=Object.keys(names) as Point[];

/** A session maximum at a fixed location answers a different question
 * from peak speed anywhere on the lap. Keep the two samples separate. */
export const TimingPoints=memo(function TimingPoints({lap,length,newRules,onSeek,pending,event,q3,focus}:{
  lap:LapResult;length:number;newRules:boolean;onSeek:(progress:number)=>void;pending?:boolean;
  event?:Pick<ClassTiming,'gates'|'speeds'>&{sources?:string[];estimated?:boolean};q3?:ClassTiming;focus?:boolean|'q3';
}){
  const {t}=useI18n();
  const hasSheets=lap.trackId==='yas-marina-gp'&&lap.vehicleId==='aeroFormula';
  const [key,pick]=useState(focus==='q3'&&q3?'laps':newRules?'yas2026Q':'yas2025Q');
  const eventSources=event?.sources;
  const matching=event??(!hasSheets||key==='laps'?q3:undefined);
  const field=matching?.speeds??measurements[key];
  const stations:ClassTiming['gates']=matching?.gates??(newRules?points.station2026:points.station);
  const panel=useRef<HTMLDetailsElement>(null);
  useEffect(()=>{
    if(!focus||!panel.current)return;
    panel.current.open=true;
    panel.current.scrollIntoView?.({block:'nearest'});
  },[focus]);
  return <details ref={panel} className="pace-explore timing-points">
    <summary className="pace-toggle">{t('Speed at timing points')}</summary>
    <div className="timing-content">
      <div className="pace-options">
        <span>km/h</span>
        {!hasSheets?<span>{t('Same qualifying laps')}</span>:<select aria-label={t('Speed sheet')} value={key} onChange={e=>pick(e.target.value)}>
          {q3&&<option value="laps">{t('Same Q3 laps')}</option>}
          {Object.keys(links).filter(k=>k.startsWith('yas2026')===newRules).reverse().map(k=>
            <option value={k} key={k}>{k.slice(3,7)} · {t(k.endsWith('Q')?'Qualifying':'Race')}</option>)}
        </select>}
      </div>
      <table className="qualifying-comparison">
        <thead><tr>
          <th scope="col">{t('Point')}</th><th scope="col">{t('Candidate')}</th>
          <th scope="col">{t('Median')}</th><th scope="col">{t('Fastest')}</th>
        </tr></thead>
        <tbody>{keys.map(id=>{
          const record=field[id];
          const d=stations[id];
          if(!record||d===undefined)return null;
          const [count,median,high]=record;
          const at=(offset:number)=>sampleLapAtProgress(lap,(d+offset)/length).speedKph;
          const nearby=Array.from({length:81},(_,i)=>at(i-40));
          const label=t(names[id]);
          return <tr key={id}>
            <th scope="row"><button type="button" disabled={pending} onClick={()=>onSeek(d/length)}
              aria-label={t('Jump to {point} at {distance} m',{point:label,distance:d})}>
              {label}<small>≈ {d} m <LinkArrow/></small>
            </button></th>
            <td>{nearby[40].toFixed(1)}<small>{Math.round(Math.min(...nearby))}–{Math.round(Math.max(...nearby))}</small></td>
            <td>{median.toFixed(1)}<small>n = {count}</small></td><td>{high.toFixed(1)}</td>
          </tr>;
        })}</tbody>
      </table>
      {event?.estimated!==undefined?<p>{t(event.estimated?
        'The trap distance is estimated from the event diagram. Select the point to jump there. The speed range covers 40 m on either side.':
        'The event map gives the trap distance. Select the point to jump there. The speed range covers 40 m on either side.')}</p>:<>
      {matching?<p>{t('These readings come from the same laps as the sector times. Missing readings are excluded.')}</p>:
        <p>{t('Each column of the FIA sheet ranks drivers by their highest reading there during the session. Your car keeps its current settings.')}</p>}
      <p>{t('Select a point to jump there. Its location is estimated. The range under your speed covers 40 m on either side.')}</p>
      </>}
      {event&&(lap.trackId==='yas-marina-gp'||lap.trackId==='red-bull-ring-gp')&&<p>{t('This meeting has no surveyed timing locations in the data. The comparison uses the Grand Prix markers as estimates.')}</p>}
      {event&&lap.trackId==='sepang-gp'&&<p>{t('The second split follows the published distance of 4,020 m from the finish. The event diagram places it about 107 m later. The trap measures speed 363 m past the finish.')}</p>}
      {q3&&newRules&&lap.trackId==='las-vegas-gp'&&<p>{t('In 2026, the second split moved 30 m farther down the Las Vegas circuit.')}</p>}
      {q3&&lap.trackId==='cota-gp'&&newRules&&<p>{t('The second intermediate follows the marker near Turn 13. The printed 2026 sector distances place it at the separate speed trap.')}</p>}
      {q3&&<div className="timing-sheets">{q3.sources.map(link=>
        <a key={link} href={link} target="_blank" rel="noreferrer">
          {link.includes('fia.com/')?t('FIA circuit map'):link.includes('openf1.org')?'OpenF1':'F1Archive'} <LinkArrow/>
        </a>)}</div>}
      {eventSources?<div className="timing-sheets">{eventSources.map((link,i)=>
        <a key={link} href={link} target="_blank" rel="noreferrer">
          {eventSources.length===1?t('Timing sheet'):t('Sheet {number}',{number:i+1})} <LinkArrow/>
        </a>)}</div>:
        !matching&&<a href={links[key]} target="_blank" rel="noreferrer">{t('FIA speed sheet')} <LinkArrow/></a>}
    </div>
  </details>;
});
