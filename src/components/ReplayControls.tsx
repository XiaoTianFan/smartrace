import {useEffect, useRef, useState} from 'react';
import {useI18n} from '../i18n';
import {Icon, formatTime} from './Icons';

type Props = {playing:boolean; time:number; duration:number; rate:number; onPlay:()=>void; onRestart:()=>void; onRate:(rate:number)=>void; onScrub:(seconds:number)=>void};

export function ReplayControls(props:Props) {
  const {t}=useI18n();
  const button=useRef<HTMLButtonElement>(null);
  const [expanded,setExpanded]=useState(false);
  const [fallback,setFallback]=useState(false);
  useEffect(()=>{
    const scene=button.current!.closest<HTMLElement>('.scene-viewport')!;
    function sync(){setExpanded(document.fullscreenElement===scene)}
    function escape(e:KeyboardEvent){if(e.key==='Escape') setFallback(false)}
    document.addEventListener('fullscreenchange',sync);
    document.addEventListener('keydown',escape);
    return ()=>{
      document.removeEventListener('fullscreenchange',sync);
      document.removeEventListener('keydown',escape);
      if(document.fullscreenElement===scene) void document.exitFullscreen().catch(()=>{});
    };
  },[]);
  useEffect(()=>{
    if(!fallback)return;
    const scene=button.current!.closest<HTMLElement>('.scene-viewport')!;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    scene.classList.add('expanded-drive');
    return ()=>{scene.classList.remove('expanded-drive');document.body.style.overflow=previous};
  },[fallback]);
  async function toggle(){
    const scene=button.current!.closest<HTMLElement>('.scene-viewport')!;
    if(fallback){setFallback(false);return}
    if(document.fullscreenElement===scene){await document.exitFullscreen();return}
    try{await scene.requestFullscreen()}catch{if(button.current)setFallback(true)}
  }
  const full=expanded||fallback;
  const label=t(full?'Exit fullscreen':'Fullscreen');
  return <>
    <button className="expand-drive" type="button" aria-label={label} title={label} ref={button} onClick={toggle}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d={full?'M9 3V9H3 M15 3V9H21 M9 21V15H3 M15 21V15H21':'M3 9V3H9 M15 3H21V9 M3 15V21H9 M15 21H21V15'}/>
      </svg>
    </button>
    {full&&<div className="drive-transport">
      <button type="button" onClick={props.onPlay} aria-label={t(props.playing?'Pause playback':'Play lap')}><Icon name={props.playing?'pause':'play'}/></button>
      <button type="button" onClick={props.onRestart} aria-label={t("Restart lap")}><Icon name="reset"/></button>
      <output>{formatTime(props.time,2)}</output>
      <input type="range" min={0} max={props.duration} step="0.001" value={props.time} aria-label={t('Seek replay')} onChange={e=>props.onScrub(+e.target.value)}/>
      <output>{formatTime(props.duration,2)}</output>
      <select value={props.rate} onChange={e=>props.onRate(+e.target.value)} aria-label={t('Playback speed')}>{[.25,.5,1,2,4].map(r=><option key={r} value={r}>{r}×</option>)}</select>
    </div>}
  </>;
}

export function Pedals({brake,throttle}:{brake:number;throttle:number}){
  const {t}=useI18n();
  return <div className="drive-pedals">{[brake,throttle].map((v,i)=>{
    const value=Math.max(0,Math.min(100,v)),label=t(i?'Throttle':'Brake');
    return <div key={i} className={i?'gas':'stop'} role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <span>{label}</span><b>{Math.round(value)}%</b><i><em style={{transform:'scaleX('+value/100+')'}}/></i>
    </div>
  })}</div>
}
