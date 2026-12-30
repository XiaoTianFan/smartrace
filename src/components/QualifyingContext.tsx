import {memo, useState, useEffect, useRef, type ComponentType} from 'react';
import {studyData} from '../lib/studyData';
import {qualifyingYears,type YearFields} from '../lib/qualifyingYears';
import type {ProfileProps} from './QualifyingProfile';
import data from '../data/qualifying.json';
import {tracks} from '../data';
import {buildTimingSectors,eventSectors} from '../lib/sectors';
import {useI18n} from '../i18n';
import {deltaClass,formatDelta,formatTime} from './Icons';
import {TimingPoints,type ClassTiming} from './TimingPoints';
import events from '../data/class-events.json';
import alternatives from '../data/sector-sensitivity.json';
import evidence from '../data/spec-sources.json';
import archive from '../data/gulf-archive.json';
import classifications from '../data/classification-years.json';
import q3Gates from '../data/q3-gates.json';
import {lineSamples} from '../model/lineSeries';

type Reference = {
  splits?:number[]; era2026?:Reference;
  year:string; historical?:boolean; classificationOnly?:boolean; curveYears?:string; n:number; group:string; lapS:number[];
  reportedKph?:number[]; peakKph?:number[]; fullPct?:number[]; brakePct?:number[];
};

type EventSample=Reference&ClassTiming;
type HistoricSample=Reference&{firstKph:number[];intervals:number[];sources:string[];pro:boolean};
const historic=archive as Record<string,HistoricSample[]>;
type TimedClassification=Reference&{sources:string[];pro:boolean;classificationOnly:boolean};
type Sample=EventSample|HistoricSample|TimedClassification;
const eventChoices:Record<string,Sample[]>={...events,...archive};
for(const [key,list] of Object.entries(classifications)){
  eventChoices[key]=[...list,...(eventChoices[key]??[])];
}
const isMeeting=(s:Sample):s is EventSample=>'gates' in s;
const isArchive=(s:Sample):s is HistoricSample=>'intervals' in s;

