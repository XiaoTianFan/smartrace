import { readPreference } from '../lib/interchange';
import {finishes,type Finish} from '../three/surfaceFinish';
import {patterns,type Pattern} from '../three/livery';
import {memo,useEffect,useRef,useState} from 'react';
import {useI18n} from '../i18n';
import {type Paint,stockPaint} from '../three/vehicleAsset';

export interface ViewSettings {
  paint:Record<string,Paint>;
  patterns:Record<string,Pattern>;
  finishes:Record<string,Finish>;
  framing:Record<string,'track'|'wide'>;
  guides:boolean;
  instruments:boolean;
  pillar:boolean;
  motion:boolean;
  fov:number;
}
const defaults:ViewSettings={paint:{},patterns:{},finishes:{},framing:{},guides:true,instruments:true,pillar:true,motion:true,fov:59};
const key='smartrace.cockpit.v2';
export function loadViewSettings():ViewSettings{
  const settings:ViewSettings={...defaults,paint:{},patterns:{},finishes:{},framing:{}};
  try{
    const saved=JSON.parse(readPreference(key)||'null');
    for(const x of ['guides','instruments','pillar','motion'] as const)
      if(typeof saved?.[x]==='boolean')settings[x]=saved[x];
    if(Number.isFinite(saved?.fov)&&saved.fov>=42&&saved.fov<=73)settings.fov=saved.fov;
    for(const id of Object.keys(stockPaint)){
      const layout=saved?.patterns?.[id];
      if(patterns.includes(layout))settings.patterns[id]=layout;
      const finish=saved?.finishes?.[id];
      if(finishes.includes(finish))settings.finishes[id]=finish;
      if(saved?.framing?.[id]==='track')settings.framing[id]='track';
      const p=saved?.paint?.[id];
      if(Array.isArray(p)&&p.length===3&&p.every(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)))settings.paint[id]=p as Paint;
    }
  }catch{/* In-memory preferences remain available. */}
  if(typeof location!=='undefined'&&!location.hash){
    const query=new URLSearchParams(location.search);
    const id=query.get('car'),frame=query.get('framing');
    const lens=Number(query.get('lens'));
    if(query.get('view')==='driver'&&Number.isInteger(lens)&&lens>=42&&lens<=73)
      settings.fov=lens;
    if(query.get('view')==='onboard'&&id&&Object.hasOwn(stockPaint,id)&&(frame==='track'||frame==='wide'))
      settings.framing[id]=frame;
  }
  return settings;
}

type Props={model:string;settings:ViewSettings;change:(s:ViewSettings)=>void;driver:boolean;onboard?:boolean};
const choices:Paint[]=[
  ['#072b48','#fa5342','#e2f0ec'],['#006352','#e1fa24','#cdfcf0'],
  ['#c1c7ca','#00c8b3','#212936'],['#871d32','#ffd065','#fff4dc'],
  ['#272331','#aa95fd','#e7fdff']
];
export const DriveOptions=memo(function DriveOptions({model,settings,change,driver,onboard=false}:Props){
  const {t}=useI18n();
  const [open,setOpen]=useState(false);
  const ref=useRef<HTMLDivElement>(null);
  const toggle=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(!open)return;
    const click=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false)};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);toggle.current?.focus()}};
    document.addEventListener('pointerdown',click);
    document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('keydown',escape);document.removeEventListener('pointerdown',click)};
  },[open]);
  function set(partial:Partial<ViewSettings>){
    const next={...settings,...partial};
    change(next);
    try{localStorage.setItem(key,JSON.stringify(next))}catch{/* Private mode. */}
  }
  const value=settings.paint[model]??stockPaint[model];
  const apply=(colors:Paint)=>set({paint:{...settings.paint,[model]:colors}});
  return <div className="drive-options" ref={ref}>
    <button type="button" className="options-toggle" aria-expanded={open} title={t('View and livery')} aria-label={t('View and livery')} ref={toggle} onClick={()=>setOpen(!open)}>
      <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.65" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 6h5m4 0h11M2 12h12m4 0h4M2 18h4m4 0h12"/>
        <circle cx="9" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>
      </svg>
    </button>
    {open&&<section className="options-sheet" aria-label={t('View and livery')}>
      <header><strong>{t('Livery')}</strong><button type="button" onClick={()=>set({paint:{...settings.paint,[model]:stockPaint[model]},patterns:{...settings.patterns,[model]:patterns[0]},finishes:{...settings.finishes,[model]:finishes[0]}})}>{t('Factory colors')}</button></header>
      <div className="paint-palette">{[stockPaint[model],...choices].map((p,i)=>
        <button type="button" key={i} aria-label={t('Palette {number}',{number:i+1})} onClick={()=>apply(p)} aria-pressed={value.every((c,j)=>c===p[j])}
          style={{background:'linear-gradient(115deg,'+p[0]+' 50%,'+p[1]+' 50% 82%,'+p[2]+' 82%)'}}/>)}</div>
      <div className="paint-patterns" role="group" aria-label={t("Paint pattern")}>
        {patterns.map(layout=><button key={layout} type="button" aria-pressed={(settings.patterns[model]??patterns[0])===layout}
          onClick={()=>set({patterns:{...settings.patterns,[model]:layout}})}>{t(layout)}</button>)}
      </div>
      <div className="paint-patterns" role="group" aria-label={t("Paint finish")}>
        {finishes.map(coat=><button key={coat} type="button" aria-pressed={(settings.finishes[model]??finishes[0])===coat}
          onClick={()=>set({finishes:{...settings.finishes,[model]:coat}})}>{t(coat)}</button>)}
      </div>
      <div className="paint-channels">
        {['Body','Stripe','Trim'].map((label,i)=><label key={label}>
          <input type="color" value={value[i]} onChange={e=>{const p:Paint=[...value];p[i]=e.target.value;apply(p)}}/>{t(label)}
        </label>)}
      </div>
      <a className="studio-link" href={'/studio/?car='+encodeURIComponent(model)} target="_blank" rel="noreferrer">
        {t('Compare body dimensions')} <span aria-hidden="true">↗</span>
      </a>
      <header><strong>{t('Camera')}</strong>
        <button type="button" onClick={()=>set({...defaults,paint:settings.paint,patterns:settings.patterns,finishes:settings.finishes,framing:{...settings.framing,[model]:'wide'}})}>{t('Reset camera')}</button>
      </header>
      {driver&&<label className="lens-range">{t('Lens')}<input type="range" min="42" max="73" step="1" value={settings.fov} onChange={e=>set({fov:+e.target.value})}/><output>{settings.fov}°</output></label>}
      {onboard&&<div className="paint-patterns" role="group" aria-label={t('Onboard framing')}>
        {(['wide','track'] as const).map(view=><button key={view} type="button"
          aria-pressed={(settings.framing[model]??'wide')===view}
          onClick={()=>set({framing:{...settings.framing,[model]:view}})}>
          {view==='wide'?t('Wide'):t('Track focus')}</button>)}
      </div>}
      {([['guides','Line and apexes',true],['instruments','Telemetry overlay',true],['motion','Camera motion',driver||onboard],['pillar','Halo post and pitot',(driver||onboard)&&model==='aeroFormula']] as const)
        .map(([k,label,visible])=>visible&&<label className="view-check" key={k}>{t(label)}
          <input type="checkbox" checked={settings[k]} onChange={e=>set({[k]:e.target.checked})}/></label>)}
    </section>}
  </div>;
});
