import {turnName} from '../lib/turnName';
import {useState} from 'react';
import {useI18n} from '../i18n';
import {effectiveParameters,straightAfter} from '../model/engine';
import {chartStation,studyWindow} from '../lib/roadPosition';
import type {LapResult,LineSetup} from '../model/schema';
import {setupFingerprint} from '../model/optimizationCatalog';
import type {ArcOption} from '../lib/cornerArc';

export function StudySection({lap,length,count,focus,move,select,cursor,arcs,stops}:{
  lap:LapResult;length:number;count:number;focus:string;move:(value:number)=>void;
  select:(id:string)=>void;cursor:number;arcs:Map<string,ArcOption>;stops?:Record<string,unknown>;
}){
  const {t}=useI18n();
  const links=lap.corners.flatMap((turn,i)=>{
    const gap=straightAfter(lap.corners,i,length);
    if(!gap)return [];
    const next=lap.corners[(i+1)%lap.corners.length];
    return [<option key={turn.id} value={'after-'+turn.id}>
      {turn.id} → {next.id} · {Math.round(gap)} m
    </option>];
  });
  const value=focus.startsWith('after-')&&!studyWindow(lap,length,count,focus).exit?'':focus;
  return <select value={value} aria-label={t('Replay section')} onChange={e=>{
    const id=e.target.value;
    select(id);
    move(id?studyWindow(lap,length,count,id).centre:chartStation(cursor,studyWindow(lap,length,count,focus).start,count));
  }}>
    <option value="">{t('Whole lap')}</option>
    <optgroup label={t('Turns')}>{lap.corners.map(c=><option key={c.id} value={c.id}>
      {turnName(c.physicalId,c.label,t)}{stops?.[c.id]?' · '+t('Brake'):''}{arcs.has(c.id)?' · '+t('Arc'):''}
    </option>)}</optgroup>
    {!!links.length&&<optgroup label={t('Between turns')}>{links}</optgroup>}
  </select>;
}

/** Use the existing section adjustment. Only the section after this exit
 * changes, including when the next turn lies across the start line. */
export function StraightTrial({lap,segment,pending,onApply}:{
  lap:LapResult;segment:ReturnType<typeof studyWindow>;pending?:boolean;onApply?:(setup:LineSetup)=>void;
}){
  const {t}=useI18n();
  const [edit,setEdit]=useState<{base:LineSetup;turn:string;bias:number}>();
  const [prior,restore]=useState<{base:LineSetup;turn:string;applied:string}>();
  const {exit,next,gap}=segment;
  if(!exit||!next||!gap||!onApply)return null;
  const {setup}=lap,id=exit.id;
  const current=Math.round(100*effectiveParameters(setup,id).straightBias);
  const value=edit?.base===setup&&edit.turn===id?edit.bias:current;
  const canRestore=prior?.turn===id&&value===current&&prior.applied===setupFingerprint(setup);
  function change(){
    if(pending||!onApply)return;
    if(canRestore){
      restore(undefined);
      onApply(prior.base);
    }else if(value!==current){
      const adjusted=value/100-setup.global.straightBias;
      const candidate={...setup,corners:{...setup.corners,[id]:{...setup.corners[id],straightBias:adjusted}}};
      restore({base:setup,turn:id,applied:setupFingerprint(candidate)});
      onApply(candidate);
    }
    setEdit(undefined);
  }
  return <div className="driver-trial corner-trial">
    <label className="parameter-row">
      <span>{t('Straight bias')}</span>
      <input type="range" min="-100" max="100" step="1" value={value} disabled={pending}
        aria-label={t('Straight bias')} onChange={e=>setEdit({base:setup,turn:id,bias:Number(e.target.value)})}/>
      <output>{value>0?'+':''}{value}%</output>
    </label>
    <p>{exit.id} → {next.id} · {Math.round(gap)} m. {t('Positive moves left on the next straight. Negative moves right.')}</p>
    <button type="button" className="pace-jump" disabled={pending||value===current&&!canRestore} onClick={change}>
      {pending?t('Updating lap…'):t(canRestore?'Restore straight bias':'Apply straight bias')}
    </button>
  </div>;
}
