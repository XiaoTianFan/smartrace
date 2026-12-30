import {StudySection,StraightTrial} from './SectionStudy';
import {CornerTrial,useCornerTrials} from './CornerTrial';
import {DriverTrial} from './DriverTrial';
import {fitForReference,matchedFits} from '../lib/driverFits';
import {driverChoices} from '../lib/driverSections';
import {formatTime} from './Icons';
import {visiblePath,wheelChoices} from '../lib/visibleSteering';
import {clipStamp,initialCursor,studyWindow} from '../lib/roadPosition';
import {TrackPosition} from './TrackPosition';
import {BrakingComparison,type QualifyingStop} from './BrakingComparison';
import {lapBraking} from '../lib/paceStops';
import {studyData} from '../lib/studyData';
import {useMemo, useState} from 'react';
import {useI18n} from '../i18n';
import {paceProfile,profileErrors, type Channel, type QualifyingBand} from '../lib/paceProfile';
import type {LapResult,VehicleProfile,LineSetup} from '../model/schema';
import type {YearFields} from '../lib/qualifyingYears';
import type {WatchTrace} from './ReplayReference';
import type {PaceTarget} from '../lib/replayLink';

export interface ProfileProps {
  lap:LapResult;
  vehicle:VehicleProfile;
  length:number;
  year:string;
  seasons?:YearFields;
  historical?:boolean;
  stock?:LineSetup;
  pending?:boolean;
  onApplyDriver?:(setup:LineSetup)=>void;
  onWatch?:WatchTrace;
  eraChanged?:boolean;
  paceSection?:string;
  paceTarget?:PaceTarget;
  progress:number;
  onSeek:(progress:number)=>void;
}

const channels:Record<Channel,{name:string; units:string}>={
  speed:{name:'Speed',units:' km/h'},
  throttle:{name:'Throttle',units:'%'},
  braking:{name:'Brake on',units:'%'},
  gear:{name:'Gear',units:''},
  wing:{name:'DRS open',units:'%'},
  turning:{name:'Front angle · map',units:'°'},
};
const data=studyData.curves as Record<string,QualifyingBand>;
const stopTable=studyData.stops as Record<string,Record<string,QualifyingStop>>;
const width=340;
const height=102;

