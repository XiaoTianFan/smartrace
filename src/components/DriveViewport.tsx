import {createGhost} from '../three/ghost';
import {daylight} from '../three/daylight';
import {Pedals} from './ReplayControls';
import { useI18n } from '../i18n';
import { useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { LapFrame, LapResult, TrackDefinition, VehicleProfile } from '../model';
import { createCarModel } from '../three/carModel';
import { createTrackScene } from '../three/trackScene';
import { poseAtFrame } from '../three/driveMath';
import { createDriveRenderer, prepareSoftwareCar, prepareSoftwareTrack, updateSoftwareBoardOrder, type DriveRenderer } from '../three/softwareRenderer';
import { DriveMinimap } from './DriveMinimap';

export type DriveCameraMode = 'driver' | 'chase';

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
  playing: boolean;
  onMapView?: () => void;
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
  vehicle?:VehicleProfile;
  track?:TrackDefinition;
  refresh:()=>void;
  contextLost: boolean;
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
export function DriveViewport({ baseline,baselineFrame,showBaseline,onBaselineVisibility,track, lap, frame, vehicle, cameraMode, playing, onMapView }: Props) {
  const {t} = useI18n();
  const canvasHost = useRef<HTMLDivElement>(null);
  const runtime = useRef<SceneRuntime | null>(null);
  const latest = useRef({ lap, frame, cameraMode, playing,baseline,baselineFrame,showBaseline });
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [rendererKind, setRendererKind] = useState<DriveRenderer['kind'] | null>(null);
  latest.current = { lap, frame, cameraMode, playing,baseline,baselineFrame,showBaseline };

  // Keep the WebGL canvas alive across seeks, camera switches and setup edits.
  useLayoutEffect(() => {
    const host = canvasHost.current;
    if (!host) return;
    let renderer: DriveRenderer;
    try {
      renderer = createDriveRenderer();
    } catch (error) {
      console.error('Smartplay could not initialize the 3D renderer.', error);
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
    const ambient = renderer.kind === 'svg' ? new THREE.AmbientLight('#87969c') : new THREE.HemisphereLight('#d6e8ff', '#77695b', .92);
    const sun = new THREE.DirectionalLight('#fff0d7', renderer.kind === 'svg' ? .95 : 2.65);
    sun.position.set(-150, 260, -100);
    scene.add(ambient, sun);
    const camera = new THREE.PerspectiveCamera(68, 1, .045, renderer.kind === 'svg' ? 500 : 1000);
    const cameraPosition = new THREE.Vector3(), target = new THREE.Vector3();
    const chaseEye = new THREE.Vector3(0, 3.25, 7.8);
    const chaseLook = new THREE.Vector3(0, .75, -10);
    let queued=0;
    const refresh=()=>{
      if(!queued&&runtime.current===current)queued=requestAnimationFrame(()=>{queued=0;if(runtime.current===current)current.draw()});
    };
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const current: SceneRuntime = {
      refresh,lighting:renderer.kind==='webgl'?daylight(scene,sun,refresh):undefined,
      renderer, scene, camera, road: null, car: null, contextLost: false,
      lap: null, previousProgress: 0, previousPlaying: false, completedLaps: 0,
      draw: () => {},
    };
    current.draw = () => {
      if (current.contextLost || !current.car || !current.road) return;
      const input = latest.current;
      const pose = poseAtFrame(input.lap, input.frame);
      const car = current.car;
      current.lighting?.follow(pose.position,pose.forward);
      car.group.position.copy(pose.position);
      car.group.quaternion.copy(pose.quaternion);
      current.ghost?.update(input.baseline,input.baselineFrame,input.showBaseline);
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
      const isDriver = input.cameraMode === 'driver';
      car.setPose(input.frame.roadWheelDeg * degreesToRadians, input.frame.steeringWheelDeg * degreesToRadians,
        wheelDistance / car.wheelRadiusM, isDriver);
      if (renderer.kind === 'svg' && car.group.userData.softwareDriverView !== isDriver) prepareSoftwareCar(car.group, isDriver);
      cameraPosition.copy(isDriver ? car.driverEye : chaseEye).applyQuaternion(pose.quaternion).add(pose.position);
      target.copy(isDriver ? car.driverLook : chaseLook).applyQuaternion(pose.quaternion).add(pose.position);
      car.updateInstruments?.(input.frame);
      if(isDriver){
        // Acceleration response is a pure function of the sampled pose, including seeks.
        const lateral=THREE.MathUtils.clamp(input.frame.lateralAccelMps2/9.81,-2,2);
        const longitudinal=THREE.MathUtils.clamp(input.frame.longitudinalAccelMps2/9.81,-2,2);
        const motion=reduced.matches?0:1;
        cameraPosition.addScaledVector(pose.right,lateral*.011*motion).addScaledVector(pose.forward,-longitudinal*.009*motion);
        target.addScaledVector(pose.up,-2.25+longitudinal*.15*motion)
          .addScaledVector(pose.right,-THREE.MathUtils.clamp(input.frame.steeringWheelDeg*.013,-1.22,1.22)*motion);
      }
      camera.position.copy(cameraPosition);
      camera.up.copy(pose.up);
      camera.lookAt(target);
      const desiredFov = isDriver ? 58 + (reduced.matches?2:Math.min(5,input.frame.speedKph*.017)) : 58;
      // Preserve useful lateral context on a narrow phone without exaggerating
      // the desktop view. Both are still fixed cameras in the car's frame.
      const portraitFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(66 / 2)) / camera.aspect));
      const fov = Math.min(98, Math.max(desiredFov, portraitFov));
      if (Math.abs(camera.fov - fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      if (renderer.kind === 'svg') updateSoftwareBoardOrder(current.road.group, camera);
      const renderStarted = performance.now();
      renderer.render(scene, camera,input.playing);
      const renderMs = performance.now() - renderStarted;
      const previousMs = Number(renderer.domElement.getAttribute('data-render-ms')) || renderMs;
      renderer.domElement.setAttribute('data-render-ms', (previousMs * .85 + renderMs * .15).toFixed(1));
    };
    runtime.current = current;
    const resize = () => {
      const rect = host.getBoundingClientRect();
      const width = Math.max(1, rect.width), height = Math.max(1, rect.height);
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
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
  }, []);

  useLayoutEffect(() => {
    const current = runtime.current;
    if (!current) return;
    let road: ReturnType<typeof createTrackScene> | null = null;
    let car: ReturnType<typeof createCarModel> | null = null;
    try {
      const detailed=current.renderer.kind==='webgl';
      current.lighting?.setTrack(track.id);
      if(detailed&&current.track===track&&current.road?.group.userData.direction===lap.direction){
        road=current.road;road.updateLap(lap);
      }else road = createTrackScene(track, lap,detailed?current.refresh:undefined);
      car = current.car&&current.vehicle===vehicle ? current.car : createCarModel(vehicle,detailed);
      if (current.renderer.kind === 'svg') {
        prepareSoftwareTrack(road.group);
        prepareSoftwareCar(car.group);
      }
      if (current.road&&current.road!==road) { current.scene.remove(current.road.group); current.road.dispose(); }
      if (current.car&&current.car!==car) { current.scene.remove(current.car.group); current.car.dispose(); }
      if(detailed&&car!==current.car){
        current.ghost?.dispose();
        current.ghost=createGhost(car);current.scene.add(current.ghost.group);
      }
      current.track=track;current.vehicle=vehicle;
      current.road = road;
      current.car = car;
      if(!road.group.parent)current.scene.add(road.group);
      if(!car.group.parent)current.scene.add(car.group);
      current.renderer.domElement.setAttribute('aria-label', t('{track}: three-dimensional driving view',{track:t(track.shortName)}));
      current.renderer.domElement.setAttribute('data-apex-count', String(road.group.userData.apexCount ?? 0));
      setStatus(current.contextLost ? 'unavailable' : 'ready');
    } catch (error) {
      if (road && road !== current.road) road.dispose();
      if (car && car !== current.car) car.dispose();
      console.error('Smartplay could not construct the 3D driving scene.', error);
      setStatus('unavailable');
    }
  }, [track, lap, vehicle]);

  useLayoutEffect(() => { runtime.current?.draw(); }, [frame, cameraMode, playing,track,lap,vehicle,baseline,baselineFrame,showBaseline]);
  // Translate the canvas label without rebuilding the scene or moving its camera.
  useLayoutEffect(() => {
    runtime.current?.renderer.domElement.setAttribute('aria-label',t('{track}: three-dimensional driving view',{track:t(track.shortName)}));
  },[t,track.shortName]);

  const wheel = frame.steeringWheelDeg;
  const steeringDirection = Math.abs(wheel) < .5 ? '·' : t(wheel > 0 ? 'L' : 'R');
  return <div className="drive-viewport" data-camera={cameraMode} data-render-status={status} data-renderer={rendererKind ?? 'initializing'} data-progress={frame.progress.toFixed(6)}
    aria-label={t(cameraMode === 'driver' ? driverViewName : chaseViewName)}>
    <div className="drive-canvas-host" ref={canvasHost} />
    {status === 'ready' && <DriveMinimap track={track} lap={lap} frame={frame} />}
    {status !== 'ready' && <div className="drive-status" role="status">
      <span>{t(status === 'loading' ? 'Building 3D view' : '3D rendering is unavailable in this browser.')}</span>
      {status === 'unavailable' && onMapView && <button type="button" onClick={onMapView}>{t("Return to map")}</button>}
    </div>}
    {rendererKind==='webgl'&&status==='ready'&&<button className="ghost-toggle" type="button" title={t('Show baseline ghost when separated')} aria-pressed={showBaseline} onClick={onBaselineVisibility}>
      <svg width="19" height="15" viewBox="0 0 24 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 14V9L5 7 7 3H17L19 7 22 9V14H2ZM5 7H19M4 11H8M16 11H20M5 14V17M19 14V17"/></svg>
      {t('Baseline')}
    </button>}
    <Pedals brake={frame.brakePct} throttle={frame.throttlePct}/>
    <div className="map-footer drive-legend" aria-label={t("Racing line pedal colors")}>
      <span className="line-key brake-key">{t("Brake")}</span><span className="line-key throttle-key">{t("Throttle")}</span><span className="line-key candidate-key">{t("Coast")}</span>
    </div>
    <div className="map-live-hud">
      <output className="map-speed" aria-label={t('Candidate speed {speed} kilometers per hour',{speed:frame.speedKph.toFixed(0)})}>{frame.speedKph.toFixed(0)}<span className="map-speed-unit">km/h</span></output>
      <div className="map-steering" title={t("Modeled steering-wheel angle; positive is left")}>
        <svg viewBox="0 0 36 36" role="img" aria-label={Math.abs(wheel) < .5 ? t('Steering centered') : t('Steering {degrees} degrees {direction}',{degrees:Math.abs(wheel).toFixed(0),direction:t(wheel > 0 ? 'left' : 'right')})}>
          <g className="steering-wheel" transform={`rotate(${-wheel} 18 18)`} fill="none" stroke="currentColor" strokeWidth={1.8}>
            <circle cx={18} cy={18} r={13} /><circle cx={18} cy={18} r={3} /><path d="M5 18H15M21 18H31M18 21V31" /><path d="M18 5V9" strokeWidth={3} />
          </g>
        </svg>
        <span className="steering-reading">{steeringDirection} {Math.abs(wheel).toFixed(0)}°</span>
      </div>
    </div>
  </div>;
}
