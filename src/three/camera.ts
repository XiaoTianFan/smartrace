import type { InspectionView } from './inspection';
import { Box3, MathUtils, PerspectiveCamera, Vector3 } from 'three';
import type { LapFrame } from '../model';
import type { DrivePose } from './driveMath';
import type { CarModel } from './carModel';

/** Stateless, pose-relative optics. A seek and a playing lap use precisely the
 * same sight line, including banking and the small, optional load response. */
export function driveCamera(camera: PerspectiveCamera) {
  const chaseEye = new Vector3(0, 2.35, 6.73);
  const chaseLook = new Vector3(0, .44, -6.3);
  const target = new Vector3();
  const fallbackBounds = new Box3(new Vector3(-1.06,0,-2.65),new Vector3(1.06,1.5,2.65));

  return (pose: DrivePose, car: CarModel, frame: LapFrame, driver: boolean,
      lens: number, motion: boolean, software = false, orbit?: InspectionView) => {
    camera.up.copy(pose.up);
    if (orbit) {
      const h = Math.max(.5,car.driverEye.y-.48);
      const r = 6.14, flat = r * Math.cos(orbit.elevation);
      camera.position.set(flat*Math.sin(orbit.azimuth), h + r*Math.sin(orbit.elevation), flat*Math.cos(orbit.azimuth))
        .applyQuaternion(pose.quaternion).add(pose.position);
      target.copy(pose.position).addScaledVector(pose.up,h);
      camera.lookAt(target);
      // Fit the projected hull on both axes, including the near bumper when
      // looking down from behind. Zooming in intentionally crops the frame.
      const {min,max}=car.bounds??fallbackBounds;
      const sa=Math.sin(orbit.azimuth),ca=Math.cos(orbit.azimuth);
      const se=Math.sin(orbit.elevation),ce=Math.cos(orbit.elevation);
      let tangent=.344, nearest=r;
      for(let i=0;i<8;i++){
        const x=i&1?min.x:max.x, y=(i&2?min.y:max.y)-h, z=i&4?min.z:max.z;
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
    camera.position.copy(driver ? car.driverEye : chaseEye).applyQuaternion(pose.quaternion).add(pose.position);
    target.copy(driver ? car.driverLook : chaseLook).applyQuaternion(pose.quaternion).add(pose.position);
    if (driver) {
      target.addScaledVector(pose.up, -2.25);
      if (motion) {
        const lateral = MathUtils.clamp(frame.lateralAccelMps2 / 9.81, -2, 2);
        const longitudinal = MathUtils.clamp(frame.longitudinalAccelMps2 / 9.81, -2, 2);
        camera.position.addScaledVector(pose.right, lateral * .011).addScaledVector(pose.forward, -longitudinal * .009);
        target.addScaledVector(pose.up, longitudinal * .15)
          .addScaledVector(pose.right, -MathUtils.clamp(frame.steeringWheelDeg * .013, -1.22, 1.22));
      }
    }
    camera.lookAt(target);
    const desired = driver ? lens + (motion ? Math.min(3.5, frame.speedKph * .012) : 0) : 55;
    const near = software ? .045 : driver ? .084 : .24;
    // Maintain lateral context on narrow phones without changing desktop optics.
    const portrait = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(33)) / camera.aspect));
    const fov = Math.min(98, Math.max(desired, portrait));
    if (camera.fov !== fov || camera.near !== near) {
      camera.near = near;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  };
}
