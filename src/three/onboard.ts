import {Euler,MathUtils,Quaternion,Vector3,type Object3D} from 'three';
import type {LapFrame} from '../model';

/** Read the actual lens transform from the chassis. Precompute the
 * rotation once, so a camera change never rebuilds the vehicle or scene. */
export function onboardMount(record:unknown) {
  if(!Array.isArray(record)||record.length!==7||!record.every(Number.isFinite))
    throw new Error('Missing onboard camera in glTF');
  const [x,y,z,fov,tilt,pan,near]=record;
  if(!(fov>25&&fov<100&&near>.009&&near<.25))throw new Error('Invalid onboard lens');
  const position=new Vector3(x,y,z);
  const rotation=new Quaternion().setFromEuler(new Euler(
    -MathUtils.degToRad(tilt),-MathUtils.degToRad(pan),0,'YXZ'));
  return {position,rotation,fov,near};
}

/** Chassis axes are +X right, +Y up, −Z forward. Turn the visor into
 * the bend. Only the limited pitch and roll represent acceleration.
 * A seek or a reverse lap has no accumulated time-dependent drift. */
export function lookIntoTurn(helmet:Object3D,frame:LapFrame,motion:boolean) {
  if(!motion){helmet.rotation.set(0,0,0,'YXZ');return}
  const turn=Math.tanh(frame.steeringWheelDeg/80);
  const lateral=Math.tanh(frame.lateralAccelMps2/18);
  const longitudinal=Math.tanh(frame.longitudinalAccelMps2/12);
  helmet.rotation.set(.035*longitudinal,.124*turn+.043*lateral,.039*lateral,'YXZ');
}
