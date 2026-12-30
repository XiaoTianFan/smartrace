import { MathUtils } from 'three';
import {cameraRecord,rememberCamera} from '../lib/cameraSettings';

/** All angles are vehicle-relative so the silhouette stays put when the
 * replay moves, turns around or seeks. Keep a small tilt at the poles. */
const viewpoints = {
  quarter: [2.25,.205],
  front: [Math.PI,.074],
  side: [-Math.PI/2,.055],
  rear: [0,.088],
  top: [-Math.PI/2,1.535],
} as const;
export type CarAngle=keyof typeof viewpoints;
export type InspectionView={azimuth:number;elevation:number;zoom:number};
export function inspectionView(name?:string|null):InspectionView{
  const key=name&&Object.hasOwn(viewpoints,name)?name as CarAngle:'quarter';
  const [azimuth,elevation]=viewpoints[key];
  return {azimuth,elevation,zoom:1};
}
const orbitKey='smartrace.orbit.v1';
export function startingInspection(useLink=true):InspectionView{
  if(useLink&&typeof window!=='undefined'&&!window.location?.hash){
    const query=new URLSearchParams(window.location?.search);
    const angle=query.get('angle');
    if(query.get('view')==='orbit'&&angle&&Object.hasOwn(viewpoints,angle))return inspectionView(angle);
  }
  const saved=cameraRecord(orbitKey);
  if(saved&&[saved.azimuth,saved.elevation,saved.zoom].every(Number.isFinite)&&
    Math.abs(saved.azimuth)<=Math.PI*2&&saved.elevation>=.055&&saved.elevation<=1.535&&
    saved.zoom>=.8&&saved.zoom<=2.28){
    return {azimuth:saved.azimuth,elevation:saved.elevation,zoom:saved.zoom};
  }
  return inspectionView();
}
export function rememberInspection(view:InspectionView){
  rememberCamera(orbitKey,view);
}
export function setInspectionPitch(view:InspectionView,pitch:number) {
  if(Number.isFinite(pitch))view.elevation=MathUtils.clamp(-MathUtils.degToRad(pitch),.055,1.535);
}
export function inspectionAngle(view:InspectionView):CarAngle|'custom'{
  for(const key of Object.keys(viewpoints) as CarAngle[]){
    const [azimuth,elevation]=viewpoints[key];
    if(view.azimuth===azimuth&&view.elevation===elevation)return key;
  }
  return 'custom';
}

export function rotateView(view: InspectionView, dx: number, dy: number) {
  view.azimuth = (view.azimuth - dx) % (2 * Math.PI);
  view.elevation = MathUtils.clamp(view.elevation + dy, .055, 1.535);
}
export function zoomView(view: InspectionView, factor: number) {
  view.zoom = MathUtils.clamp(view.zoom * factor, .8, 2.28);
}

/** Mouse drag, two-finger pinch and keyboard navigation. Only installed in
 * the inspection view. Leave page scroll available to the rest of the app. */
export function attachInspection(target: HTMLElement, view: InspectionView, repaint: () => void, save?:()=>void) {
  const pointers = new Map<number, { x:number; y:number }>();
  let dirty=false;
  function flush(){
    if(dirty){dirty=false;save?.()}
  }
  const separation = () => {
    const [a,b] = pointers.values();
    return a && b ? Math.hypot(a.x-b.x,a.y-b.y) : 0;
  };
  function down(e: PointerEvent) {
    if (e.button !== 0 || pointers.size >= 2) return;
    target.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, {x:e.clientX, y:e.clientY});
    target.focus({preventScroll:true});
  }
  function move(e: PointerEvent) {
    const point = pointers.get(e.pointerId);
    if (!point) return;
    const before = separation();
    if (pointers.size === 1) {
      rotateView(view,(e.clientX-point.x)*.009,(e.clientY-point.y)*.007);
    }
    point.x=e.clientX;point.y=e.clientY;
    if (before>4) zoomView(view,separation()/before);
    dirty=true;
    repaint();
  }
  function end(e:PointerEvent) {
    pointers.delete(e.pointerId);
    if(!pointers.size)flush();
  }
  function key(e:KeyboardEvent) {
    if(e.key==='ArrowLeft')rotateView(view,-.16,0);
    else if(e.key==='ArrowRight')rotateView(view,.16,0);
    else if(e.key==='ArrowUp')rotateView(view,0,.12);
    else if(e.key==='ArrowDown')rotateView(view,0,-.12);
    else if(e.key==='+'||e.key==='=')zoomView(view,1.12);
    else if(e.key==='-')zoomView(view,1/1.12);
    else if(e.key==='Home')Object.assign(view,inspectionView());
    else return;
    e.preventDefault();
    repaint();
    save?.();
  }
  target.addEventListener('pointerdown',down);
  target.addEventListener('pointermove',move);
  target.addEventListener('lostpointercapture',end);
  target.addEventListener('pointerup',end);
  target.addEventListener('pointercancel',end);
  if(typeof window!=='undefined')window.addEventListener?.('pagehide',flush);
  target.addEventListener('keydown',key);
  return () => {
    target.removeEventListener('pointerdown',down);
    target.removeEventListener('pointermove',move);
    target.removeEventListener('lostpointercapture',end);
    target.removeEventListener('pointerup',end);
    target.removeEventListener('pointercancel',end);
    if(typeof window!=='undefined')window.removeEventListener?.('pagehide',flush);
    target.removeEventListener('keydown',key);
    pointers.clear();flush();
  };
}
