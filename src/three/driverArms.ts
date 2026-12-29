import {Matrix4,Quaternion,Vector3,type Object3D} from 'three';

/** Build a fixed-length two-link arm. All rig values are measured in the
 * Frame's metric space. No object or buffer allocations during a lap. */
export function fitArm(eye:Vector3,parameters:unknown,side:1|-1,forearm:Object3D,upper:Object3D,scale:number) {
  if(!Array.isArray(parameters)||parameters.length!==9||!parameters.every(Number.isFinite))
    throw new Error('Missing shoulder and arm dimensions');
  const [offset,height,back,a,b,out,flare,tilt,reserve]=parameters;
  const socket=new Vector3(eye.x+side*offset,eye.y+height,eye.z+back);
  const axis=new Vector3(),pole=new Vector3(),shoulder=new Vector3(),elbow=new Vector3();
  const up=new Vector3(0,1,0),across=new Vector3(1,0,0),forward=new Vector3(0,0,1);
  const depth=new Vector3(),x=new Vector3(),y=new Vector3();
  const rotation=new Matrix4(),twist=new Quaternion();
  upper.scale.set(scale,scale,a/upper.userData.length);
  forearm.scale.set(scale,scale,b/forearm.userData.length);
  return (roll:number)=>{
    const wrist=forearm.position;
    axis.subVectors(wrist,socket);
    const distance=axis.length();
    axis.divideScalar(distance);
    // The shoulder follows a long cross-body reach. A soft transition
    // retains some elbow flexion without a joint pop at full extension.
    const excess=distance-a-b+reserve;
    const shift=.5*(excess+Math.sqrt(excess*excess+.018*.018));
    shoulder.copy(socket).addScaledVector(axis,shift);
    const r=distance-shift;
    const along=(a*a-b*b+r*r)/(2*r);
    const away=Math.sqrt(Math.max(0,a*a-along*along));
    // The elbow lies on a circle about the shoulder–wrist line. The
    // outward bend keeps the elbows apart as the wrists change sides.
    pole.set(side*(out+flare*(.158-side*(wrist.x-eye.x))),-1,tilt);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    elbow.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,away);
    upper.position.copy(elbow);
    // Each sleeve is authored along local -Z. Project a separate reference
    // axis on each joint to avoid a roll discontinuity on a steep upper arm.
    depth.subVectors(elbow,shoulder).normalize();
    y.crossVectors(depth,across).normalize();
    x.crossVectors(y,depth);
    upper.quaternion.setFromRotationMatrix(rotation.makeBasis(x,y,depth));
    depth.subVectors(wrist,elbow).normalize();
    x.crossVectors(up,depth).normalize();
    y.crossVectors(depth,x);
    forearm.quaternion.setFromRotationMatrix(rotation.makeBasis(x,y,depth));
    forearm.quaternion.multiply(twist.setFromAxisAngle(forward,roll*.56));
  };
}
