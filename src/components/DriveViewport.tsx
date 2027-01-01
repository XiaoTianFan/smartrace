import { type InspectionView, attachInspection, inspectionView, inspectionAngle, startingInspection, zoomView, rememberInspection, setInspectionPitch } from '../three/inspection';
import type { DrivingCamera } from './ViewModeControls';
import { slowWebGLPlayback } from '../three/graphicsMode';
import { circuitVisibility } from '../three/visibility';
import { driveCamera, frameViewport } from '../three/camera';
import {DriveOptions,GraphicsChoice,loadViewSettings,type ViewSettings} from './DriveOptions';
import {loadVehicle,stockPaint} from '../three/vehicleAsset';
import {createGhost} from '../three/ghost';
import {daylight} from '../three/daylight';
import {PhotoPanel} from './PhotoPanel';
import {hasDeployment,wingStatus} from '../lib/wingStatus';
import {Pedals} from './ReplayControls';
import { useI18n } from '../i18n';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { LapFrame, LapResult, TrackDefinition, VehicleProfile } from '../model';
import { createCarModel } from '../three/carModel';
import { createTrackScene,loadTrackScene } from '../three/trackScene';
import {regripFor} from '../three/driverHands';
import { poseAtFrame } from '../three/driveMath';
import {roadHeight,type RoadHeight} from '../three/roadHeight';
import { createDriveRenderer, prepareSoftwareCar, prepareSoftwareTrack, updateSoftwareBoardOrder, type DriveRenderer } from '../three/softwareRenderer';
import { DriveMinimap } from './DriveMinimap';
import { RevCounter } from '../audio/powertrain';

export type DriveCameraMode = DrivingCamera;

interface Props {
  baseline:LapResult;
  baselineFrame:LapFrame;
  showBaseline:boolean;
  onBaselineVisibility:()=>void;
  track: TrackDefinition;
  lap: LapResult;
  frame: LapFrame;
  vehicle: VehicleProfile;
  cameraMode: DriveCameraMode;
  useCameraLink?:boolean;
  transportHeight?: number;
  playing: boolean;
  onMapView?: () => void;
  onPause?: () => void;
  onReadyChange?: (ready:boolean) => void;
  onInspection?:(view:InspectionView)=>void;
}

interface SceneRuntime {
  renderer: DriveRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  road: ReturnType<typeof createTrackScene> | null;
  car: ReturnType<typeof createCarModel> | null;
  draw: () => void;
  ghost?:ReturnType<typeof createGhost>;
  lighting?:ReturnType<typeof daylight>;
  surface?:RoadHeight;
  vehicle?:VehicleProfile;
  track?:TrackDefinition;
  refresh:()=>void;
  contextLost: boolean;
  waiting:boolean;
  frameReady?:()=>void;
  applySettings:()=>void;
  lap: LapResult | null;
  previousProgress: number;
  previousPlaying: boolean;
  completedLaps: number;
}

const degreesToRadians = Math.PI / 180;
const driverViewName = 'Driver-seat perspective';
const chaseViewName = 'Car-following chase perspective';

/** The existing lap clock owns animation. Every frame, including a paused seek,
 * places the car and its rigidly attached camera from that exact sample. */
