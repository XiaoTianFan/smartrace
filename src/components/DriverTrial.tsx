import {useState} from 'react';
import {useI18n} from '../i18n';
import {formatTime} from './Icons';
import type {LineSetup} from '../model/schema';
import {lineSetupsMatch} from '../lib/optimizedDefaults';
import type {matchedFits} from '../lib/driverFits';

interface Props {
  fit:ReturnType<typeof matchedFits>[number];
  candidate:LineSetup;
  stock:LineSetup;
  previous?:LineSetup;
  remember:(setup:LineSetup)=>void;
  onApply:(setup:LineSetup)=>void;
  pending?:boolean;
  fromEarlier?:boolean;
  focus?:string;
  onInspect:(id:string)=>void;
}

/** Roles and the lap marker stay fixed while a new candidate is being
 * solved. Replacing the candidate never changes a pinned baseline. */
export function DriverTrial({fit,fromEarlier,candidate,stock,onApply,pending,previous,remember,focus,onInspect}:Props){
  const {t}=useI18n();
  const applied=lineSetupsMatch(fit.setup,candidate);
  const [saved,setSaved]=useState<{key:string;setup:LineSetup}>();
  const zones=fromEarlier?[]:fit.turns;
  const zone=zones.find(q=>q.turn===focus)??zones.find(q=>lineSetupsMatch(q.setup,candidate));
  const active=zone&&lineSetupsMatch(zone.setup,candidate);
  const undo=zone?.fit===saved?.key?saved?.setup:undefined;
  function tryZone(){
    if(!zone||pending)return;
    if(active)onApply(undo??stock);
    else {
      setSaved({key:zone.fit,setup:candidate});
      onApply(zone.setup);
    }
  }
  function toggle(){
    if(pending)return;
    if(applied)onApply(previous??stock);
    else{
      remember(candidate);
      onApply(fit.setup);
    }
  }
  return <div className="driver-trial">
    <button className="pace-jump" type="button" disabled={pending} onClick={toggle}>
      {pending?t('Updating lap…'):applied?t(previous?'Restore previous candidate':'Restore optimized line'):
        t('Try {driver} fit',{driver:fit.driver+' '+fit.year})+' · '+formatTime(fit.seconds)}
    </button>
    <p>{fromEarlier?t('The controls come from {driver} in {year}. No adjustments were made for this later lap or field.',{driver:fit.driver,year:fit.year}):
      applied?t('The fitted candidate is active. You can edit the inputs in each turn.'):
      t('This replaces the candidate with {n} slider edits fitted to this lap. The solver keeps the stock car and calculates the speed again.',{n:fit.edits})}</p>
    {!!zones.length&&<div className="braking-options">
      <span>{t('Braking trials')}</span>
      {zones.map(({turn})=><button type="button" key={turn} aria-pressed={turn===focus}
        aria-label={t('Inspect {turn} braking zone',{turn})} disabled={pending} onClick={()=>onInspect(turn)}>{turn}</button>)}
    </div>}
    {zone&&<div className="braking-trial">
      <button type="button" className="pace-jump" disabled={pending} onClick={tryZone}>
        {pending?t('Updating lap…'):active?t(undo?'Restore previous candidate':'Restore optimized line'):
          t('Try {turn} braking zone',{turn:zone.turn})+' · '+formatTime(zone.seconds)}
      </button>
      <p>{t('This trial edits {turn} on the optimized line. Minimum speed changes from {before} to {after} km/h. {driver} reached {observed} km/h here.',
        {turn:zone.turn,before:zone.before.toFixed(1),after:zone.after.toFixed(1),driver:fit.driver,observed:zone.observed.toFixed(1)})}</p>
    </div>}
  </div>;
}
