import {type GraphicsMode,graphicsMode} from '../three/graphicsMode';
import {cameraRecord,rememberCamera,PITCH_LIMIT,readPitch,type PitchTrims} from '../lib/cameraSettings';
import type {DrivingCamera} from './ViewModeControls';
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
  graphics:GraphicsMode;
  guides:boolean;
  instruments:boolean;
  halo:boolean;
  pitch:PitchTrims;
  motion:boolean;
  fov:number;
}
const defaults:ViewSettings={paint:{},patterns:{},finishes:{},framing:{},graphics:'auto',guides:true,instruments:true,halo:true,pitch:readPitch(null),motion:true,fov:59};
const key='smartrace.cockpit.v2';
export function loadViewSettings(useLink=true):ViewSettings{
  const settings:ViewSettings={...defaults,paint:{},patterns:{},finishes:{},framing:{}};
  try{
    const saved=cameraRecord(key);
    settings.graphics=graphicsMode(saved?.graphics);
    for(const x of ['guides','instruments','halo','motion'] as const)
      if(typeof saved?.[x]==='boolean')settings[x]=saved[x];
    // Carry forward the driver's previous centre-post preference.
    if(typeof saved?.halo!=='boolean'&&typeof saved?.pillar==='boolean')settings.halo=saved.pillar;
    settings.pitch=readPitch(saved?.pitch);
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
  if(useLink&&typeof location!=='undefined'&&!location.hash){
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

type Props={
  model:string;
  settings:ViewSettings;
  change:(s:ViewSettings)=>void;
  mode:DrivingCamera;
  orbitPitch:number;
  onOrbitPitch:(degrees?:number)=>void;
  renderer?:'webgl'|'canvas'|'svg';
};
function save(settings:ViewSettings,change:Props['change'],patch:Partial<ViewSettings>){
  const next={...settings,...patch};
  change(next);
  rememberCamera(key,next);
}

/** Also available when a previously saved renderer cannot start. */
export function GraphicsChoice({settings,change,renderer}:Pick<Props,'settings'|'change'|'renderer'>) {
  const {t}=useI18n();
  const active=settings.graphics==='auto'&&renderer&&renderer!=='svg';
  return <label className="graphics-choice">
    {t('Graphics')}
    <select aria-label={t('Graphics')} value={settings.graphics}
      onChange={e=>save(settings,change,{graphics:graphicsMode(e.target.value)})}>
      <option value="auto">{t('Auto')}{active?(renderer==='webgl'?' · WebGL':' · CPU'):''}</option>
      <option value="webgl">WebGL</option>
      <option value="cpu">CPU</option>
    </select>
  </label>;
}

const choices:Paint[]=[
  ['#072b48','#fa5342','#e2f0ec'],['#006352','#e1fa24','#cdfcf0'],
  ['#c1c7ca','#00c8b3','#212936'],['#871d32','#ffd065','#fff4dc'],
  ['#272331','#aa95fd','#e7fdff']
];
export const DriveOptions=memo(function DriveOptions({model,settings,change,mode,orbitPitch,onOrbitPitch,renderer='webgl'}:Props){
  const basic=renderer==='svg';
  const driver=mode==='driver',onboard=mode==='onboard',orbit=mode==='orbit';
  const pitch=mode==='orbit'?orbitPitch:settings.pitch[mode];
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
    save(settings,change,partial);
  }
  function resetCamera(){
    if(orbit)onOrbitPitch();
    set({
      guides:true,instruments:true,
      ...(mode==='orbit'?{}:{pitch:{...settings.pitch,[mode]:0}}),
      ...(driver?{fov:defaults.fov}:{}),
      ...(driver||onboard?{motion:true}:{}),
      ...((driver||onboard)&&model==='aeroFormula'?{halo:true}:{}),
      ...(onboard?{framing:{...settings.framing,[model]:'wide'}}:{}),
    });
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
      <header><strong>{t('Camera')}</strong>
        <button type="button" onClick={resetCamera}>{t('Reset camera')}</button>
      </header>
      <label className="pitch-range">{t('Pitch')}
        <input type="range" aria-label={t('Pitch')} min={orbit?-88:-PITCH_LIMIT} max={orbit?-3:PITCH_LIMIT} step={1}
          value={pitch} aria-valuetext={pitch+'°'}
          onChange={e=>{
            const degrees=+e.target.value;
            if(mode==='orbit')onOrbitPitch(degrees);
            else set({pitch:{...settings.pitch,[mode]:degrees}});
          }}/>
        <output>{pitch>0?'+':''}{pitch}°</output>
      </label>
      {driver&&<label className="lens-range">{t('Lens')}<input type="range" aria-label={t('Lens')} min="42" max="73" step="1" value={settings.fov} onChange={e=>set({fov:+e.target.value})}/><output>{settings.fov}°</output></label>}
      {onboard&&<div className="paint-patterns" role="group" aria-label={t('Onboard framing')}>
        {(['wide','track'] as const).map(view=><button key={view} type="button"
          aria-pressed={(settings.framing[model]??'wide')===view}
          onClick={()=>set({framing:{...settings.framing,[model]:view}})}>
          {view==='wide'?t('Wide'):t('Track focus')}</button>)}
      </div>}
      {([['halo','Halo',!basic&&(driver||onboard)&&model==='aeroFormula'],['motion','Camera motion',driver||onboard],
        ['guides','Line and apexes',true],['instruments','Telemetry overlay',true]] as const)
        .map(([k,label,visible])=>visible&&<label className="view-check" key={k}>{t(label)}
          <input type="checkbox" aria-label={t(label)} checked={settings[k]} onChange={e=>set({[k]:e.target.checked})}/></label>)}
      <GraphicsChoice settings={settings} change={change} renderer={renderer}/>
      {basic?<p className="graphics-help">{t('Using the basic 3D view.')}</p>:
        renderer==='canvas'?<p className="graphics-help">{t('CPU rendering is active. Photo mode requires WebGL.')}</p>:
        settings.graphics==='cpu'&&<p className="graphics-help">{t('CPU rendering is unavailable. Using WebGL.')}</p>}
      {!basic&&<div className="paint-settings">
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
      </div>}
    </section>}
  </div>;
});
