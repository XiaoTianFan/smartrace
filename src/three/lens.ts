import {MathUtils,PerspectiveCamera,Vector3} from 'three';

export type Aperture=2.8|5.6|11;
export const apertures=[2.8,5.6,11] as const;
export const imageCount=(aperture:Aperture)=>aperture===2.8?48:aperture===5.6?24:16;

export function plateSize(aspect:number,limit=1920){
  const longest=Math.min(1920,Math.floor(limit));
  const scale=Math.min(longest,longest/aspect,Math.sqrt(1920*1080/aspect));
  return {width:Math.max(1,Math.round(scale*aspect)),height:Math.max(1,Math.round(scale))};
}

/** Equivalent focal length on a 36 mm frame cropped to the view. */
export function focalLength(base:PerspectiveCamera){
  return 18/(Math.max(1,base.aspect)*Math.tan(MathUtils.degToRad(base.getEffectiveFOV()*.5)));
}

function radicalInverse(i:number,base:number){
  let value=0,k=1/base;
  while(i){value+=k*(i%base);i=Math.floor(i/base);k/=base}
  return value;
}

/** Stratify the circular entrance pupil uniformly in area. Sample in
 * antipodal pairs so each pair has zero net offset in both lens and pixel.
 * Keep both principal axes parallel. An off-centre projection makes all
 * rays converge at the chosen focus plane, without toe-in or image warp. */
export function lensSample(base:PerspectiveCamera,camera:PerspectiveCamera,index:number,count:number,
  width:number,height:number,aperture:Aperture,distance=base.focus){
  const i=index>>1,sign=(index&1)?-1:1;
  const radius=.0005*focalLength(base)/aperture;
  const r=radius*Math.sqrt((i+.5)*2/count)*sign,phi=i*2.399963229728653;
  const u=r*Math.cos(phi),v=r*Math.sin(phi);
  const x=sign*(radicalInverse(i+1,2)-.5),y=sign*(radicalInverse(i+1,3)-.5);
  camera.position.set(u,v,0).applyQuaternion(base.quaternion).add(base.position);
  camera.quaternion.copy(base.quaternion);
  camera.projectionMatrix.copy(base.projectionMatrix);
  const p=camera.projectionMatrix.elements;
  p[8]+=2*x/width-u*p[0]/distance;
  p[9]+=2*y/height-v*p[5]/distance;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld(true);
}

/** Place the focus plane through the specified part of the car. A vertical
 * view naturally sends the front and rear wheels to similar focal depths. */
export function focusDistance(eye:PerspectiveCamera,point:Vector3){
  return Math.max(eye.near+.005,-point.clone().applyMatrix4(eye.matrixWorldInverse).z);
}
