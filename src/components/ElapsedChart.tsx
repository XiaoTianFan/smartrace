import {useEffect,useMemo,useState} from 'react';
import {useI18n} from '../i18n';
import {compareClocks,intervalSensitivity,modelClock,readClocks,selectClocks,type ClockPage} from '../lib/elapsed';
import {signedSeconds,type WatchTrace} from './ReplayReference';
import {LinkArrow,deltaClass,elapsedSeconds} from './Icons';
import type {LapResult} from '../model/schema';

interface Props {
  lap:LapResult;
  count:number;
  length:number;
  start:number;
  span:number;
  section:string;
  cursor:number;
  move:(bin:number)=>void;
  driver?:string;
  year?:number;
  fieldYears:string|number;
  onWatch?:WatchTrace;
  pending?:boolean;
}

/** The clock chart resets the gap at the start of the visible section.
 * Its slider and track position share the speed chart's distance bins. */
export function ElapsedChart({lap,count:n,length,start,span,section,cursor,move,
  driver,year,fieldYears,onWatch,pending}:Props){
  const {locale,t}=useI18n();
  const [page,setPage]=useState<ClockPage>();
  const [inspect,setInspect]=useState(false);
  const [failed,setFailed]=useState(false);
  const [attempt,request]=useState(0);
  useEffect(()=>{
    let active=true;
    setFailed(false);
    setInspect(false);
    setPage(undefined);
    void readClocks(lap.trackId).then(data=>{
      if(active)setPage(data);
    }).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[lap.trackId,attempt]);
  const clock=useMemo(()=>{
    if(!page||Math.abs(page.length-length)>.5)return;
    const rows=selectClocks(page,{driver,year});
    return compareClocks(modelClock(lap,n,start),rows,start,span);
  },[page,lap,n,length,start,span,driver,year]);
  const plot=useMemo(()=>{
    if(!clock)return;
    const x=(i:number)=>340*i/span;
    const y=(v:number)=>51-48*v/clock.limit;
    const points=(data:number[],reverse=false)=>Array.from({length:span+1},(_,j)=>{
      const i=reverse?span-j:j;
      return x(i).toFixed(2)+','+y(data[i]).toFixed(2);
    }).join(' ');
    return {x,y,line:points(clock.gap),band:points(clock.lower)+' '+points(clock.upper,true)};
  },[clock,span]);
  if(failed||(page&&!clock))return <div className="pace-errors" role="alert">
    <p>{t('Timing data unavailable.')}</p>
    <button type="button" onClick={()=>request(i=>i+1)}>{t('Retry')}</button>
  </div>;
  if(!clock||!plot)return <p role="status">{t('Loading telemetry…')}</p>;

  const {origin,observed,model,gap,limit,gain,loss}=clock;
  const i=cursor-start;
  const station=(j:number)=>Math.round((origin+j===n?n:(origin+j)%n)*length/n).toLocaleString(locale)+' m';
  const source=driver?driver+' '+year:'Q3 '+fieldYears;
  const x=plot.x(i);
  const fromM=Math.round(origin*length/n);
  const cap=String(+limit.toFixed(2));
  const stretch=span<=10?undefined:[gain,loss].find(v=>v?.end===i);
  // At a gain/loss marker this is the exact highlighted stretch. Elsewhere
  // use the interval ending at the cursor, bounded by the section.
  const index=Math.max(0,Math.min(clock.windows.length-1,i-clock.windows[0].end));
  const interval=clock.windows[index];
  const check=clock.windows.length>1||clock.positions?intervalSensitivity(clock.windows,index):undefined;
  const progress=origin+i===n ? .999999 : ((origin+i)%n)/n;
  return <div className="elapsed-chart">
    <div className="pace-readings">
      <div><span>{t('Candidate')}</span><strong>{elapsedSeconds(model[i])} s</strong></div>
      <div><span>{driver?source:t('Field median')}</span><strong>{elapsedSeconds(observed[i])} s</strong></div>
      <div><span>{t('Time gap')}</span><strong className={deltaClass(gap[i])}>{signedSeconds(gap[i])}</strong></div>
    </div>
    <div className="pace-plot">
      <div className="pace-axis" aria-hidden="true"><span>+{cap}</span><span>0 s</span><span>−{cap}</span></div>
      <div className="pace-chart">
        <svg viewBox="0 0 340 102" preserveAspectRatio="none" aria-hidden="true">
          {stretch&&<rect x={plot.x(stretch.start)} width={x-plot.x(stretch.start)} y="0" height="102"
            fill={stretch===gain?'var(--throttle)':'var(--brake)'} opacity=".15"/>}
          {check&&inspect&&!stretch&&clock.windows.length>1&&
            <rect x={plot.x(interval.start)} width={plot.x(interval.end)-plot.x(interval.start)}
              y="0" height="102" fill="var(--candidate)" opacity=".13"/>}
          <path d="M85 0V102 M170 0V102 M255 0V102" stroke="var(--line)" strokeDasharray="3 3"/>
          {!driver&&<polygon points={plot.band} fill="currentColor" fillOpacity=".24"/>}
          <path d="M0 51H340" stroke="currentColor" strokeWidth="1.4" strokeDasharray="4 3"/>
          <polyline points={plot.line} fill="none" stroke="var(--candidate)" strokeWidth="1.7" strokeLinejoin="round"/>
          <line x1={x} x2={x} y1="0" y2="102" stroke="var(--text)"/>
          <circle cx={x} cy={plot.y(gap[i])} r="3.3" fill="var(--candidate)" stroke="var(--chrome)"/>
        </svg>
        <input type="range" aria-label={t('Comparison distance')} aria-valuetext={station(i)+' · '+signedSeconds(gap[i])}
          min={start} max={start+span} step="1" value={cursor} onChange={e=>move(Number(e.target.value))}/>
      </div>
    </div>
    <div className="pace-scale">
      <span>{station(0)}</span><strong>{station(i)}</strong><span>{station(span)}</span>
    </div>
    <div className="elapsed-tools">
      <button type="button" onClick={()=>move(start+span)}>
        <span>{t(span===n?'Finish gap':'Section gap')}</span><b>{signedSeconds(gap[span])}</b><LinkArrow/>
      </button>
      {span>10&&[gain,loss].map((item,k)=>item&&
        <button type="button" key={k} aria-current={stretch===item?'location':undefined} onClick={()=>move(start+item.end)}>
          <span>{t(k?'Biggest loss':'Biggest gain')}<small>{station(item.start)} → {station(item.end)}</small></span>
          <b className={k?'slower':'faster'}>{signedSeconds(item.seconds)}</b><LinkArrow/>
        </button>)}
    </div>
    {onWatch&&<button type="button" className="pace-jump pace-watch" disabled={pending} onClick={()=>onWatch({
      lap,model,observed,source,channel:'delta',title:'Time gap',units:'s',
      clock:{origin,fromM,span,section},
      target:{channel:'delta',year,yearField:!driver&&year!==undefined},
    },progress)}>{t('Follow this channel in 3D')}</button>}
    <p>{t('Negative means faster. Times start at {distance} and are estimated between timing gates.',{distance:station(0)})}
      {!driver&&' '+t('Blue covers the middle half of the field.')}
      {span>10&&' '+t('Gains and losses compare stretches of about 200 m.')}</p>
    {check&&<details className="alignment-check" onToggle={event=>setInspect(event.currentTarget.open)}>
      <summary className="pace-toggle">{t('Check distance alignment')}</summary>
      {clock.windows.length>1&&<>
        <p className="alignment-window">{station(interval.start)} → {station(interval.end)}</p>
        <p>{t('Keep the simulated stretch fixed. Move the qualifying data one sample in either direction.')}</p>
        <div className="alignment-values">
          {check.offsets.map((value,k)=><div key={k}>
            <span>{k===1?t('Aligned'):(k===0?'−':'+')+Math.round(length/n)+' m'}</span>
            <strong className={value===null||Math.abs(value)<.0005?'':value<0?'faster':'slower'}>
              {value===null?'—':signedSeconds(value)}
            </strong>
          </div>)}
        </div>
        <p>{t(check.changes?'The result changes sign or reaches a tie with this shift.':
          check.both?'The result stays consistent in both directions.':
            'Only one shift fits inside this chart.')}</p>
      </>}
      {clock.positions&&<p className="alignment-source">
        {clock.positions.mean===null?
          t('A position crossing is missing. This lap uses the other drivers’ alignment.'):
          clock.positions.total===1?
          t('Mean distance mismatch for this lap was {m} m.',{m:clock.positions.mean.toFixed(1)}):
          t('Mean distance mismatch was {m} m across {n} of {total} laps with usable position data.',{
            m:clock.positions.mean.toFixed(1),n:clock.positions.checked,total:clock.positions.total})}
        {clock.positions.mean!==null&&' '+t('Each driver is checked against a distance estimate from the other drivers.')}
      </p>}
    </details>}
  </div>;
}
