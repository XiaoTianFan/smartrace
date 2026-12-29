import {useEffect, useEffectEvent, useLayoutEffect, useRef, useState} from 'react';
import {useI18n} from '../i18n';
import {Icon, formatTime} from './Icons';

type Props = {playing:boolean; time:number; duration:number; rate:number; onPlay:()=>void; onRestart:()=>void; onRate:(rate:number)=>void; onScrub:(seconds:number)=>void; onFullscreen?:(expanded:boolean,transportHeight:number)=>void};

export function ReplayControls(props:Props) {
  const {t}=useI18n();
  const button=useRef<HTMLButtonElement>(null);
  const transport=useRef<HTMLDivElement>(null);
  const [expanded,setExpanded]=useState(false);
  const [fallback,setFallback]=useState(false);
  const [idle,setIdle]=useState(false);
  const full=expanded||fallback;
  const {onFullscreen}=props;
  useLayoutEffect(()=>{
    if(!full)return;
    const bar=transport.current!;
    let last=0;
    // The bar includes the safe-area inset. Transforms used when it
    // fades out do not change the measured height or the optics.
    const measure=()=>{
      const height=bar?.getBoundingClientRect?.().height||48;
      if(height!==last)onFullscreen?.(true,height);
      last=height;
    };
    measure();
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);
    if(bar)observer?.observe(bar,{box:'border-box'});
    return ()=>{observer?.disconnect();onFullscreen?.(false,0)};
  },[full,onFullscreen]);

  const shortcut=useEffectEvent((e:KeyboardEvent)=>{
    if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.repeat||e.isComposing)return;
    if(e.key==='Escape'){
      if(fallback){setFallback(false);button.current?.focus()}
      return;
    }
    const target=e.target as HTMLElement|null;
    if(!target?.closest||target.isContentEditable||target.closest('input,select,textarea,[role="textbox"]'))return;
    const here=button.current?.closest('.scene-viewport');
    if(!here||target.closest('.scene-viewport')!==here)return;
    if(e.key==='f'||e.key==='F'){e.preventDefault();void toggle()}
    if(e.key===' '&&target.closest('.drive-canvas-host')){e.preventDefault();props.onPlay()}
  });
  const doubleClick=useEffectEvent((e:MouseEvent)=>{
    const target=e.target as HTMLElement|null;
    if(!target?.closest?.('.drive-canvas-host')||e.defaultPrevented)return;
    if(target.closest('.scene-viewport')===button.current?.closest('.scene-viewport'))void toggle();
  });
  useEffect(()=>{
    const scene=button.current!.closest<HTMLElement>('.scene-viewport')!;
    function sync(){setExpanded(document.fullscreenElement===scene)}
    document.addEventListener('fullscreenchange',sync);
    document.addEventListener('keydown',shortcut);
    document.addEventListener('dblclick',doubleClick);
    return ()=>{
      document.removeEventListener('fullscreenchange',sync);
      document.removeEventListener('keydown',shortcut);
      document.removeEventListener('dblclick',doubleClick);
      if(document.fullscreenElement===scene) void document.exitFullscreen().catch(()=>{});
    };
  },[]);
  useEffect(()=>{
    if(!full||!props.playing){setIdle(false);return}
    let timer:ReturnType<typeof setTimeout>;
    function reveal(){
      clearTimeout(timer);setIdle(false);
      timer=setTimeout(()=>setIdle(true),2600);
    }
    reveal();
    const events=['pointermove','pointerdown','keydown','focusin'];
    events.forEach(name=>document.addEventListener(name,reveal,{passive:true}));
    return ()=>{
      events.forEach(name=>document.removeEventListener(name,reveal));
      clearTimeout(timer);
    };
  },[full,props.playing]);
  useEffect(()=>{
    if(!fallback)return;
    const scene=button.current!.closest<HTMLElement>('.scene-viewport')!;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    const behind:HTMLElement[]=[];
    // A page-sized fallback lacks the browser's modal focus treatment.
    // Keep hidden editors out of the tab order and restore prior state.
    let branch:HTMLElement=scene;
    while(branch.parentElement&&branch!==document.body){
      for(const sibling of branch.parentElement.children){
        if(sibling!==branch&&sibling instanceof HTMLElement&&!sibling.inert){
          sibling.inert=true;behind.push(sibling);
        }
      }
      branch=branch.parentElement;
    }
    scene.classList.add('expanded-drive');
    return ()=>{
      scene.classList.remove('expanded-drive');document.body.style.overflow=previous;
      behind.forEach(element=>{element.inert=false});
    };
  },[fallback]);
  async function toggle(){
    const scene=button.current!.closest<HTMLElement>('.scene-viewport')!;
    if(fallback){setFallback(false);return}
    if(document.fullscreenElement===scene){await document.exitFullscreen().catch(()=>setExpanded(document.fullscreenElement===scene));return}
    try{await scene.requestFullscreen()}catch{if(button.current)setFallback(true)}
  }
  const label=t(full?'Exit fullscreen':'Fullscreen');
  return <>
    <button className="expand-drive" type="button" aria-label={label} aria-keyshortcuts="F" title={label+' (F)'} ref={button} onClick={toggle}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d={full?'M9 3V9H3 M15 3V9H21 M9 21V15H3 M15 21V15H21':'M3 9V3H9 M15 3H21V9 M3 15V21H9 M15 21H21V15'}/>
      </svg>
    </button>
    {full&&<div ref={transport} className="drive-transport" data-idle={idle&&props.playing}>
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
