import {readPreference} from './interchange';
import type {CameraPose} from './trackLens';

/** Independent trims are relative to the authored aim for a given view.
 * Orbit uses its own elevation, so the focused point never leaves the car. */
export const PITCH_LIMIT=20;
export type PitchTrims={driver:number;onboard:number;chase:number};

export function readPitch(value:unknown):PitchTrims {
  const trims:PitchTrims={driver:0,onboard:0,chase:0};
  if(value&&typeof value==='object'){
    for(const key of ['driver','onboard','chase'] as const){
      const degrees=(value as Record<string,unknown>)[key];
      if(typeof degrees==='number'&&Number.isFinite(degrees)&&Math.abs(degrees)<=PITCH_LIMIT)
        trims[key]=degrees;
    }
  }
  return trims;
}

export function cameraRecord(key:string){
  try{return JSON.parse(readPreference(key)||'null')}
  catch{return null}
}
export function rememberCamera(key:string,value:unknown){
  try{localStorage.setItem(key,JSON.stringify(value))}
  catch{/* Camera adjustments still work when the browser denies storage. */}
}

const mapKey=(id:string)=>'smartrace.map.v1.'+id;
export function mapPose(id:string):CameraPose|undefined{
  const saved=cameraRecord(mapKey(id));
  if(!saved)return;
  const {x,y,zoom,rotationRad}=saved;
  if([x,y,zoom,rotationRad].every(Number.isFinite)&&zoom>=.65&&zoom<=18&&
     Math.abs(rotationRad)<=Math.PI)return {x,y,zoom,rotationRad};
}

/** Coalesce wheel and pointer events. Only explicit edits are staged,
 * so an auto-follow frame never takes the place of the chosen pose. */
export function mapChanges(){
  let pending:{id:string;pose:CameraPose|null}|undefined;
  let timer:ReturnType<typeof setTimeout>|undefined;
  function flush(){
    clearTimeout(timer);
    if(pending)rememberCamera(mapKey(pending.id),pending.pose);
    pending=undefined;
  }
  return {
    flush,
    set(id:string,pose:CameraPose|null){
      if(pending&&id!==pending.id)flush();
      pending={id,pose};
      clearTimeout(timer);
      timer=setTimeout(flush,175);
    },
  };
}