export function DriveViewport({ onReadyChange,onInspection,baseline,baselineFrame,showBaseline,onBaselineVisibility,track, lap, frame, vehicle, cameraMode, playing, onPause, onMapView,transportHeight=0,useCameraLink=true }: Props) {
  const {t} = useI18n();
  const canvasHost = useRef<HTMLDivElement>(null);
  const [initialOrbit]=useState(()=>startingInspection(useCameraLink));
  const orbit = useRef(initialOrbit);
  // Share the live pose once. The audio thread samples the orientation at
  // the replay rate without scheduling React work for every pointer event.
  useLayoutEffect(()=>{onInspection?.(orbit.current)},[onInspection]);
  const [photoOpen,setPhotoOpen]=useState(false);
  const invalidate=useRef<(()=>void)|undefined>(undefined);
  const photoToggle=useRef<HTMLButtonElement>(null);
  const closePhoto=useCallback(()=>{
    setPhotoOpen(false);
    requestAnimationFrame(()=>photoToggle.current?.focus({preventScroll:true}));
  },[]);
  const [angle,setAngle]=useState(()=>inspectionAngle(initialOrbit));
  const [orbitPitch,setOrbitPitch]=useState(()=>Math.round(-initialOrbit.elevation/degreesToRadians));
  const runtime = useRef<SceneRuntime | null>(null);
  const [preferences,changeSettings]=useState(()=>loadViewSettings(useCameraLink));
  // The photograph contains just the scene. Restore line and instrument
  // preferences when leaving the shutter, including on resume or a camera change.
  const clean=photoOpen&&cameraMode==='orbit'&&!playing;
  const settings=useMemo(()=>clean?{...preferences,guides:false,instruments:false}:preferences,[preferences,clean]);
  const [retry,setRetry]=useState(0);
  const skipCanvas=useRef(false);
  // A local pacing decision never overwrites the user's saved graphics mode.
  const preferWorker=useRef(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  useLayoutEffect(()=>{
    if(status!=='ready')return;
    onReadyChange?.(true);
    return ()=>onReadyChange?.(false);
  },[onReadyChange,status]);
  const [rendererKind, setRendererKind] = useState<DriveRenderer['kind'] | null>(null);
  const applyPreferences=useCallback((value:ViewSettings)=>{
    if(value.graphics!==preferences.graphics){
      // Pinning the renderer already chosen by Auto should not reload the
      // car and circuit. Re-probe on a return to Auto or after a failure.
      const requested=value.graphics==='cpu'?'canvas':value.graphics;
      skipCanvas.current=false;
      preferWorker.current=false;
      if(status!=='ready'||requested!==rendererKind)setRetry(v=>v+1);
    }
    changeSettings(value);
  },[preferences.graphics,rendererKind,status]);
  const wing=hasDeployment(lap,vehicle)?wingStatus(lap,vehicle,frame.trackSM,track.lengthM):undefined;
  const latest = useRef({ lap, frame, cameraMode, playing,baseline,baselineFrame,showBaseline,settings,trackLengthM:track.lengthM,transportHeight,wing });
  latest.current = { lap, frame, cameraMode, playing,baseline,baselineFrame,showBaseline,settings,trackLengthM:track.lengthM,transportHeight,wing };

  useLayoutEffect(()=>{
    if(cameraMode!=='orbit'||playing||status!=='ready')setPhotoOpen(false);
  },[cameraMode,playing,status]);
  // Keep the WebGL canvas alive across seeks, camera switches and setup edits.
  useLayoutEffect(() => {
    const host = canvasHost.current;
    if (!host) return;
    let renderer: DriveRenderer;
    try {
      const graphics=preferWorker.current?'cpu':preferences.graphics;
      renderer = createDriveRenderer(graphics,()=>refresh(),skipCanvas.current);
    } catch (error) {
      console.error('SmartRace could not initialize the 3D renderer.', error);
      setStatus('unavailable');
      return;
    }
    setRendererKind(renderer.kind);
    renderer.domElement.setAttribute('aria-label', t('{track}: three-dimensional driving view',{track:t(track.shortName)}));
    renderer.domElement.setAttribute('role', 'img');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#151f25');
    scene.fog = new THREE.Fog('#151f25', 150, 750);
    const ambient = renderer.kind === 'svg' ? new THREE.AmbientLight('#87969c') : new THREE.HemisphereLight('#d6e8ff', '#b8aba3', 1.5);
    const sun = new THREE.DirectionalLight('#fff0d7', renderer.kind === 'svg' ? .95 : 2.65);
    sun.position.set(-150, 260, -100);
    scene.add(ambient, sun);
    const camera = new THREE.PerspectiveCamera(68, 1, .084, renderer.kind === 'svg' ? 500 : 1200);
    const updateCamera = driveCamera(camera);
    let width=1,height=1,lastInset=-1,lastOnboard=false;
    let queued=0,average=0,reported=-Infinity;
    const refresh=()=>{
      if(!queued&&runtime.current===current)queued=requestAnimationFrame(()=>{queued=0;if(runtime.current===current)current.draw()});
    };
    const slow=renderer.kind==='webgl'&&!preferWorker.current&&!skipCanvas.current
      &&typeof Worker==='function'&&typeof WebAssembly!=='undefined'&&typeof WebAssembly.instantiate==='function'
      ?slowWebGLPlayback():undefined;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const current: SceneRuntime = {
      refresh,lighting:renderer.kind==='svg'?undefined:daylight(scene,sun,refresh),
      renderer, scene, camera, road: null, car: null, contextLost: false,
      lap: null, previousProgress: 0, previousPlaying: false, completedLaps: 0,
      waiting:true,
      applySettings(){
        const opts=latest.current.settings;
        if(this.vehicle)this.car?.setPaint?.(opts.paint[this.vehicle.id]??stockPaint[this.vehicle.id],opts.patterns[this.vehicle.id],opts.finishes[this.vehicle.id]);
        this.car?.setHalo?.(opts.halo);
        this.road?.setGuides(opts.guides);
      },
      draw: () => {},
    };
    current.draw = () => {
      if (current.waiting || current.contextLost || !current.car || !current.road) return;
      // Coalesce software frames before repeating the four wheel probes,
      // camera and driver pose. The worker wakes the latest request.
      if(renderer.pending?.())return;
      // A texture callback and a new replay frame can request the very
      // same draw. This draw includes all textures that have arrived.
      if(queued){cancelAnimationFrame(queued);queued=0}
      const input = latest.current;
      // Check the interval before submitting another expensive WebGL frame.
      // Some software drivers hide their names. Try the worker once and let
      // the normal recovery path handle a failure without a remount loop.
      if(slow?.(performance.now(),input.frame.progress,input.playing&&input.settings.graphics==='auto'&&!document.hidden)){
        current.waiting=true;
        preferWorker.current=true;
        setRetry(v=>v+1);
        return;
      }
      const onboard=input.cameraMode==='onboard';
      const isDriver=input.cameraMode==='driver'||onboard;
      const inset=isDriver?input.transportHeight:0;
      if(lastInset!==inset||lastOnboard!==onboard){
        frameViewport(camera,width,height,inset,onboard);
        lastInset=inset;lastOnboard=onboard;
      }
      const pose = poseAtFrame(input.lap, input.frame);
      const car = current.car;
      current.lighting?.follow(pose.position,pose.forward,input.cameraMode);
      car.setReflections?.(current.lighting?.band,input.frame.canonicalSM/input.trackLengthM,current.lighting?.reflection);
      car.group.position.copy(pose.position);
      car.group.quaternion.copy(pose.quaternion);
      // Keep tire phase continuous over a playing lap seam. Explicit seeks use
      // the same deterministic distance-based wheel pose at any playback rate.
      if (current.lap !== input.lap) {
        current.lap = input.lap;
        current.completedLaps = 0;
        current.previousProgress = input.frame.progress;
      } else if (input.playing && current.previousPlaying && current.previousProgress > .9 && input.frame.progress < .1) {
        current.completedLaps += 1;
      } else if (!input.playing && Math.abs(input.frame.progress - current.previousProgress) > 1e-6) {
        current.completedLaps = 0;
      }
      current.previousProgress = input.frame.progress;
      current.previousPlaying = input.playing;
      const wheelDistance = input.frame.sM + current.completedLaps * input.lap.pathLengthM;
      car.setPose(input.frame.roadWheelDeg * degreesToRadians, input.frame.steeringWheelDeg * degreesToRadians,
        wheelDistance / car.wheelRadiusM, isDriver, isDriver && regripFor(input.lap,input.frame),onboard);
      if (renderer.kind === 'svg' && car.group.userData.softwareDriverView !== isDriver) prepareSoftwareCar(car.group, isDriver);
      const motion=input.settings.motion&&!reduced.matches;
      current.road.expose?.(pose,input.frame,input.playing&&motion);
      current.road.ground?.(pose,isDriver?undefined:car.underside,input.frame.roadWheelDeg*degreesToRadians);
      if(current.surface&&current.vehicle)car.suspension?.update(pose,input.lap,input.frame,current.surface,current.vehicle,motion);
      car.updateInstruments?.(input.frame,input.playing && motion,motion,input.wing);
      updateCamera(pose, car, input.frame, isDriver, input.settings.fov, input.settings.motion && !reduced.matches,
        renderer.kind === 'svg', input.cameraMode==='orbit'?orbit.current:undefined,input.lap,onboard,
        current.vehicle&&input.settings.framing[current.vehicle.id]==='track',
        input.cameraMode==='orbit'?0:input.settings.pitch[input.cameraMode]);
      current.ghost?.update(input.baseline,input.baselineFrame,input.showBaseline,camera,current.surface,current.vehicle,motion,
        input.showBaseline&&current.vehicle
          ?wingStatus(input.baseline,current.vehicle,input.baselineFrame.trackSM,input.trackLengthM):0);
      if (renderer.kind === 'svg') updateSoftwareBoardOrder(current.road.group, camera);
      if(renderer.onNextFrame){
        // Stamp the submitted pose when its pixels arrive, even if another
        // camera or seek has already been requested on the main thread.
        const ready=current.frameReady,mode=input.cameraMode,progress=input.frame.progress.toFixed(6);
        current.frameReady=undefined;
        renderer.onNextFrame(()=>{
          renderer.domElement.setAttribute('data-frame-camera',mode);
          renderer.domElement.setAttribute('data-frame-progress',progress);
          ready?.();
        });
      }
      const renderStarted = performance.now();
      try{
        renderer.render(scene, camera,input.playing,isDriver?car.mirrors:undefined);
      }catch(error){
        if(renderer.kind!=='canvas')throw error;
        current.waiting=true;
        skipCanvas.current=true;
        console.warn('SmartRace is retrying without the CPU renderer.',error);
        setRetry(v=>v+1);
        return;
      }
      invalidate.current?.();
      const finished=performance.now(),cost=finished-renderStarted;
      average=average?average*.85+cost*.15:cost;
      if(!input.playing||finished-reported>=250){
        renderer.domElement.setAttribute('data-render-ms',average.toFixed(1));
        reported=finished;
      }
    };
    runtime.current = current;
    const resize = () => {
      const rect = host.getBoundingClientRect();
      const w=Math.max(1,rect.width),h=Math.max(1,rect.height);
      if(width===w&&height===h&&lastInset!==-1)return;
      width=w;height=h;
      renderer.setSize(width, height);
      lastInset=-1;
      current.draw();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    const onLost = (event: Event) => {
      event.preventDefault();
      current.contextLost = true;
      setStatus('unavailable');
    };
    const onRestored = () => {
      current.contextLost = false;
      current.draw();
      setStatus(current.road && current.car ? 'ready' : 'unavailable');
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(queued);current.lighting?.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      current.road?.dispose();
      current.ghost?.dispose();
      current.car?.dispose();
      scene.clear();
      renderer.dispose();
      renderer.domElement.remove();
      runtime.current = null;
    };
    // Scene assets are rebuilt independently below. The renderer belongs only
    // to this mounted 3D viewport, not to one track or one parameter selection.
  }, [retry]);

  useLayoutEffect(() => {
    const current=runtime.current;
    if(!current)return;
    const detailed=current.renderer.kind!=='svg';
    const sameRoad=detailed&&current.track===track&&current.road?.group.userData.direction===lap.direction;
    const sameVehicle=current.vehicle===vehicle&&!!current.car;
    let cancelled=false;
    const update=async()=>{
      current.lighting?.setTrack(track.id);
      if(!sameRoad||!sameVehicle){
        current.waiting=true;
        setStatus('loading');
      }
      const makeRoad=async()=>sameRoad?current.road!:detailed?loadTrackScene(track,lap,current.refresh):createTrackScene(track,lap);
      const makeCar=async()=>sameVehicle?current.car!:detailed?loadVehicle(vehicle,undefined,current.refresh):createCarModel(vehicle);
      // Settle both requests, even if one fails. A cancelled setup change must
      // dispose the successful half without touching a retained scene.
      const [r,c,engine]=await Promise.allSettled([makeRoad(),makeCar(),current.renderer.ready??true]);
      if(cancelled||r.status==='rejected'||c.status==='rejected'||engine.status==='rejected'||!engine.value){
        if(!sameRoad&&r.status==='fulfilled')r.value.dispose();
        if(!sameVehicle&&c.status==='fulfilled')c.value.dispose();
        if(cancelled)return;
        if(engine.status==='rejected'||!engine.value){
          skipCanvas.current=true;
          setRetry(v=>v+1);
          return;
        }
        throw r.status==='rejected'?r.reason:c.status==='rejected'?c.reason:new Error('Could not load 3D view');
      }
      const road=r.value,car=c.value;
      if(sameRoad)road.updateLap(lap);
      if(!detailed){prepareSoftwareTrack(road.group);prepareSoftwareCar(car.group)}
      if(current.road!==road){
        current.road?.group.removeFromParent();current.road?.dispose();
        current.surface=detailed?roadHeight(road.group):undefined;
        if(detailed)circuitVisibility(road.group);
      }
      if(current.car!==car){
        current.ghost?.dispose();current.car?.group.removeFromParent();current.car?.dispose();
        if(detailed){
          current.ghost=createGhost(car);
          current.scene.add(current.ghost.group);
        }
      }
      current.track=track;current.vehicle=vehicle;
      current.road=road;current.car=car;
      if(!road.group.parent)current.scene.add(road.group);
      if(!car.group.parent)current.scene.add(car.group);
      current.renderer.domElement.setAttribute('data-apex-count',String(road.group.userData.apexCount??0));
      current.applySettings();
      current.waiting=false;
      // The raster worker presents asynchronously. Keep the loading overlay
      // until it has actually painted this scene, including after a switch.
      const displayed=()=>{if(!cancelled)setStatus(current.contextLost?'unavailable':'ready')};
      if(current.renderer.onNextFrame)current.frameReady=displayed;
      current.draw();
      if(!current.renderer.onNextFrame)displayed();
    };
    update().catch(error=>{
      if(cancelled)return;
      current.waiting=true;
      console.error('SmartRace could not load the driving scene.',error);
      setStatus('unavailable');
    });
    return ()=>{cancelled=true};
  },[track,lap,vehicle,retry]);

  // A camera drag should never rebind paint or touch any circuit geometry.
  useLayoutEffect(()=>{runtime.current?.applySettings()},[settings.paint,settings.patterns,settings.finishes,settings.halo,settings.guides]);
  useLayoutEffect(()=>{runtime.current?.draw()},[frame,cameraMode,playing,baseline,baselineFrame,showBaseline,settings,transportHeight]);
  // Translate the canvas label without rebuilding the scene or moving its camera.
  useLayoutEffect(() => {
    runtime.current?.renderer.domElement.setAttribute('aria-label',t('{track}: three-dimensional driving view',{track:t(track.shortName)}));
  },[t,track.shortName]);

  useLayoutEffect(()=>{
    if(cameraMode!=='orbit'||!canvasHost.current||!runtime.current)return;
    const repaint=runtime.current.refresh;
    const view=orbit.current;
    return attachInspection(canvasHost.current,view,()=>{
      setAngle(inspectionAngle(view));
      setOrbitPitch(Math.round(-view.elevation/degreesToRadians));
      repaint();
    },()=>rememberInspection(view));
  },[cameraMode,retry]);
  const commitInspection=useCallback(()=>{
    const view=orbit.current;
    setAngle(inspectionAngle(view));
    setOrbitPitch(Math.round(-view.elevation/degreesToRadians));
    rememberInspection(view);
    runtime.current?.refresh();
  },[]);
  const changeOrbitPitch=useCallback((pitch?:number)=>{
    if(pitch==null)Object.assign(orbit.current,inspectionView());
    else setInspectionPitch(orbit.current,pitch);
    commitInspection();
  },[commitInspection]);
  function inspect(factor:number,name?:string) {
    if (factor) zoomView(orbit.current,factor);
    else Object.assign(orbit.current,inspectionView(name));
    commitInspection();
  }

  const active=runtime.current;
  const photo=photoOpen&&cameraMode==='orbit'&&!playing&&status==='ready'&&active?.car&&active.renderer.photo;
  const wheel = frame.steeringWheelDeg;
  const counter=useMemo(()=>new RevCounter(vehicle),[vehicle]);
  const {gear,rpm,box}=counter.sample(frame);
  const estimated=t('Estimated gear {gear}, {rpm} RPM',{gear,rpm:Math.round(rpm)});
  const steeringDirection = Math.abs(wheel) < .5 ? '·' : t(wheel > 0 ? 'L' : 'R');
  return <div className="drive-viewport" data-camera={cameraMode} data-render-status={status} data-instruments={settings.instruments} data-renderer={rendererKind ?? 'initializing'} data-progress={frame.progress.toFixed(6)}
    aria-label={t(cameraMode==='onboard'?'Onboard perspective':cameraMode === 'orbit'?'Orbit camera':cameraMode === 'driver' ? driverViewName : chaseViewName)}>
    <div className="drive-canvas-host" ref={canvasHost} tabIndex={0} aria-keyshortcuts="F Space"
      aria-label={cameraMode==='orbit'?t("Drag or use the arrow keys to rotate the camera"):undefined}/>
    {photo&&active?.car&&<PhotoPanel camera={active.camera} renderer={photo} car={active.car}
      scene={active.scene} close={closePhoto} invalidate={invalidate}
      filename={['smartrace',track.id,vehicle.id,lap.direction,Math.round(frame.trackSM)+'m'].join('-')}/>}
    {status==='ready'&&cameraMode==='orbit'&&!photo&&<div className="orbit-lens">
      <select aria-label={t("Inspection angle")} title={t("Inspection angle")} value={angle}
        onChange={e=>inspect(0,e.currentTarget.value)}>
        {angle==='custom'&&<option value="custom" disabled>{t('Free orbit')}</option>}
        <option value="quarter">{t('Front ¾')}</option>
        <option value="front">{t('Front view')}</option>
        <option value="side">{t('Side view')}</option>
        <option value="rear">{t('Rear view')}</option>
        <option value="top">{t('Top view')}</option>
      </select>
      <button type="button" aria-label={t("Zoom out")} onClick={()=>inspect(1/1.15)}>−</button>
      <button type="button" aria-label={t("Reset orbit camera")} title={t("Reset orbit camera")} onClick={()=>inspect(0)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/><circle cx="12" cy="12" r="2"/>
        </svg>
      </button>
      <button type="button" aria-label={t("Zoom in")} onClick={()=>inspect(1.15)}>+</button>
      {active?.renderer.photo&&<button className="photo-toggle" ref={photoToggle} type="button" aria-label={t('Photo mode')}
        title={t('Photo mode')} onClick={()=>{if(playing)onPause?.();setPhotoOpen(true)}}>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 7h4l2-3h6l2 3h4q1 0 1 1v11q0 1-1 1H3q-1 0-1-1V8q0-1 1-1Z"/><circle cx="12" cy="13" r="4"/>
        </svg>
      </button>}
    </div>}
    {!photo&&rendererKind&&status==='ready'&&<DriveOptions settings={settings} model={vehicle.id} change={applyPreferences}
      mode={cameraMode} renderer={rendererKind} orbitPitch={orbitPitch} onOrbitPitch={changeOrbitPitch}/>}
    {!photo && status === 'ready' && settings.instruments && <DriveMinimap track={track} lap={lap} frame={frame} />}
    {status !== 'ready' && <div className="drive-status" role="status">
      <span>{t(status === 'loading' ? 'Building 3D view' : '3D view unavailable. Retry or change the graphics mode.')}</span>
      {status==='unavailable'&&<>
        <GraphicsChoice settings={preferences} change={applyPreferences}/>
        <button type="button" onClick={()=>{skipCanvas.current=false;preferWorker.current=false;setRetry(v=>v+1)}}>{t('Retry 3D view')}</button>
      </>}
      {status === 'unavailable' && onMapView && <button type="button" onClick={onMapView}>{t("Return to map")}</button>}
    </div>}
    {rendererKind&&rendererKind!=='svg'&&status==='ready'&&<button className="ghost-toggle" type="button" title={t('Show baseline ghost when separated')} aria-pressed={showBaseline} onClick={onBaselineVisibility}>
      <svg width="19" height="15" viewBox="0 0 24 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 14V9L5 7 7 3H17L19 7 22 9V14H2ZM5 7H19M4 11H8M16 11H20M5 14V17M19 14V17"/></svg>
      {t('Baseline')}
    </button>}
    {!photo&&status==='ready'&&settings.instruments&&<>
    <Pedals brake={frame.brakePct} throttle={frame.throttlePct}/>
    {settings.guides&&<div className="map-footer drive-legend" aria-label={t("Racing line pedal colors")}>
      <span className="line-key brake-key">{t("Brake")}</span><span className="line-key throttle-key">{t("Throttle")}</span><span className="line-key candidate-key">{t("Coast")}</span>
    </div>}
    <div className="map-live-hud">
      {wing!==undefined&&<div className="drive-wing" data-open={wing>.5} role="meter"
        aria-label={t('Rear wing deployment')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(wing*100)}>
        <span>DRS</span><i><b style={{transform:'scaleX('+wing+')'}}/></i>
      </div>}
      <div className="drive-speedline">
        <span className="drive-gear" data-shift={rpm/box.redline>.975} role="img" title={estimated} aria-label={estimated}>{gear}</span>
        <div>
          <output className="map-speed" aria-live="off" aria-label={t('Candidate speed {speed} kilometers per hour',{speed:frame.speedKph.toFixed(0)})}>{frame.speedKph.toFixed(0)}<span className="map-speed-unit">km/h</span></output>
          <span className="drive-rpm" aria-hidden="true">{Math.round(rpm)} RPM</span>
        </div>
      </div>
      <div className="map-steering" title={t("Modeled steering-wheel angle; positive is left")}>
        <svg viewBox="0 0 36 36" role="img" aria-label={Math.abs(wheel) < .5 ? t('Steering centered') : t('Steering {degrees} degrees {direction}',{degrees:Math.abs(wheel).toFixed(0),direction:t(wheel > 0 ? 'left' : 'right')})}>
          <g className="steering-wheel" transform={`rotate(${-wheel} 18 18)`} fill="none" stroke="currentColor" strokeWidth={1.8}>
            <circle cx={18} cy={18} r={13} /><circle cx={18} cy={18} r={3} /><path d="M5 18H15M21 18H31M18 21V31" /><path d="M18 5V9" strokeWidth={3} />
          </g>
        </svg>
        <span className="steering-reading">{steeringDirection} {Math.abs(wheel).toFixed(0)}°</span>
      </div>
    </div></>}
  </div>;
}
