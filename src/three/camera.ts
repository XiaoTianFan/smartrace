import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import type { LapFrame } from '../model';
import type { DrivePose } from './driveMath';
import type { CarModel } from './carModel';

/** Stateless, pose-relative optics. A seek and a playing lap use precisely the
 * same sight line, including banking and the small, optional load response. */
export function driveCamera(camera: PerspectiveCamera) {
  const chaseEye = new Vector3(0, 2.35, 6.73);
  const chaseLook = new Vector3(0, .44, -6.3);
  const target = new Vector3();

  return (pose: DrivePose, car: CarModel, frame: LapFrame, driver: boolean,
      lens: number, motion: boolean, software = false) => {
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
    camera.up.copy(pose.up);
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
