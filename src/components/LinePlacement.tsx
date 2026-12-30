import {useEffect,useMemo,useState} from 'react';
import {tracks} from '../data';
import {useI18n} from '../i18n';
import {lineSamples} from '../model/lineSeries';
import {setupFingerprint} from '../model/optimizationCatalog';
import type {LapResult,LineSetup,VehicleProfile} from '../model/schema';
import {liveQueue} from '../lib/liveReplay';
import {placementLimits,placeLine,suggestedReach} from '../lib/placeLine';
import {maxSlew,steeringLimit} from '../model/steeringLimits';
import type {roadPosition} from '../lib/roadPosition';
import {deltaClass,formatDelta} from './Icons';

type Draft={base:LapResult;station:number;target:number;reach:number};
type Result={draft:Draft;lap?:LapResult};
type History={before:LineSetup;after:string};
type Props={
  lap:LapResult;
  progress:number;
  road:ReturnType<typeof roadPosition>;
  vehicle?:VehicleProfile;
  pending?:boolean;
  apply?:(setup:LineSetup)=>void;
};

const signed=(m:number)=>(m>0?'+':'')+m.toFixed(2)+' m';

/** Only the marker moves while dragging. Test the actual path after the
 * edit settles and reuse the same worker result when committing it. */
export function useLinePlacement({lap,progress,road,vehicle,pending,apply}:Props){
  const {t,locale}=useI18n();
  const [open,toggle]=useState(false);
  const [edit,update]=useState<Draft>();
  const [result,show]=useState<Result>();
  const [history,remember]=useState<History[]>([]);
  const available=!!(road&&lap.setup.spline&&vehicle&&apply);
  const station=road?Math.round((progress-Math.floor(progress))*road.n)%road.n:0;
  const u=road?station/road.n:0;
  const draft=open&&available&&edit?.base===lap&&edit.station===station?edit:undefined;
  const solved=draft&&result?.draft===draft?result:undefined;
  const fingerprint=useMemo(()=>history.length?setupFingerprint(lap.setup):'', [history,lap]);
  const prior=history.at(-1);
  const undo=prior&&prior.after===fingerprint?prior:undefined;

  useEffect(()=>{
    if(edit&&!draft){update(undefined);show(undefined);}
  },[edit,draft]);

  useEffect(()=>{
    if(!draft||!road||!vehicle||pending)return;
    let active=true;
    const request=async()=>{
      try{
        // Avoid building up work behind another wheel or slider edit.
        await liveQueue.idle();
        if(!active)return;
        const track=tracks.find(t=>t.id===lap.trackId)!;
        const guide=placeLine(lap.setup,road,vehicle.widthM,u,draft.target,draft.reach);
        if(guide===lap.setup){show({draft});return;}
        const preview=await liveQueue.forStudy(track,vehicle).get(guide);
        if(!active)return;
        const d=preview.diagnostics;
        const ok=d.converged&&d.minimumBoundaryClearanceM>=.24999&&
          d.maximumGripUsage<=1.0005&&d.maximumConstraintViolationMps2<=.0001&&
          Number.isFinite(preview.lapTimeS)&&preview.lapTimeS>0&&maxSlew(preview)<=steeringLimit(lap);
        show({draft,lap:ok?preview:undefined});
      }catch{if(active)show({draft});}
    };
    const timer=setTimeout(()=>void request(),240);
    return ()=>{active=false;clearTimeout(timer);};
  },[draft,road,lap,pending,u,vehicle]);

  if(!available||!vehicle||!road||!apply)return {};
  const current=road.at(u);
  const {left,right}=placementLimits(current,vehicle.widthM);
  const min=-Math.floor(right*100),max=Math.floor(left*100);
  const target=draft?.target??current.offset;
  const reach=draft?.reach??(open?suggestedReach(lineSamples(lap)[station].speedMps):100);
  const distance=Math.round(u*road.length).toLocaleString(locale);
  const hint=current.side;
  const lane=hint===undefined?undefined:hint===0?0:(hint>0?left:-right)*(Math.abs(hint)===2?.86:.44);
  const change=(targetM:number,reachM=reach)=>{
    const target=Math.min(max,Math.max(min,Math.round(targetM*100)))/100;
    update(Math.abs(target-current.offset)<.005?undefined:{base:lap,station,target,reach:reachM});
    show(undefined);
  };
  const clear=()=>{update(undefined);show(undefined);};
  const trial=solved?.lap;
  const line=trial&&lineSamples(trial);
  const after=line?.[station],delta=(trial?.lapTimeS??lap.lapTimeS)-lap.lapTimeS;
  const controls=<div className="place-line">
    <button className="pace-toggle" type="button" aria-expanded={open} disabled={pending}
      onClick={()=>{clear();toggle(!open);}}>
      {t('Adjust line at {distance} m',{distance})}<span aria-hidden="true">{open?'−':'+'}</span>
    </button>
    {open&&<div className="place-content">
      <div className="place-choices">
        <button type="button" disabled={pending} onClick={()=>change(max/100)}>{t('Left edge')}</button>
        <button type="button" disabled={pending} onClick={()=>change(0)}>{t('Centre')}</button>
        <button type="button" disabled={pending} onClick={()=>change(min/100)}>{t('Right edge')}</button>
        {lane!==undefined&&<button type="button" disabled={pending} className="place-hint"
          onClick={()=>change(lane)}>{t(road.clip?'Use video lane':'Use guide')}</button>}
      </div>
      <label>
        <span>{t('Target offset')}</span>
        <input type="range" min={min} max={max} dir="rtl" step="1"
          value={Math.max(min,Math.min(max,Math.round(target*100)))}
          aria-valuetext={signed(target)} disabled={pending} onChange={e=>change(Number(e.target.value)/100)}/>
        <output>{signed(target)}</output>
      </label>
      <label>
        <span>{t('Blend distance')}</span>
        <input type="range" min={50} max={320} step="10" value={reach} disabled={pending||!draft}
          aria-valuetext={reach+' m'} onChange={e=>change(target,Number(e.target.value))}/>
        <output>{reach} m</output>
      </label>
      <p>{t('Positive is left. Blend distance is the space to change line on each side of this point.')}</p>
      <div role="status" aria-live="polite">
        {draft&&!solved&&<p>{t('Updating lap…')}</p>}
        {solved&&!trial&&<p>{t('This line could not be validated. Try a smaller change or a longer blend.')}</p>}
        {after&&<>
          <div className="pace-readings">
            <div><span>{t('Actual offset')}</span><strong>{signed(after.lineOffsetM)}</strong></div>
            <div><span>{t('Speed')}</span><strong>{after.speedKph.toFixed(1)} km/h</strong></div>
            <div><span>{t('Lap change')}</span><strong className={deltaClass(delta)}>{formatDelta(delta)} s</strong></div>
          </div>
          <p>{t('The dashed line is the tested path. A smooth approach and track limits can move it away from the target.')}</p>
        </>}
      </div>
      {draft?<div className="place-actions">
        <button type="button" disabled={pending} onClick={clear}>{t('Cancel')}</button>
        <button type="button" disabled={!trial||pending} onClick={()=>{
          if(!trial||pending)return;
          remember([...(undo?history.slice(-7):[]),{before:lap.setup,after:setupFingerprint(trial.setup)}]);
          clear();apply(trial.setup);
        }}>{t('Apply tested line')}</button>
      </div>:undo&&<button type="button" className="pace-jump" disabled={pending}
        onClick={()=>{remember(history.slice(0,-1));apply(undo.before);}}>{t('Undo line edit')}</button>}
    </div>}
  </div>;
  return {controls,target:draft?.target,line};
}
