/** Fixed photographic viewpoints for the reconstructed cars. All lengths in
 * metres. The principal point is expressed in the cropped reference frame,
 * whose origin is the top left. See docs/reference/registration.md. */
import {Matrix3,Matrix4,PerspectiveCamera,Vector3} from 'three';
import poses from './poses.json';

export type PoseName=keyof typeof poses;
export function register(name:PoseName) {
  const {width,height,center,basis,principal:[x,y],focal,car}=poses[name];
  const camera=new PerspectiveCamera(Math.atan(height/(2*focal))*360/Math.PI,width/height,.8,100);
  const rotation=new Matrix4().setFromMatrix3(new Matrix3().fromArray(basis).transpose());
  camera.position.fromArray(center);
  camera.quaternion.setFromRotationMatrix(rotation).normalize();
  camera.setViewOffset(width,height,width/2-x,height/2-y,width,height);
  camera.updateMatrixWorld();
  function pixel(point:Vector3){
    const p=point.clone().project(camera);
    return [(1+p.x)*width/2,(1-p.y)*height/2] as const;
  }
  return {width,height,car,camera,pixel};
}
export const poseNames=Object.keys(poses) as PoseName[];
