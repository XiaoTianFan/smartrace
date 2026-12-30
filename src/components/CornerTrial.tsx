import {useMemo,useState} from 'react';
import {studyData} from '../lib/studyData';
import {validatedArc,type ArcCatalog} from '../lib/cornerArc';
import {setupFingerprint} from '../model/optimizationCatalog';
import type {LineSetup} from '../model/schema';
import {useI18n} from '../i18n';

const catalog:ArcCatalog=studyData.arcs;

/** The stock setup is already checked against layout, physics and direction.
 * Only unpack the chosen patch. Keep the previous candidate across turn changes. */
export function useCornerTrials(stock?:LineSetup){
  return useMemo(()=>new Map((stock?.spline?catalog[setupFingerprint(stock)]??[]:[]).map(arc=>[arc.turn,arc])),[stock]);
}

interface Props {
  options:ReturnType<typeof useCornerTrials>;
  turn:string;
  stock?:LineSetup;
  candidate:LineSetup;
  pending?:boolean;
  onApply?:(setup:LineSetup)=>void;
}

export function CornerTrial({options,turn,stock,candidate,pending,onApply}:Props){
  const {t}=useI18n();
  const [history,remember]=useState<{fit:string;setup:LineSetup}>();
  const fingerprint=useMemo(()=>setupFingerprint(candidate),[candidate]);
  const selected=options.get(turn);
  const arc=selected??Array.from(options.values()).find(a=>a.fit===fingerprint);
  const setup=useMemo(()=>stock&&arc&&validatedArc(stock,arc),[stock,arc]);
  if(!stock||!onApply||!options.size)return null;
  if(!arc||!setup)return turn?null:<p>{t('Select a turn marked Arc to try a rounder line.')}</p>;
  const active=arc.fit===fingerprint;
  const previous=arc.fit===history?.fit?history.setup:undefined;
  const delta=(arc.delta>0?'+':'')+arc.delta.toFixed(3)+' s';
  return <div className="driver-trial corner-trial">
    <div className="pace-readings">
      <div><span>{arc.turn} · {t('Minimum speed')}</span>
        <strong>{arc.before.toFixed(1)} → {arc.after.toFixed(1)} km/h</strong></div>
      <div><span>{t('Lap change')}</span><strong>{delta}</strong></div>
    </div>
    <button type="button" className="pace-jump" disabled={pending} onClick={()=>{
      if(pending)return;
      if(active)onApply(previous??stock);
      else{
        remember({fit:arc.fit,setup:candidate});
        onApply(setup);
      }
    }}>
      {pending?t('Updating lap…'):active?t(previous?'Restore previous candidate':'Restore optimized line'):
        t('Try rounder line')}
    </button>
    <p>{t(active?'This candidate uses the optimized line with a rounder arc through {turn}.':
      'This replaces the candidate with the optimized line and rounds off {turn}. Both figures compare with the optimized line.',{turn:arc.turn})}</p>
  </div>;
}
