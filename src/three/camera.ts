import {lineSamples} from '../model/lineSeries';
import type { InspectionView } from './inspection';
import { Box3, MathUtils, PerspectiveCamera, Vector3 } from 'three';
import type { LapFrame, LapResult } from '../model';
import type { DrivePose } from './driveMath';
import type { CarModel } from './carModel';
import { PITCH_LIMIT } from '../lib/cameraSettings';

/** Reserve room for the transport without moving the eye or changing the
 * aim. The camera continues to fill the canvas as the controls fade. */
export function frameViewport(camera:PerspectiveCamera,width:number,height:number,transport=0,onboard=false){
  // The wide onboard lens already has headroom below the panel on tall
  // screens. Bring the panel clear of the controls as the screen widens.
  const bottom=onboard?transport*MathUtils.smoothstep(width/height,.9,1.3):transport;
  if(bottom>0){
    const usable=Math.max(1,height-bottom);
    // The Formula horizon is about 13% from the top of the wide frame.
    // Keep it clear of the camera controls on a landscape phone.
    const top=onboard?Math.min(24,usable*.08,Math.max(0,(61-usable*.13)/.87)):0;
    camera.setViewOffset(width,usable-top,0,-top,width,height);
  }else{
    camera.aspect=width/height;
    camera.clearViewOffset();
  }
}

/** Metres in the chassis frame. The offline visibility check uses this same mount. */
export const CHASE_MOUNT=Object.freeze([0,2.35,6.73] as const);

/** Stateless, pose-relative optics. A seek and a playing lap use precisely the
 * same sight line, including banking and the small, optional load response. */
