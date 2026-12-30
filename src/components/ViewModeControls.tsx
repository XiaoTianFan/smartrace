import { readPreference } from '../lib/interchange';
import { useI18n } from '../i18n';
import { Component, type ReactNode } from 'react';

export type MainView='map'|'drive';
export type DrivingCamera='driver'|'onboard'|'chase'|'orbit';

function isCamera(value:unknown):value is DrivingCamera {
  return value==='driver'||value==='onboard'||value==='chase'||value==='orbit';
}

const glyphs={
  driver:<><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.25"/><path d="m4 9 6 2m4 0 6-2m-8 5v7"/></>,
  onboard:<><rect x="2.5" y="6" width="13.5" height="12" rx="2"/><path d="m16 10 5.5-3v10L16 14"/><circle cx="6.5" cy="10" r=".75"/></>,
  chase:<><path d="M3 18v-5l2-2 2-5h10l2 5 2 2v5zM5 11h14M6 14h2m8 0h2M5 18v2m14-2v2"/></>,
  orbit:<><circle cx="12" cy="12" r="3.25"/><ellipse cx="12" cy="12" rx="11" ry="6.2" transform="rotate(-35 12 12)"/><path d="m14 3 3 .1-1.2 3"/></>
};

function CameraLabel({mode,label}:{mode:DrivingCamera;label:string}){
  return <><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{glyphs[mode]}</svg><span>{label}</span></>;
}

export function readViewPreference():{view:MainView;camera:DrivingCamera} {
  try {
    const requested=typeof window!=='undefined' ? new URLSearchParams(window.location?.search).get('view'):null;
    if(isCamera(requested))return {view:'drive',camera:requested};
    const saved=JSON.parse(readPreference('smartrace.view.v1')||'null');
    // A map link selects a view without replacing the user's last 3D camera.
    return {
      view:requested!=='map'&&saved?.view==='drive'?'drive':'map',
      camera:isCamera(saved?.camera)?saved.camera:'driver'
    };
  } catch {return {view:'map',camera:'driver'};}
}

export function ViewModeControls({view,camera,onView,onCamera}:{view:MainView;camera:DrivingCamera;onView:(view:MainView)=>void;onCamera:(camera:DrivingCamera)=>void}) {
  const {t} = useI18n();
  return <nav className="view-mode-bar" aria-label={t("Viewing mode")}>
    <div className="scene-mode-switch" role="group" aria-label={t("Main view")}>
      <button type="button" aria-label={t("Track map")} aria-pressed={view==='map'} onClick={()=>onView('map')}>{t("Map")}</button>
      <button type="button" aria-label={t("3D driving view")} aria-pressed={view==='drive'} onClick={()=>onView('drive')}>3D</button>
    </div>
    {view==='drive'&&<div className="scene-mode-switch camera-mode-switch" role="group" aria-label={t("Driving camera")}>
      <button type="button" aria-label={t("Driver camera, first person")} aria-pressed={camera==='driver'} title={t("First-person driver camera")} onClick={()=>onCamera('driver')}><CameraLabel mode="driver" label={t("Driver")}/></button>
      <button type="button" aria-label={t("Onboard camera")} aria-pressed={camera==='onboard'} title={t("Fixed camera behind the driver")} onClick={()=>onCamera('onboard')}><CameraLabel mode="onboard" label={t("Onboard")}/></button>
      <button type="button" aria-label={t("Chase camera, third person")} aria-pressed={camera==='chase'} title={t("Third-person chase camera")} onClick={()=>onCamera('chase')}><CameraLabel mode="chase" label={t("Chase")}/></button>
      <button type="button" aria-label={t("Orbit camera")} aria-pressed={camera==='orbit'} title={t("Inspect the car from any angle")} onClick={()=>onCamera('orbit')}><CameraLabel mode="orbit" label={t("Orbit")}/></button>
    </div>}
  </nav>;
}

export class DriveErrorBoundary extends Component<{children:ReactNode;onMapView:()=>void},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?<DriveFailure onMapView={this.props.onMapView}/>:this.props.children;}
}

function DriveFailure({onMapView}:{onMapView:()=>void}) {
  const {t}=useI18n();
  return <div className="drive-status" role="alert"><span>{t('The 3D view could not load.')}</span><button type="button" onClick={onMapView}>{t('Return to map')}</button></div>;
}
