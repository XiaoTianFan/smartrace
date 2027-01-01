import {useCallback,useEffect,useLayoutEffect,useState} from 'react';
import {audible,readMix,saveMix,type Mix} from './mix';
import {AudioSession,type AudioStatus} from './session';
import type {ReplayInput} from './signal';

export function useReplayAudio(input:ReplayInput,playing:boolean,toggle:()=>void,buffering=false){
  const [status,notify]=useState<AudioStatus>('idle');
  const [sound]=useState(()=>new AudioSession(notify));
  const [mix,store]=useState(readMix);
  useEffect(()=>{
    const onChange=()=>sound.visibility(document.hidden);
    const hide=()=>sound.visibility(true);
    const show=()=>sound.visibility(!!document.hidden);
    show();
    document.addEventListener('visibilitychange',onChange);
    window.addEventListener?.('pagehide',hide);
    window.addEventListener?.('pageshow',show);
    return ()=>{
      document.removeEventListener('visibilitychange',onChange);
      window.removeEventListener?.('pagehide',hide);
      window.removeEventListener?.('pageshow',show);
      sound.dispose();
    };
  },[sound]);
  useLayoutEffect(()=>sound.update(input,mix,playing,buffering),[input,mix,playing,buffering,sound]);
  const change=useCallback((next:Mix)=>{
    if(playing&&audible(next)&&(!audible(mix)||status==='blocked'||status==='error'))sound.unlock();
    store(next);saveMix(next);
  },[playing,status,mix,sound]);
  const onPlay=useCallback(()=>{
    if(!playing&&audible(mix))sound.unlock();
    toggle();
  },[playing,mix,sound,toggle]);
  return {onPlay,mix,change,status,watchLevels:sound.watchLevels};
}
