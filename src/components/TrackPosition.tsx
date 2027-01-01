import {LinkArrow} from './Icons';
import lanes from '../data/camera-lanes.json';
import {StudySection,StraightTrial} from './SectionStudy';
import {CornerTrial,useCornerTrials} from './CornerTrial';
import {useLinePlacement} from './LinePlacement';
import {useId, useMemo, useState} from 'react';
import {useI18n} from '../i18n';
import {initialCursor,roadPosition,availableOnboards,clipStamp,studyWindow,chartStation,chartSeek} from '../lib/roadPosition';
import type {LapResult} from '../model/schema';
import {lineSamples} from '../model/lineSeries';
import type {ProfileProps} from './QualifyingProfile';

type StripProps=Pick<Partial<ProfileProps>,'vehicle'|'onApplyDriver'|'pending'>&{
  lap:LapResult;
  carWidth:number;
  start:number;
  span:number;
  count:number;
  cursor:number;
  move:(cursor:number)=>void;
  eraChanged?:boolean;
  driverYear?:number;
  fieldYear?:number;
};

const width=340,height=86;
const limit=(v:number)=>Math.max(0,Math.min(width,v));
const fixed=(v:number)=>v.toFixed(2);

/** The road strip uses coarse onboard labels or a learned preference.
 * Share the section and cursor with the speed and control plots. */