export function QualifyingProfile({lap,vehicle,length,year,seasons,historical,progress,onSeek,eraChanged,paceSection,paceTarget,stock,pending,onApplyDriver,onWatch}:ProfileProps) {
  const {t,locale}=useI18n();
  const [selection,setChannel]=useState<string>(paceTarget?.channel??'speed');
  const [localEra,setNextEra]=useState(!!data[lap.trackId+'-2026']&&paceTarget?.year===2026);
  const nextEra=eraChanged??localEra;
  const sample=lap.trackId+(nextEra?'-2026':'');
  const pooled=data[sample];
  const [driverYear,setYear]=useState<number|string>(()=>paceTarget?.yearField?'field-'+paceTarget.year:paceTarget?.year??0);
  const yearChoices=!nextEra&&seasons?Object.keys(seasons).map(Number):[];
  const selectedYear=yearChoices.find(y=>driverYear==='field-'+y);
  const session=selectedYear?seasons?.[selectedYear]:undefined;
  const ref=session?.profile??pooled;
  const [previous,remember]=useState<{fit:string;setup:LineSetup}>();
  const drivers=driverChoices(lap,nextEra);
  const driver=drivers.find(d=>d.year===driverYear);
  const trials=useMemo(()=>lap.direction==='forward'&&lap.trackId===stock?.spline?.trackId&&lap.vehicleId==='aeroFormula'?
    matchedFits(stock):[],[stock,lap.direction,lap.trackId,lap.vehicleId]);
  const targetYear=driver?.year??selectedYear;
  const trial=nextEra?undefined:fitForReference(trials,targetYear,driver?.driver);
  const events=driver?.stops??session?.stops??stopTable[sample];
  const wheels=wheelChoices(lap,nextEra);
  const wheel=selection==='wheel'?wheels.find(w=>w.year===driver?.year):undefined;
  const canTurn=!driver&&!!ref.turning;
  const canWing=!!ref.wing&&(!driver||!!driver.wing);
  const offered=(id:string)=>(id!=='turning'||canTurn)&&(id!=='wing'||canWing);
  const channel:Channel=Object.hasOwn(channels,selection)&&offered(selection)?selection as Channel:'speed';
  const [lower,field,upper]=ref[channel]??ref.speed;
  const count=channel==='turning'?ref.turningCount??ref.count:ref.count;
  const fieldYears=selectedYear??(channel==='turning'&&ref.turningCount!==undefined?'2020':year);
  const allCount=channel==='turning'?pooled.turningCount??pooled.count:pooled.count;
  const median=driver&&channel!=='turning'?driver[channel]!:field;
  const n=median.length;
  const index=(i:number)=>((i%n)+n)%n;
  const [cursor,move]=useState(()=>initialCursor(lap,length,n,progress,paceSection));
  const [focus,setFocus]=useState(paceSection??'');
  const options=useCornerTrials(onApplyDriver&&stock);
  const corner=lap.corners.find(c=>c.id===focus);
  const applications=useMemo(()=>lapBraking(lap,length),[lap,length]);
  const fieldStop=corner&&events?.[corner.id];
  const segment=studyWindow(lap,length,n,focus);
  const {start,span}=segment;
  const station=(i:number)=>Math.round(i*length/n).toLocaleString(locale)+' m';
  const format=(v:number)=>wheel?Math.round(v)+'°':(channel==='turning'?v.toFixed(1):String(Math.round(v)))+channels[channel].units;
  const candidate=useMemo(()=>paceProfile(lap,vehicle,length,wheel?'wheel':channel,n),[lap,vehicle,length,channel,n,wheel]);
  const axis=useMemo(()=>{
    const limit=Math.max(1,Math.ceil(Math.max(...upper,...median,...candidate)/10)*10);
    const angle=wheel?10*Math.ceil(Math.max(...candidate.map(Math.abs),...wheel.values.map(p=>Math.abs(p?.[0]??0)),10)/10)
      :Math.max(2,limit,Math.ceil(-Math.min(...lower,...candidate)/10)*10);
    const min=wheel||channel==='turning'?-angle:channel==='gear'?1:0;
    const max=wheel||channel==='turning'?angle:channel==='speed'?Math.max(limit,350):channel==='gear'?8:100;
    const x=(i:number)=>i/span*width;
    const y=(v:number)=>height-(v-min)/(max-min)*height;
    const points=(values:number[],rev=false)=>Array.from({length:span+1},(_,j)=>{
      const i=rev?span-j:j;
      return x(i).toFixed(2)+','+y(values[index(start+i)]).toFixed(2);
    }).join(' ');
    return {min,max,x,y,field:wheel?visiblePath(wheel.values,start,span,x,y):points(median),
      band:wheel||driver?'':points(lower)+' '+points(upper,true),line:points(candidate)};
  },[candidate,channel,lower,median,upper,span,start,n,wheel,driver]);

  const gaps=useMemo(()=>profileErrors(candidate,wheel?wheel.values.map(v=>v?.[0]??null):median,
    start,span,channel,driver?undefined:ref.peerGap?.[channel]),
    [candidate,wheel,median,start,span,channel,driver,ref]);
  const formatGap=(v:number)=>{
    const unit=wheel?'°':channel==='braking'||channel==='throttle'||channel==='wing'?t(' pp'):channels[channel].units;
    return v.toFixed(channel==='turning'&&!wheel||channel==='gear'?2:1)+unit;
  };
  const at=index(cursor);
  const visible=wheel?.values[at];
  function watch(){
    if(pending||!onWatch)return;
    const key=wheel?'wheel':channel;
    onWatch({lap,channel:key,title:wheel?'Visible wheel':channels[channel].name,
      units:wheel?'°':channels[channel].units.trim(),model:candidate,
      observed:wheel?wheel.values.map(p=>p?.[0]??null):median,
      source:driver?driver.driver+' '+driver.year:'Q3 '+fieldYears,
      target:{year:driver?.year??selectedYear??(nextEra?2026:undefined),
        yearField:!!selectedYear||(!driver&&nextEra),channel:key}},at/n);
  }
  const location=axis.x(cursor-start);
  const displayedStation=station(cursor===n&&span===n?n:at);
  return <div className="pace-profile">
    <div className="pace-options">
      <select value={wheel?'wheel-'+wheel.year:channel} aria-label={t('Telemetry channel')} onChange={e=>{
        const key=e.target.value;
        if(key.startsWith('wheel-')){
          setYear(Number(key.slice(6)));
          setChannel('wheel');
        }else setChannel(key);
      }}>
        {Object.entries(channels).filter(([id])=>offered(id)).map(([id,c])=>
          <option key={id} value={id}>{t(c.name)}</option>)}
        {wheels.map(w=><option key={w.year} value={'wheel-'+w.year}>{t('Wheel')} · {w.driver} {w.year}</option>)}
      </select>
      <StudySection lap={lap} length={length} count={n} focus={focus} move={move} select={setFocus}
        cursor={cursor} arcs={options} stops={events}/>
    </div>
    <div className="pace-options">
      {(drivers.length>0||yearChoices.length>0)?<select className="pace-driver" aria-label={t('Qualifying lap')} value={selectedYear?driverYear:driver?.year??0}
        onChange={e=>{
          const field=yearChoices.find(y=>e.target.value==='field-'+y);
          const chosen=field??Number(e.target.value);
          const canSeeTurn=field?seasons?.[field]?.profile.turning:!chosen&&pooled.turning;
          if((selection==='turning'&&!canSeeTurn)||(selection==='wheel'&&(field||!wheels.some(w=>w.year===chosen))))setChannel('speed');
          setYear(field?e.target.value:chosen);
        }}>
        <option value={0}>{t('Field')} · {t('{n} laps',{n:allCount})}</option>
        {yearChoices.map(y=><option key={'field-'+y} value={'field-'+y}>
          {y} · {t('Field')} · {t('{n} laps',{n:seasons![y].profile.count})}
        </option>)}
        {drivers.map(d=><option key={d.year} value={d.year}>{d.year} {d.driver} · {formatTime(d.seconds)}{trials.some(r=>r.year===d.year)?' · '+t('Setup'):''}</option>)}
      </select>:<span>Q3 · {t('{n} laps',{n:count})}</span>}
      {eraChanged===undefined&&data[lap.trackId+'-2026']?
        <select aria-label={t('Qualifying years')} value={nextEra?'2026':year} onChange={e=>setNextEra(e.target.value==='2026')}>
          <option>{year}</option><option value="2026">{t('2026 · new rules')}</option>
        </select>:<span>{driver?t(driver.role==='guide'?'Search input':'Comparison only'):fieldYears}</span>}
    </div>
    {session&&<div className="pace-season">
      <strong>Q3 {selectedYear} · {t('{n} laps',{n:count})}</strong>
      <span>{t('Median lap')} {formatTime(session.lapS[1])} · {t('Median peak')} {session.peakKph[1]} km/h</span>
      <span>{t('DRS openings per lap · median {n}',{n:session.activations})}</span>
      {session.separate&&<span>{t('This earlier field is shown separately. It contributes no laps to the main field.')}</span>}
      {lap.trackId==='hockenheim-gp'&&<a href="https://www.formula1.com/en/latest/article/fia-tweaks-drs-zones-for-german-grand-prix.7e2pAsdZsj5rS18GPGUj5L" target="_blank" rel="noreferrer">{t('The pit straight lost its DRS zone in 2019.')} ↗</a>}
      {lap.trackId==='portimao-gp'&&<a href="https://racingnews365.com/second-drs-zone-added-ahead-of-f1-portuguese-grand-prix" target="_blank" rel="noreferrer">{t('A second DRS zone opened in 2021.')} ↗</a>}
      <span>{t('Only the reference on this chart changes. The car and the lap above stay the same.')}</span>
    </div>}
    {trial&&stock&&onApplyDriver&&<DriverTrial fit={trial} fromEarlier={trial.year!==targetYear} candidate={lap.setup} stock={stock} pending={pending}
      previous={previous?.fit===trial.fit?previous.setup:undefined}
      remember={setup=>remember({fit:trial.fit,setup})} onApply={onApplyDriver}/>}
    {!driver&&!session&&!!trials.length&&onApplyDriver&& !nextEra&&<p>{t('Choose a qualifying lap marked Setup to try its line and pedal settings.')}</p>}
    {nextEra&&eraChanged===undefined&&<p>{t('The reference changes to 2026. Your car keeps its current settings.')}</p>}
    <div className="pace-readings">
      <div><span>{t('Candidate')}</span><strong>{format(candidate[at])}</strong></div>
      {wheel?<>
        <div><span>{t('Visible wheel')}</span><strong>{visible?'≈ '+format(visible[0]):'—'}</strong></div>
        <div><span>{t('Video time')}</span><strong>{visible?clipStamp(visible[1]):'—'}</strong></div>
      </>:driver?<>
        <div><span>{driver.driver} · {driver.year}</span><strong>{format(median[at])}</strong></div>
        <div><span>{t('Difference')}</span><strong>{candidate[at]>median[at]&&Math.round(candidate[at]-median[at])!==0?'+':''}{format(candidate[at]-median[at])}</strong></div>
      </>:<>
        <div><span>{t('Field median')}</span><strong>{format(median[at])}</strong></div>
        <div><span>{t('Middle 50%')}</span><strong>{format(lower[at])} – {format(upper[at])}</strong></div>
      </>}
    </div>
    <div className="pace-plot">
      <div className="pace-axis" aria-hidden="true"><span>{axis.max}</span><span>{axis.min}</span></div>
      <div className="pace-chart">
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 51H340 M85 0V102 M170 0V102 M255 0V102" stroke="var(--line)" strokeDasharray="3 3"/>
          {wheel?<path d={axis.field} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>:<>
            {!driver&&<polygon points={axis.band} fill="currentColor" fillOpacity=".2"/>}
            <polyline points={axis.field} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/>
          </>}
          <polyline points={axis.line} fill="none" stroke="var(--candidate)" strokeWidth="1.7" strokeLinejoin="round"/>
          <line x1={location} x2={location} y1="0" y2={height} stroke="var(--text)" strokeWidth="1"/>
          {(!wheel||visible)&&<circle cx={location} cy={axis.y(visible?.[0]??median[at])} r="3.2" fill="currentColor" stroke="var(--chrome)"/>}
          <circle cx={location} cy={axis.y(candidate[at])} r="3.2" fill="var(--candidate)" stroke="var(--chrome)"/>
        </svg>
        <input type="range" aria-label={t('Comparison distance')} aria-valuetext={displayedStation}
          min={start} max={start+span} step="1" value={cursor} onChange={e=>move(Number(e.target.value))}/>
      </div>
    </div>
    <div className="pace-scale">
      <span>{station(index(start))}</span><strong>{displayedStation}</strong>
      <span>{station(span!==n?index(start+span):n)}</span>
    </div>
    {gaps&&<details className="pace-errors">
      <summary>{t('Mean gap')} <strong>{formatGap(gaps.mean)}</strong>
        {gaps.peer!==undefined&&<> · {t('Among drivers')} <b>{formatGap(gaps.peer)}</b></>}
      </summary>
      <p>{t('Average absolute difference across {n} plotted sections with readings.',{n:gaps.count})}
        {gaps.peer!==undefined&&' '+t('Each qualifying lap is compared with the median of all the other laps shown.')}
        {!wheel&&(channel==='throttle'||channel==='braking'||channel==='wing')&&' '+t('Gaps are in percentage points.')}</p>
      {gaps.maximum>0&&<button type="button" disabled={pending} onClick={()=>move(gaps.where)}>
        {t('Largest gap')} · {formatGap(gaps.maximum)} · {station(index(gaps.where))} ↗
      </button>}
    </details>}
    {wheel&&<p>{t('Blue estimates steering wheel rotation from this onboard video. Left is positive. Gaps mark hidden or uncertain readings, especially at high lock. Camera angle and timing affect the comparison.')}</p>}
    {driver&&!wheel&&<p>{t('Blue shows this lap in sections of about 20 m. The onboard, controls and brake points use the same distance alignment.')}</p>}
    <TrackPosition fieldYear={selectedYear} driverYear={driver?.year} lap={lap} carWidth={vehicle.widthM} start={start} span={span} count={n}
      cursor={cursor} move={move} eraChanged={nextEra} vehicle={vehicle} pending={pending} onApplyDriver={onApplyDriver}/>
    <button type="button" className="pace-jump" disabled={pending} onClick={()=>onSeek(at/n)}>
      {t('Jump to {distance} in replay',{distance:displayedStation})}
    </button>
    {onWatch&&<button type="button" className="pace-jump pace-watch" disabled={pending} onClick={watch}>
      {t('Follow this channel in 3D')}
    </button>}
    <CornerTrial options={options} turn={focus} stock={stock} candidate={lap.setup} pending={pending} onApply={onApplyDriver}/>
    <StraightTrial lap={lap} segment={segment} onApply={onApplyDriver} pending={pending}/>
    {corner&&fieldStop&&<BrakingComparison pending={pending} driver={driver?.driver} field={fieldStop} name={corner.label} stop={applications.get(corner.id)}
      length={length} onSeek={onSeek}/>}
    {span===n&&events&&<p>{t('Choose a turn marked Brake for braking and exit times.')}</p>}
    {!driver&&<p>{t('Drag across the chart to compare roughly 20 m sections. Shading shows the middle half of the qualifying sample.')}</p>}
    {channel==='braking'&&<p>{t('Brake on measures the share of each section spent braking. The broadcast records an on/off switch.')}</p>}
    {ref.turningCount!==undefined&&<p>{t('The 2018 and 2019 traces use timing markers to align speed and pedals. Their position data could not support a turning estimate.')}</p>}
    {channel==='turning'&&<p>{t('The field curve estimates turning from the broadcast map and a 3.6 m wheelbase. Positive means left. The feed has no measured steering angle.')}</p>}
    {channel==='wing'&&<p>{t('DRS open shows the share of each section with the rear wing open. The simulation counts deployment above halfway. Zones are fixed for the layout and may differ by season.')}</p>}
    {channel==='gear'&&<p>{t('Candidate gear follows the replay shift schedule. Drivers can select different gears at the same speed.')}</p>}
    <a href={(driver?.archive??historical)?'https://f1archive.org/docs':'https://openf1.org/docs/'} target="_blank" rel="noreferrer">
      {t((driver?.archive??historical)?'Data via F1Archive':'Data via OpenF1')}
    </a>
  </div>;
}
