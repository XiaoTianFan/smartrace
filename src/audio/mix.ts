import {readPreference} from '../lib/interchange';

export const audioKey='smartrace.sound.v1';
export const defaultMix={master:63,motor:90,contact:88,air:78,opponent:69,muted:false};
export type Mix=typeof defaultMix;

export function readMix():Mix {
  const mix={...defaultMix};
  try{
    const parsed=JSON.parse(readPreference(audioKey)||'null');
    if(typeof parsed?.muted==='boolean')mix.muted=parsed.muted;
    for(const k of ['master','motor','contact','air','opponent'] as const){
      const v=parsed?.[k];
      if(Number.isInteger(v)&&v>=0&&v<=100)mix[k]=v;
    }
  }catch{/* Ignore invalid preferences. */}
  return mix;
}
export function audible(mix:Mix){
  return !mix.muted&&mix.master>0;
}
export function saveMix(value:Mix){
  try{ localStorage.setItem(audioKey,JSON.stringify(value)) }
  catch{/* Private sessions can continue mixing in memory. */}
}