function ChartToggle({positionOnly,...props}:ProfileProps&{positionOnly?:boolean}){
  const {t}=useI18n();
  const [expanded,setExpanded]=useState(props.paceSection!==undefined&&!props.paceTarget?.timing);
  const panel=useRef<HTMLDivElement>(null);
  const [Profile,setProfile]=useState<ComponentType<ProfileProps>>();
  const [failed,setFailed]=useState(false);
  const [seasons,setSeasons]=useState<YearFields>();
  const trackId=props.lap.trackId;
  useEffect(()=>{
    if(!expanded||Profile||failed)return;
    let active=true;
    const request=positionOnly?import('./TrackPosition').then(m=>m.PositionProfile):
      import('./QualifyingProfile').then(m=>m.QualifyingProfile);
    void Promise.all([request,positionOnly?undefined:qualifyingYears(trackId),studyData.prepare(trackId,!!positionOnly)]).then(([component,fields])=>{
      if(active){setSeasons(fields);setProfile(()=>component);}
    })
      .catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[expanded,positionOnly,Profile,failed,trackId]);
  useEffect(()=>{
    if(!expanded||!Profile||props.paceSection===undefined)return;
    panel.current?.scrollIntoView?.({block:'start'});
  },[expanded,Profile,props.paceSection]);
  function toggle(){setFailed(false);setExpanded(!expanded);}
  return <div className="pace-explore" ref={panel}>
    <button type="button" className="pace-toggle" onClick={toggle} aria-expanded={expanded}>
      {t(positionOnly?'Inspect track use':'Compare by distance')} <span aria-hidden="true">{expanded?'−':'+'}</span>
    </button>
    {expanded&&(Profile?<Profile {...props} seasons={seasons}/>:<p role="status">
      {t(failed?'Could not load the chart. Reopen it to retry.':'Loading telemetry…')}
    </p>)}
  </div>;
}

/** Every layout has a line. The field comparison has narrower coverage. */
export function StudyCharts(props:Omit<ProfileProps,'year'|'historical'>){
  const {lap}=props;
  const r=(data as Record<string,Reference>)[lap.trackId+'/'+lap.vehicleId];
  const profile=lap.direction==='forward'&&r?.peakKph&&r.curveYears!=='';
  return <>
    <QualifyingContext {...props}/>
    {!profile&&<ChartToggle {...props} positionOnly year=""/>}
  </>;
}

function OtherTimingLines({lap,length,onSeek,pending}:Pick<ProfileProps,'lap'|'length'|'pending'|'onSeek'>){
  const {t}=useI18n();
  if(lap.vehicleId==='aeroFormula'||lap.direction!=='forward'||!Object.hasOwn(alternatives,lap.trackId))return null;
  const choices=alternatives[lap.trackId as keyof typeof alternatives];
  return <details className="pace-explore">
    <summary className="pace-toggle">{t('Other timing lines')}</summary>
    <p>{t('Same candidate lap with different timing lines. Select a split to seek to its start. Each row links to a published map or briefing. The exact locations for this session are unconfirmed.')}</p>
    <table className="qualifying-comparison split-locations">
      <thead><tr><th scope="col">{t('Map')}</th>{['S1','S2','S3'].map(id=><th key={id} scope="col">{id}</th>)}</tr></thead>
      <tbody>{choices.map(event=><tr className="pace-split" key={event.label}>
        <th scope="row"><a href={event.url} target="_blank" rel="noreferrer">{event.label} ↗</a></th>
        {eventSectors(event,lap,length).map(sector=>{
          const distance=Math.round(sector.startProgress*length);
          return <td key={sector.id}><button type="button" disabled={pending} onClick={()=>onSeek(sector.startProgress)}
            aria-label={sector.timeS.toFixed(3)+' s · '+t('{map} · {sector} starts at {distance} m',
              {map:event.label,sector:sector.id,distance})}>
            {sector.timeS.toFixed(3)}<small>{distance} m ↗</small>
          </button></td>;
        })}
      </tr>)}</tbody>
    </table>
  </details>;
}

/** Only for the layout and direction in which the reference laps were run.
 * The comparison is descriptive. No value from this table enters dynamics.
 * Opening this drawer is the only time we need all samples for these totals. */
export const QualifyingContext=memo(function QualifyingContext(props:Omit<ProfileProps,'year'|'historical'>){
  const {lap}=props;
  const {t}=useI18n();
  const key=lap.trackId+'/'+lap.vehicleId;
  const primary=(data as Record<string,Reference>)[key]??historic[key]?.[0];
  const samples=eventChoices[key];
  const [selected,select]=useState(()=>{
    const year=String(props.paceTarget?.year??primary?.year);
    const options=samples?.filter(s=>s.year===year&&s.pro===!!props.paceTarget?.pro);
    const q=props.paceTarget?.session;
    const specific=q&&options?.find(sample=>sample.group.endsWith(' Q'+q));
    if(specific)return specific;
    if(props.paceTarget?.timing&&options?.some(isMeeting))return options.find(isMeeting);
    return options?.[0]??samples?.find(s=>s.year===primary?.year&&!s.pro);
  });
  const [newRules,setNewRules]=useState(!!primary?.era2026&&props.paceTarget?.year===2026);
  if(!primary || lap.direction!=='forward')return null;
  const meeting=selected&&isMeeting(selected)?selected:undefined;
  const earlier=selected&&isArchive(selected)?selected:undefined;
  const r=selected??(newRules&&primary.era2026?primary.era2026:primary);
  const track=r.splits&&tracks.find(t=>t.id===lap.trackId);
  const q3=r.peakKph?(q3Gates as Record<string,ClassTiming>)[lap.trackId+(newRules?'-2026':'')]:undefined;
  const measured=meeting??q3;
  const unmapped=meeting&&!Object.keys(meeting.speeds).length?meeting:undefined;
  const sectors=measured?eventSectors(measured,lap,props.length):track?buildTimingSectors(track,lap).sort((a,b)=>a.id.localeCompare(b.id)):[];
  let brake=0,full=0;
  if(r.brakePct){
    const points=lineSamples(lap);
    for(let i=0;i<points.length;i++){
      const s=points[i];
      const dt=(points[i+1]?.timeS??lap.lapTimeS)-s.timeS;
      if(s.throttlePct>=98)full+=dt;
      if(s.brakePct>1)brake+=dt;
    }
  }
  const row=(label:string,current:number,field:number[]|undefined,format:(v:number)=>string)=>field&&
    <tr><th scope="row">{t(label)}</th>
      <td>{format(current)}</td><td>{format(field[2])}</td>
    </tr>;
  const pct=(v:number)=>v.toFixed(1)+'%';
  return <section className="drawer-section">
    <h3>{t('Qualifying reference')}</h3>
    {samples&&selected?<div className="pace-options field-choice">
      <span>{t(r.group)} · {t('{n} laps',{n:r.n})}</span>
      <select aria-label={t('Qualifying field')} value={samples.indexOf(selected)} onChange={e=>select(samples[Number(e.target.value)])}>
        {samples.map((s,i)=><option key={i} value={i}>{s.year}
          {s.pro?' · '+t('Pro class'):s.group==='Gulf 12 Hours'?' · '+t('All GT3'):''}
          {lap.trackId==='spa-francorchamps-gp'?' · '+t(s.group):''}
          {lap.trackId==='brands-hatch-gp'?(s.group==='British GT Q2'?' · BGT Q2':' · GTWC Q1'):''}
        </option>)}
      </select>
    </div>:primary.era2026?<div className="pace-options">
      <span>{t(r.group)} · {t('{n} laps',{n:r.n})}</span>
      <select aria-label={t('Qualifying years')} value={r.year} onChange={e=>setNewRules(e.target.value==='2026')}>
        <option>{primary.year}</option><option value="2026">{t('2026 · new rules')}</option>
      </select>
    </div>:<p>{r.year} · {t(r.group)} · {t('{n} laps',{n:r.n})}</p>}
    {newRules&&<p>{t('The reference changes to 2026. Your car keeps its current settings.')}</p>}
    <table className="qualifying-comparison">
      <thead><tr><th scope="col">{t('Metric')}</th><th scope="col">{t('Candidate')}</th><th scope="col">{t('Field median')}</th></tr></thead>
      <tbody>
        {row('Lap time',lap.lapTimeS,r.lapS,v=>formatTime(v,3))}
        {r.splits&&sectors.length===r.splits.length&&sectors.map((s,i)=>{
          const sector=t('Sector '+(i+1)),distance=Math.round(s.startProgress*props.length);
          const median=r.splits![i],delta=s.timeS-median;
          return <tr key={s.id} className="pace-split">
            <th scope="row">
              <button type="button" disabled={props.pending} onClick={()=>props.onSeek(s.startProgress)}
                aria-label={t('Jump to start of {sector} at {distance} m',{sector,distance})}>
                {sector}<small>≈ {distance} m ↗</small>
              </button>
            </th>
            <td>{s.timeS.toFixed(3)}<small className={deltaClass(delta)}>{formatDelta(delta)} s</small></td>
            <td>{median.toFixed(3)}</td>
          </tr>;
        })}
        {row('Peak km/h',lap.maxSpeedKph,r.peakKph,v=>v.toFixed(1))}
        {row('Full throttle',100*full/lap.lapTimeS,r.fullPct,pct)}
        {row('Braking time',100*brake/lap.lapTimeS,r.brakePct,pct)}
      </tbody>
    </table>
    <dl className="model-facts">
      <div><dt>{t('Fastest in sample')}</dt><dd>{formatTime(r.lapS[0],3)}</dd></div>
      <div><dt>{t('Middle 50%')}</dt><dd>{formatTime(r.lapS[1],3)} – {formatTime(r.lapS[3],3)}</dd></div>
      {r.reportedKph&&<>
        <div><dt>{t('Your peak')}</dt><dd>{lap.maxSpeedKph.toFixed(1)} km/h</dd></div>
        <div><dt>{t('Timing sheet median')}</dt><dd>{r.reportedKph[2].toFixed(1)} km/h</dd></div>
      </>}
    </dl>
    {r.splits&&<p>{t('Select a sector to jump to its start. Deltas compare your time with the field median. Split locations are estimates.')}</p>}
    {r.peakKph&&<p>{t('Leading dry Q3 laps. Percentages are shares of lap time. The broadcast brake channel reports on or off. Steering and pedal pressure are estimates.')}</p>}
    {r.historical&&<p>{t('These drivers ran an earlier generation of Formula cars. The simulation keeps the current vehicle settings.')}</p>}
    {meeting?.gates.int3!==undefined&&<p>{t('British GT uses the National pits finish line and four sectors. The third intermediate uses the map coordinates, 58 m from the position implied by the printed distance.')}</p>}
    {meeting&&lap.trackId==='spa-francorchamps-gp'&&<>
      <p>{t('Splits use the 2025 club briefing at Spa, 2,244 and 5,113 m from the finish. The second is 44 m later than the Grand Prix marker. The exact loops for this event are unconfirmed.')}</p>
      <div className="reference-links"><a href={evidence.spaMeeting25} target="_blank" rel="noreferrer">{t('Circuit briefing')} ↗</a></div>
    </>}
    {r.splits&&<OtherTimingLines {...props}/>}
    {unmapped&&<>
      <p>{t('The speed sensor location is unknown, so the reported speed may differ from a lap peak.')}</p>
      <div className="reference-links">{unmapped.sources.map((href,i)=>
        <a href={href} key={href} target="_blank" rel="noreferrer">{t(i===0?'Classification':'Timing sheet')} ↗</a>)}</div>
    </>}
    {measured&&!unmapped&&
      <TimingPoints key={meeting?'class':r.year} lap={lap} length={props.length} newRules={newRules}
        event={meeting} q3={q3} focus={props.paceTarget?.timing} onSeek={props.onSeek} pending={props.pending}/>}
    {meeting?.topCount!==undefined&&meeting.topCount<meeting.n&&
      <p>{t('Top speed was recorded on {n} of these laps.',{n:meeting.topCount})}</p>}
    {r.peakKph&&r.curveYears!==''&&<ChartToggle {...props} eraChanged={newRules} year={r.curveYears??r.year} historical={r.historical}/>}
    {q3&&lap.trackId==='portimao-gp'&&<p>{t('Formula used different sector locations here. The table follows the 2021 FIA map.')}</p>}
    {earlier&&<>
      <dl className="model-facts">
        <div><dt>{t('Median at first timing point')}</dt><dd>{earlier.firstKph[2].toFixed(1)} km/h</dd></div>
      </dl>
      <p>{t('Three Gulf qualifying sessions on the original course. The first timing point moved between series. Its position on this map is unknown.')}</p>
      <details className="pace-explore timing-points">
        <summary className="pace-toggle">{t('Published intervals')}</summary>
        <div className="timing-content">
          <dl className="model-facts">
            {earlier.intervals.map((duration,i)=><div key={i}>
              <dt>{t('Sector '+(i+1))} · {t('Median')}</dt><dd>{formatTime(duration,3)}</dd>
            </div>)}
          </dl>
          {Number(earlier.year)<2018&&<p>{t('The old GT classification also admitted other cars. The sample excludes the Renault RS01 and Lamborghini Super Trofeo.')}</p>}
          <div className="timing-sheets">{earlier.sources.map((href,i)=>
            <a href={href} key={href} target="_blank" rel="noreferrer">{t('Sheet {number}',{number:i+1})} ↗</a>)}</div>
        </div>
      </details>
    </>}
    {!earlier&&r.group==='Gulf 12 Hours'&&<p>{t(selected?.pro?
      'Best laps of Pro class entries over four qualifying sessions. The same car can appear with different drivers.':
      'Best classified GT3 laps from four qualifying sessions with pro and amateur drivers.')}</p>}
    {r.group==='Superpole'&&<p>{t('All 19 classified cars from the 24 Hours of Spa Superpole.')}</p>}
    {r.group.startsWith('Spa 12H Q')&&<p>{t('All 17 entries in this provisional 12H qualifying session. Drivers may change between sessions. Only finish speeds were reported.')}</p>}
    {r.reportedKph&&!unmapped&&<p>{t('The timing sheet reports speeds on those laps. Trap position can differ from your fastest point.')}</p>}
    {r.classificationOnly&&r.group!=='Superpole'&&<p>{t('Top ten qualifying times from each event. Only the classification is available for this comparison.')}</p>}
    {r.classificationOnly&&selected&&<div className="timing-sheets">
      {selected.sources.map(url=><a key={url} href={url} target="_blank" rel="noreferrer">
        {t('Qualifying')} · {url.match(/results\/(\d{4})\//)?.[1]??r.year} ↗</a>)}
    </div>}
    {r.group==='Cup GB'&&<p>{t('All classified fifth-generation Cup cars in this small qualifying field. Guest entries are excluded.')}</p>}
    {!r.classificationOnly&&(r.group.startsWith('GT World')||r.group==='British GT Q2')&&<p>{t('First ten classified GT3 entries in this qualifying session.')}</p>}
    {r.group==='GT Open Q1'&&<p>{t('First ten GT3 entries in the provisional GT Open qualifying results.')}</p>}
    {r.group==='Clio Cup V'&&<p>{t('First ten Cup V cars in a mixed qualifying field on the 4.326 km circuit.')}</p>}
    {r.group==='Cup Q2'&&<p>{t('First ten classified drivers in Cup qualifying 2.')}</p>}
    {r.group==='Cup Q1'&&<p>{t('First ten classified drivers in Cup qualifying 1.')}</p>}
  </section>;
});
