import {MathUtils, type Object3D, Vector3} from 'three';

/** Both models put the hinge at the trailing edge in the closed bind pose.
 * Assign an absolute angle even on the first call. A ghost can be cloned
 * while the other car is already on a completely different part of a lap. */
export function bindRearFlap(group:Object3D) {
  const pivot=group.getObjectByName('RearFlap');
  if(!pivot)return;
  const {axis,travelRad}=pivot.userData;
  if(!Array.isArray(axis)||axis.length!==3||!axis.every(Number.isFinite)||
     Math.abs(Math.hypot(...axis)-1)>1e-5||!Number.isFinite(travelRad)||travelRad<=0||travelRad>Math.PI/2)
    throw new Error('Invalid rear flap hinge');
  const direction=new Vector3().fromArray(axis);
  let last=-1;
  return (opening:number)=>{
    const value=Number.isFinite(opening)?MathUtils.clamp(opening,0,1):0;
    if(last===value)return;
    pivot.quaternion.setFromAxisAngle(direction,value*travelRad);
    last=value;
  };
}
