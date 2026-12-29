import { useI18n } from '../i18n';
import { Component, type ReactNode } from 'react';

export type MainView='map'|'drive';
export type DrivingCamera='driver'|'chase'|'orbit';

export function readViewPreference():{view:MainView;camera:DrivingCamera} {
  try {
    const requested=typeof window!=='undefined' ? new URLSearchParams(window.location?.search).get('view'):null;
    if(requested==='driver'||requested==='chase'||requested==='orbit')return {view:'drive',camera:requested};
    if(requested==='map')return {view:'map',camera:'driver'};
    const saved=JSON.parse(localStorage.getItem('smartplay.view.v1')||'null');
    return {view:saved?.view==='drive'?'drive':'map',camera:saved?.camera==='orbit'?'orbit':saved?.camera==='chase'?'chase':'driver'};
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
      <button type="button" aria-label={t("Driver camera, first person")} aria-pressed={camera==='driver'} title={t("First-person driver camera")} onClick={()=>onCamera('driver')}>{t("Driver")}</button>
      <button type="button" aria-label={t("Chase camera, third person")} aria-pressed={camera==='chase'} title={t("Third-person chase camera")} onClick={()=>onCamera('chase')}>{t("Chase")}</button>
      <button type="button" aria-label={t("Orbit camera")} aria-pressed={camera==='orbit'} title={t("Inspect the car from any angle")} onClick={()=>onCamera('orbit')}>{t("Orbit")}</button>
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