export function driveCamera(camera: PerspectiveCamera) {
  const chaseEye = new Vector3(...CHASE_MOUNT);
  const chaseLook = new Vector3(0, .44, -6.3);
  const target = new Vector3();
  const preview = new Vector3();
  const fallbackBounds = new Box3(new Vector3(-1.06,0,-2.65),new Vector3(1.06,1.5,2.65));

  return (pose: DrivePose, car: CarModel, frame: LapFrame, driver: boolean,
      lens: number, motion: boolean, software = false, orbit?: InspectionView, lap?: LapResult, onboard=false,trackFocus=false, pitchDeg=0) => {
    // Rotate about the eye's own right axis after the base aim. No drift
    // on repeated seeks, no world-space yaw through a banked corner.
    const pitch=Number.isFinite(pitchDeg)?MathUtils.degToRad(MathUtils.clamp(pitchDeg,-PITCH_LIMIT,PITCH_LIMIT)):0;
    camera.up.copy(pose.up);
    if (orbit) {
      const {min,max}=car.bounds??fallbackBounds;
      const h = Math.max(.47,(max.y+min.y)*.46);
      // A longer working distance keeps the near and far axles in
      // proportion. Centre on the body overhangs as well as the wheelbase.
      const centerZ=(min.z+max.z)*.5;
      const r = Math.max(8.9,(max.z-min.z)*2.07), flat=r*Math.cos(orbit.elevation);
      camera.position.set(flat*Math.sin(orbit.azimuth),h+r*Math.sin(orbit.elevation),centerZ+flat*Math.cos(orbit.azimuth))
        .applyQuaternion(pose.quaternion).add(pose.position);
      target.set(0,h,centerZ).applyQuaternion(pose.quaternion).add(pose.position);
      camera.lookAt(target);
      camera.focus=r;
      // Fit the projected hull on both axes, including the near bumper when
      // looking down from behind. Zooming in intentionally crops the frame.
      const sa=Math.sin(orbit.azimuth),ca=Math.cos(orbit.azimuth);
      const se=Math.sin(orbit.elevation),ce=Math.cos(orbit.elevation);
      let tangent=.103, nearest=r;
      for(let i=0;i<8;i++){
        const x=i&1?min.x:max.x, y=(i&2?min.y:max.y)-h, z=(i&4?min.z:max.z)-centerZ;
        const along=sa*x+ca*z;
        const depth=Math.max(.2,r-ce*along-se*y);
        const vertical=Math.abs(ce*y-se*along);
        const horizontal=Math.abs(ca*x-sa*z);
        tangent=Math.max(tangent,1.10*vertical/depth,1.09*horizontal/(camera.aspect*depth));
        nearest=Math.min(nearest,depth);
      }
      camera.fov=MathUtils.radToDeg(2*Math.atan(tangent/orbit.zoom));
      // Avoid clipping the asphalt or the nearest point on a custom chassis.
      const ground = (h+r*Math.sin(orbit.elevation)-.35) /
        (Math.sin(orbit.elevation)+Math.cos(orbit.elevation)*Math.tan(MathUtils.degToRad(camera.fov/2)));
      camera.near = software ? .045 : MathUtils.clamp(ground,.14,nearest-.047);
      camera.updateProjectionMatrix();
      return;
    }
    if(onboard&&car.onboard){
      const mount=car.onboard,body=car.suspension?.body;
      const window=trackFocus?mount.track:mount;
      camera.position.copy(mount.position);
      camera.quaternion.copy(window.rotation);
      if(pitch)camera.rotateX(pitch);
      if(body){
        camera.position.applyQuaternion(body.quaternion).add(body.position);
        camera.quaternion.premultiply(body.quaternion);
      }
      camera.position.applyQuaternion(pose.quaternion).add(pose.position);
      camera.quaternion.premultiply(pose.quaternion);
      // Keep a rigid chassis camera. Widen the vertical view on narrow
      // screens so both the dash and the road remain in the crop.
      const portrait=MathUtils.radToDeg(2*Math.atan((trackFocus?.49:.62)/camera.aspect));
      const fov=Math.min(96,Math.max(window.fov,portrait));
      if(camera.fov!==fov||camera.near!==mount.near){
        camera.fov=fov;camera.near=mount.near;
        camera.updateProjectionMatrix();
      }
      car.wheelWells?.(camera,true);
      return;
    }
    camera.position.copy(driver ? car.driverEye : chaseEye);
    target.copy(driver ? car.driverLook : chaseLook);
    if(driver&&car.suspension){
      // Keep both the driver's eyes and the dashboard on the sprung mass.
      const body=car.suspension.body;
      camera.position.applyQuaternion(body.quaternion).add(body.position);
      target.applyQuaternion(body.quaternion).add(body.position);
      camera.up.set(0,1,0).applyQuaternion(body.quaternion).applyQuaternion(pose.quaternion);
    }
    camera.position.applyQuaternion(pose.quaternion).add(pose.position);
    target.applyQuaternion(pose.quaternion).add(pose.position);
    // In the tighter range, tilt down gradually to retain the rotating
    // LCD and the road. The physical eye stays attached to the same rig.
    const tight=driver?1-MathUtils.smoothstep(lens,42,51):0;
    if (driver) {
      // The Formula display moves below the steering axis on opposite
      // lock. Ease the head movement over the turn, including slow hairpins.
      const rotating=car.displayOnWheel?MathUtils.clamp((59-lens)/17,0,1):0;
      const lock=motion?MathUtils.smoothstep(Math.abs(frame.steeringWheelDeg),18,76):1;
      const dip=car.displayOnWheel?(1.81+.69*lock)*rotating:1.225*tight;
      target.addScaledVector(camera.up, -3.36-dip);
      if (motion) {
        const lateral = MathUtils.clamp(frame.lateralAccelMps2 / 9.81, -2, 2);
        const longitudinal = MathUtils.clamp(frame.longitudinalAccelMps2 / 9.81, -2, 2);
        const lean=MathUtils.smoothstep(Math.abs(frame.steeringWheelDeg),35,102);
        camera.position.addScaledVector(pose.right, lateral * .011)
          .addScaledVector(pose.forward, -longitudinal * .009).addScaledVector(pose.up,lean*(.012-.009*rotating));
        camera.up.addScaledVector(pose.right,lateral*.006).normalize();
        let yaw=-MathUtils.clamp(frame.steeringWheelDeg*.013,-1.22,1.22);
        let rise=longitudinal*.15;
        if(lap){
          // Aim a fraction of a second along the solved trajectory. Project it
          // onto the banked vehicle axes, so a climb already under the car
          // adds no second pitch change. Distance is in the lap's direction.
          const samples=lineSamples(lap),n=samples.length;
          const ahead=MathUtils.clamp(frame.speedMps*.52,7,42);
          const u=(frame.progress+1+ahead/lap.pathLengthM)*n;
          const j=Math.floor(u)%n,t=u-Math.floor(u);
          const a=samples[j],b=samples[(j+1)%n];
          preview.set(MathUtils.lerp(a.x,b.x,t),
            MathUtils.lerp(a.elevationM,
              b.elevationM,t),-MathUtils.lerp(a.y,b.y,t));
          preview.sub(pose.position);
          const depth=Math.max(5,preview.dot(pose.forward));
          yaw=.44*yaw+.56*MathUtils.clamp(6.5*preview.dot(pose.right)/depth,-1.85,1.85);
          rise+=MathUtils.clamp(7.8*preview.dot(pose.up)/depth,-.42,.64)+.24*lean;
        }
        if(rise>0)rise*=1-.62*rotating;
        target.addScaledVector(pose.up,rise).addScaledVector(pose.right,yaw);
      }
    }
    camera.lookAt(target);
    if(pitch)camera.rotateX(pitch);
    const desired = driver ? lens + (motion ? Math.min(3.5, frame.speedKph * .012) : 0) : 55;
    const near = software ? .045 : driver ? .084 : .24;
    // Maintain lateral context on narrow phones without changing desktop optics.
    const portrait = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(33-7*tight)) / camera.aspect));
    const fov = Math.min(98, Math.max(desired, portrait));
    if (camera.fov !== fov || camera.near !== near) {
      camera.near = near;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if(driver)car.wheelWells?.(camera);
  };
}