export function TrackPosition({lap,carWidth,start,span,count,cursor,move,eraChanged,driverYear,fieldYear,vehicle,onApplyDriver,pending}:StripProps){
  const {t,locale}=useI18n();
  const clip=useId();
  const clips=availableOnboards(lap);
  const modern=eraChanged??(clips.length>0&&clips.every(q=>q.year===2026));
  const choices=clips.filter(q=>(q.year===2026)===modern&&(!fieldYear||q.year===fieldYear));
  const [selection,setSelection]=useState<{era:boolean;year:number;field?:number}>();
  const year=driverYear??(selection?.era===!!eraChanged&&selection.field===fieldYear?selection.year:(choices.find(q=>q.role==='guide')??choices.at(-1))?.year);
  const road=useMemo(()=>roadPosition(lap,year),[lap,year]);
  const {controls,target,line}=useLinePlacement({lap,progress:cursor/count,road,vehicle,pending,apply:onApplyDriver});
  const panel=useMemo(()=>{
    if(!road)return;
    const m=Math.min(680,Math.ceil(span/count*road.n));
    const samples=Array.from({length:m+1},(_,i)=>road.at((start+i*span/m)/count));
    const x=(station:number)=>(station*count-start)*width/span;
    const left=Math.max(...samples.map(s=>s.left)),right=Math.max(...samples.map(s=>s.right));
    const y=(offset:number)=>3+(height-6)*(left-offset)/(left+right);
    const poly=(values:number[],back=false)=>values.map((_,i)=>{
      const k=back?m-i:i;
      return fixed(k*width/m)+','+fixed(y(values[k]));
    }).join(' ');
    const top=poly(samples.map(s=>s.left));
    const bottom=poly(samples.map(s=>-s.right),true);
    const lane=poly(samples.map(s=>s.offset));
    const body=poly(samples.map(s=>s.offset+carWidth/2))+' '+poly(samples.map(s=>s.offset-carWidth/2),true);
    const zero=y(0);
    const bands=[];
    const half=road.clip&&lap.vehicleId!=='aeroFormula'?1:carWidth/2;
    for(const [a,b,side] of road.preference?.zones??[]){
      for(const lap of [-1,0,1]){
        const pa=limit(x(lap+a/road.length)),pb=limit(x(lap+b/road.length));
        if(pa>=pb)continue;
        const section=road.at((a+b)/(2*road.length));
        const fraction=Math.abs(side)===2?.60:.18;
        const from=side>0?0:side<0?y(-(section.right-half)*fraction):y((section.left-half)*.45);
        const to=side>0?y((section.left-half)*fraction):side<0?height:y(-(section.right-half)*.45);
        bands.push({x:pa,y:from,width:pb-pa,height:to-from});
      }
    }
    const film=road.clip;
    const marks=span<count&&lap.trackId==='yas-marina-gp'&&film?
      (lanes[String(film.year) as keyof typeof lanes]??[]).flatMap(([s,fraction])=>{
        const u=s/road.length,px=x(u+Math.round((start+span/2)/count-u));
        if(px<0||px>width)return [];
        const {left,right}=road.at(u);
        return [{x:px,y:y(((left+right)*fraction+left-right)/2)}];
      }):[];
    const tested=line&&poly(samples.map((_,i)=>{
      const k=Math.round((start+i*span/m)/count*line.length);
      return line[(k%line.length+line.length)%line.length].lineOffsetM;
    }));
    return {x,y,zero,top,bottom,lane,body,bands,marks,tested,usage:road.usage(start,span,count,carWidth)};
  },[road,lap.trackId,lap.vehicleId,carWidth,start,span,count,line]);
  if(!panel||!road)return null;
  const {x,y,zero,top,bottom,lane,body,bands,marks,tested}=panel;
  const current=road.at(cursor/count);
  const px=x(cursor/count);
  const station=chartStation(cursor,start,count);
  const observed=road.preference?.kind==='observed';
  const marker=current.side===undefined?(road.clip?'No sample':'Open choice'):
    current.side===2?'Left edge':current.side===-2?'Right edge':
    current.side>0?'Left side':current.side<0?'Right side':'Middle';
  const stamp=current.timestamp===undefined?undefined:clipStamp(current.timestamp);
  const metres=(value:number)=>fixed(value)+' m';
  return <div className="position-strip">
    <div className="position-label">
      <strong>{t('Track position')}</strong>
      {driverYear&&road.clip?<span>{t('Onboard')} · {road.clip.year} {road.clip.driver}</span>:choices.length?<select aria-label={t('Track position source')} value={year??0}
        onChange={e=>setSelection({era:!!eraChanged,field:fieldYear,year:Number(e.target.value)})}>
        <option value={0}>{t('Search guidance')}</option>
        {choices.map(c=><option value={c.year} key={c.year}>{t('Onboard')} · {c.year} {c.driver}</option>)}
      </select>:<span>{t(observed?'Search guidance':'Predicted preference')}</span>}
    </div>
    <div className="pace-plot">
      <div className="pace-axis" aria-hidden="true"><span>{t('L')}</span><span>{t('R')}</span></div>
      <div className="pace-chart">
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <defs><clipPath id={clip}><polygon points={top+' '+bottom}/></clipPath></defs>
          <g clipPath={`url(#${clip})`}>
            <rect width={width} height={height} fill="var(--surface)"/>
            {bands.map((rect,i)=><rect key={i} {...rect} fill="currentColor" fillOpacity=".32"/>)}
            <line x1={0} x2={width} y1={zero} y2={zero} stroke="var(--muted)" strokeWidth=".8" strokeDasharray="4 4"/>
            <polygon points={body} fill="var(--candidate)" fillOpacity=".22"/>
            <polyline points={lane} fill="none" stroke="var(--candidate)" strokeWidth="1.7" strokeLinejoin="round"/>
            {tested&&<polyline points={tested} fill="none" stroke="var(--text)" strokeWidth="1.8" strokeDasharray="5 3"/>}
            {marks.map((p,i)=><circle className="camera-mark" key={i} cx={p.x} cy={p.y} r="2.9" fill="var(--surface)" stroke="currentColor" strokeWidth="1.6"/>)}
          </g>
          {[top,bottom].map((edge,i)=><polyline key={i} points={edge} fill="none" stroke="var(--muted)"/>)}
          <line x1={px} x2={px} y1={0} y2={height} stroke="var(--text)"/>
          <circle cx={px} cy={y(current.offset)} r="3.2" fill="var(--candidate)" stroke="var(--chrome)"/>
          {target!==undefined&&<circle cx={px} cy={y(target)} r="4" fill="var(--chrome)" stroke="var(--text)" strokeWidth="1.8"/>}
        </svg>
        <input type="range" aria-label={t('Track position distance')} min={start} max={start+span}
          step="1" value={cursor} onChange={e=>move(Number(e.target.value))}
          aria-valuetext={Math.round(station*road.length/count).toLocaleString(locale)+' m'}/>
      </div>
    </div>
    <div className="pace-readings">
      <div><span>{t('Left clearance')}</span><strong>{metres(current.left-current.offset-carWidth/2)}</strong></div>
      <div><span>{t(road.clip?'Video sample':'Search guidance')}</span><strong>{t(marker)}</strong></div>
      <div><span>{t('Right clearance')}</span><strong>{metres(current.right+current.offset-carWidth/2)}</strong></div>
    </div>
    <div className="pace-usage">
      <span>{t('Within 1 m of edge')} <strong>{panel.usage.nearPct.toFixed(1)}%</strong></span>
      {panel.usage.observations>0&&<span>{t('Lane matches')} <b>{panel.usage.hits} / {panel.usage.observations}</b></span>}
    </div>
    {controls}
    <p>{t('Lime shows the car’s width. Clearances are measured across the road from the body to the asphalt edges.')}</p>
    {marks.length>0&&<p>{t('Hollow dots estimate the camera position from both edge lines. Mounting and camera roll affect the estimate.')}</p>}
    {observed&&lap.vehicleId!=='aeroFormula'&&<p>{t('The blue reference comes from Formula qualifying. Braking distances and cornering speeds differ by class.')}</p>}
    {road.clip?<div className="onboard-source">
      <div>
        <a href={road.clip.url} target="_blank" rel="noreferrer">{t('Official F1 onboard')} <LinkArrow/></a>
        <span>{stamp??'–:––.–'}</span>
      </div>
      <p>{t(road.clip.role==='guide'?
        'Blue marks approximate lanes seen in this qualifying lap. It helped guide the search.':
        'Blue marks approximate lanes seen in this qualifying lap. These lane labels were reserved for comparison.')}</p>
    </div>:<p>{observed?t('Blue marks broad lanes from {n} qualifying onboards. The car can deviate to find a faster path.',{n:road.preference.laps}):
      t('Blue shows predicted lanes based on the bends and a smooth path within the road limits. Unshaded stretches have no preference.')}</p>}
    {modern&&lap.trackId==='madrid-gp'?<p>{t('Madrid opened in 2026. The line uses a 2026 onboard and the Formula car uses the earlier power and drag model.')}</p>:
      eraChanged&&lap.trackId!=='sepang-gp'&&<p>{t('The 2026 sample only changes the comparison. The search used earlier seasons.')}</p>}
  </div>;
}

