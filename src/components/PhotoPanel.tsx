import {useLayoutEffect,useRef,useState} from 'react';
import {Vector3,type PerspectiveCamera,type Scene,type WebGLRenderer} from 'three';
import type {CarModel} from '../three/carModel';
import {apertures,focalLength,focusDistance,type Aperture} from '../three/lens';
import {photograph} from '../three/photograph';
import {useI18n} from '../i18n';
import {cameraRecord,rememberCamera} from '../lib/cameraSettings';

const planes=['Nose','Centre','Tail'] as const;
const photoKey='smartrace.photo.v1';
export function photoPreferences():{aperture:Aperture;plane:typeof planes[number]}{
  const saved=cameraRecord(photoKey);
  return {aperture:apertures.includes(saved?.aperture)?saved.aperture:5.6,
    plane:planes.includes(saved?.plane)?saved.plane:'Centre'};
}

type Job=ReturnType<typeof photograph>;
interface Active {
  plate:Job;
  tick:number;
}
interface Props {
  renderer:WebGLRenderer;
  scene:Scene;
  car:CarModel;
  camera:PerspectiveCamera;
  filename:string;
  invalidate:{current:(()=>void)|undefined};
  close:()=>void;
}

function depth(camera:PerspectiveCamera,car:CarModel,plane:typeof planes[number]){
  if(!car.bounds||plane==='Centre')return camera.focus;
  const {min,max}=car.bounds;
  const target=new Vector3(0,.48,plane==='Nose'?min.z+.46:max.z-.42);
  return focusDistance(camera,target.applyMatrix4(car.group.matrixWorld));
}

/** This component owns its animation only while the replay clock is stopped.
 * Changes to the framing or scene cancel the shutter and revoke old downloads.
 * The displayed photo is the actual PNG, with the original live view behind it. */
export function PhotoPanel({renderer,scene,car,camera,filename,invalidate,close}:Props){
  const {t}=useI18n();
  const [prefs,setPrefs]=useState(photoPreferences);
  const {aperture,plane}=prefs;
  function setAperture(aperture:Aperture){
    const next={aperture,plane};
    setPrefs(next);rememberCamera(photoKey,next);
  }
  function setPlane(plane:typeof planes[number]){
    const next={aperture,plane};
    setPrefs(next);rememberCamera(photoKey,next);
  }
  const [progress,setProgress]=useState<number|null>(null);
  const [failure,setFailure]=useState(false);
  const [url,setUrl]=useState<string>();
  const [lens,setLens]=useState(()=>Math.round(focalLength(camera)));
  const [metres,setMetres]=useState(()=>depth(camera,car,plane).toFixed(1));
  const [size,setSize]=useState('');
  const live=useRef<Active|undefined>(undefined),file=useRef<string|undefined>(undefined);
  const back=useRef<HTMLButtonElement>(null);

  function release(){
    if(live.current){
      cancelAnimationFrame(live.current.tick);
      live.current.plate.dispose();
      live.current=undefined;
    }
    if(file.current){
      URL.revokeObjectURL(file.current);
      file.current=undefined;
    }
  }
  function reset(){
    release();
    setFailure(false);setUrl(undefined);setProgress(null);
    setLens(Math.round(focalLength(camera)));
    setMetres(depth(camera,car,plane).toFixed(1));
  }
  function failed(){
    release();setProgress(null);setFailure(true);
  }
  useLayoutEffect(()=>{
    back.current?.focus({preventScroll:true});
    function escape(event:KeyboardEvent){
      if(event.key==='Escape'){event.preventDefault();close()}
    }
    document.addEventListener('keydown',escape,true);
    return ()=>document.removeEventListener('keydown',escape,true);
  },[close]);
  useLayoutEffect(()=>{
    invalidate.current=reset;
    reset();
    return ()=>{invalidate.current=undefined;release()};
  },[camera,renderer,car,invalidate,aperture,plane]);

  function expose(){
    reset();
    let job:Active;
    try{
      const plate=photograph(renderer,scene,camera,aperture,depth(camera,car,plane));
      live.current=job={plate,tick:0};
      setSize(plate.width+' × '+plate.height);
    }catch{failed();return}
    setProgress(0);
    function step(){
      if(live.current!==job)return;
      const {plate}=job;
      try{
        plate.step();
        if(plate.completed<plate.n){
          setProgress(Math.floor(plate.completed/plate.n*100));
          job.tick=requestAnimationFrame(step);
          return;
        }
        const canvas=document.createElement('canvas');
        canvas.width=plate.width;canvas.height=plate.height;
        const ctx=canvas.getContext('2d');
        if(!ctx)throw new Error('Image export unavailable');
        const frame=ctx.createImageData(canvas.width,canvas.height);
        frame.data.set(plate.pixels());
        plate.dispose();
        ctx.putImageData(frame,0,0);
        canvas.toBlob(blob=>{
          if(live.current!==job)return;
          if(!blob)return failed();
          try{
            file.current=URL.createObjectURL(blob);
            live.current=undefined;
            setUrl(file.current);setProgress(null);
          }catch{failed()}
        },'image/png');
      }catch{failed()}
    }
    job.tick=requestAnimationFrame(step);
  }

  const busy=progress!==null;
  return <>
    {url&&<img className="photo-plate" alt={t('Captured replay photo')} src={url}/>}
    <div className="orbit-lens photo-tools" role="group" aria-label={t('Photo mode')}>
      <div className="photo-meta" role="status">{failure?t('Could not render photo'):busy?
        t('Rendering photo · {percent}%',{percent:progress}):url?size:lens+' mm · '+metres+' m'}</div>
      <button ref={back} type="button" aria-label={t('Exit photo mode')} title={t('Exit photo mode')} onClick={close}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 5 19 19M19 5 5 19"/></svg>
      </button>
      <select aria-label={t('Aperture')} title={t('Aperture')} disabled={busy} value={aperture}
        onChange={e=>setAperture(+e.currentTarget.value as Aperture)}>
        {apertures.map(value=><option key={value} value={value}>ƒ/{value}</option>)}
      </select>
      <select aria-label={t('Focus on')} title={t('Focus on')} disabled={busy} value={plane}
        onChange={e=>setPlane(e.currentTarget.value as typeof plane)}>
        {planes.map(value=><option key={value} value={value}>{t(value)}</option>)}
      </select>
      {url?<a className="photo-export" download={filename+'.png'} href={url}>{t('Save PNG')}</a>:
        <button type="button" className="photo-export" onClick={busy?reset:expose}>{t(busy?'Cancel':'Capture')}</button>}
    </div>
  </>;
}
