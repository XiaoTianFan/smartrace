import { Matrix4, Quaternion, Vector3 } from 'three';
import {surfaceHeight} from '../model/crossfall';
import type { GeometrySample, LapFrame, LapResult, LapSample } from '../model';

/** The simulation uses east/north/up; Three uses east/up/south. */
export function surfacePoint(sample: Pick<GeometrySample, 'x' | 'y' | 'elevationM' | 'normalX' | 'normalY' | 'bankRad' | 'crossfallRate1pm'>, offsetM = 0, liftM = 0): Vector3 {
  return new Vector3(sample.x + sample.normalX * offsetM,
    surfaceHeight(sample,offsetM) + liftM,
    -sample.y - sample.normalY * offsetM);
}

export type RacingPhase = 'brake' | 'throttle' | 'coast';
export const PEDAL_COLORS = Object.freeze({ brake: '#e87943', throttle: '#80bba3', coast: '#d8f266' });
export function racingPhase(sample: Pick<LapSample, 'brakePct' | 'throttlePct'>): RacingPhase {
  return sample.brakePct > 3 ? 'brake' : sample.throttlePct > 5 ? 'throttle' : 'coast';
}

export interface DrivePose {
  position: Vector3;
  quaternion: Quaternion;
  forward: Vector3;
  right: Vector3;
  up: Vector3;
  /** Model-space heading, east = 0, north = +π/2. */
  headingRad: number;
}

/**
 * Position and orientation use the same analytic C2 trajectory as the shared
 * telemetry frame. No second smoothing filter or temporal easing delays a seek.
 */
export function poseAtFrame(lap: LapResult, frame: LapFrame): DrivePose {
  const {gradeRad:grade,elevationM:height}=frame;
  const horizontal = Math.cos(grade);
  const forward = new Vector3(Math.cos(frame.headingRad) * horizontal, Math.sin(grade), -Math.sin(frame.headingRad) * horizontal).normalize();
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
  // Width is measured in plan view. The height already includes the bank.
  right.applyAxisAngle(forward,-frame.bankRad).normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  const quaternion = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, forward.clone().negate()));
  return { position: new Vector3(frame.x, height, -frame.y), quaternion, forward, right, up,
    headingRad: Math.atan2(-forward.z, forward.x) };
}