export function PositionProfile({lap,vehicle,length,progress,onSeek,paceSection,stock,pending,onApplyDriver}:ProfileProps){
  const {t,locale}=useI18n();
  const n=lineSamples(lap).length;
  const [cursor,move]=useState(()=>initialCursor(lap,length,n,progress,paceSection));
  const [focus,setFocus]=useState(paceSection??'');
  const options=useCornerTrials(onApplyDriver&&stock);
  const segment=studyWindow(lap,length,n,focus);
  const {start,span}=segment;
  const station=(i:number)=>Math.round(chartStation(i,start,n)*length/n).toLocaleString(locale)+' m';
  return <div className="pace-profile">
    <div className="pace-options">
      <StudySection lap={lap} length={length} count={n} focus={focus} move={move} select={setFocus}
        cursor={cursor} arcs={options}/>
    </div>
    <div className="pace-scale">
      <span>{station(start)}</span><strong>{station(cursor)}</strong><span>{station(start+span)}</span>
    </div>
    <TrackPosition lap={lap} carWidth={vehicle.widthM} start={start} span={span} count={n} cursor={cursor} move={move}
      vehicle={vehicle} pending={pending} onApplyDriver={onApplyDriver}/>
    <button className="pace-jump" type="button" disabled={pending} onClick={()=>onSeek(chartSeek(cursor,start,n))}>
      {t('Jump to {distance} in replay',{distance:station(cursor)})}
    </button>
    <CornerTrial options={options} turn={focus} stock={stock} candidate={lap.setup} pending={pending} onApply={onApplyDriver}/>
    <StraightTrial lap={lap} segment={segment} onApply={onApplyDriver} pending={pending}/>
  </div>;
}
