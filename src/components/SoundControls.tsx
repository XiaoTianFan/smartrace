import {memo,useCallback,useEffect,useRef,useState} from 'react';
import {audible,defaultMix,type Mix} from '../audio/mix';
import type {AudioStatus} from '../audio/session';
import type {WatchLevels} from '../audio/meter';
import {useI18n} from '../i18n';

const stems=[['master','Master'],['motor','Engine'],['contact','Tyres & brakes'],
  ['air','Wind & crowd'],['opponent','Baseline car']] as const;
type Props={mix:Mix;status:AudioStatus;change:(next:Mix)=>void;watchLevels?:WatchLevels};

export const SoundControls=memo(function SoundControls({mix,status,change,watchLevels}:Props){
  const {t}=useI18n();
  const [open,setOpen]=useState(false);
  const root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
  const left=useRef<HTMLElement>(null),right=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!open||!watchLevels||status!=='active')return;
    const l=left.current,r=right.current;
    if(!l||!r)return;
    const stop=watchLevels((a,b)=>{
      l.style.transform='scaleX('+a+')';
      r.style.transform='scaleX('+b+')';
    });
    return ()=>{stop?.();l.style.transform=r.style.transform=''};
  },[open,status,watchLevels]);
  const problem=status==='blocked'||status==='error';
  const on=audible(mix)&&!problem;
  const toggle=useCallback(()=>{
    change({...mix,muted:on,master:mix.master||defaultMix.master});
  },[change,mix,on]);
  useEffect(()=>{
    function key(event:KeyboardEvent){
      if(event.defaultPrevented||event.isComposing||event.repeat||event.ctrlKey||event.altKey||event.metaKey)return;
      if(event.key==='Escape'&&open){
        setOpen(false);button.current?.focus({preventScroll:true});return;
      }
      const target=event.target as HTMLElement|null;
      if(event.key.toLowerCase()==='m'&&!target?.isContentEditable&&
        !target?.closest?.('textarea,input,select,[role="textbox"],[role="dialog"]')&&
        !document.querySelector?.('[role="dialog"]')){
        event.preventDefault();toggle();
      }
    }
    const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};
    document.addEventListener('keydown',key);
    if(open)document.addEventListener('pointerdown',outside);
    return ()=>{
      document.removeEventListener('keydown',key);
      document.removeEventListener('pointerdown',outside);
    };
  },[toggle,open]);
  const hint=problem?t('Retry sound'):t(on?'Mute replay':'Enable sound');
  return <div ref={root} className="sound-controls" data-sound={status}>
    <div className="speaker">
      <button type="button" className="speaker-toggle" aria-label={hint} title={hint+' (M)'}
        aria-keyshortcuts="M" onClick={toggle}>
        <svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8"
          strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
          <path d="M3 9H7L12 5V19L7 15H3Z"/>
          {on?<path d="M15.5 8.5a5 5 0 0 1 0 7M18.4 5.5a9.2 9.2 0 0 1 0 13"/>:<path d="m16 9 6 6m0-6-6 6"/>}
        </svg>
      </button>
      <button type="button" className="mixer-toggle" aria-label={t('Sound mixer')} title={t('Sound mixer')}
        ref={button} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d={open?'m2 8 4-4 4 4':'m2 4 4 4 4-4'}/>
        </svg>
      </button>
    </div>
    {open&&<section className="options-sheet sound-sheet" aria-label={t('Replay audio')}>
      <header><strong>{t('Sound mixer')}</strong>
        <span className="stereo-level" aria-hidden="true"><i><b ref={left}/></i><i><b ref={right}/></i></span>
        <button type="button" onClick={()=>change({...defaultMix})}>{t('Reset mix')}</button>
      </header>
      {stems.map(([key,label])=><label className="mix-range" key={key}>
        {t(label)}
        <input type="range" min={0} max={100} step={1} value={mix[key]} aria-label={t(label)} aria-valuetext={mix[key]+'%'}
          onChange={e=>change({...mix,[key]:+e.currentTarget.value,muted:key==='master'?false:mix.muted})}/>
        <output>{mix[key]}%</output>
      </label>)}
      <button type="button" className="mix-action" onClick={toggle}>{hint}</button>
      {problem&&<span role="status">{t(status==='blocked'?'Tap to resume audio':'Audio unavailable')}</span>}
    </section>}
  </div>;
});
