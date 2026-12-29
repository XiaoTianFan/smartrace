import {lineSamples} from '../model/lineSeries';
import {ovalLift,ovalSlope} from '../lib/ovalBank';
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { GeometrySample, LapFrame, LapResult, LapSample } from '../model';

/** The simulation uses east/north/up; Three uses east/up/south. */
export function surfacePoint(sample: Pick<GeometrySample, 'x' | 'y' | 'elevationM' | 'normalX' | 'normalY' | 'bankRad'>, offsetM = 0, liftM = 0): Vector3 {
  return new Vector3(sample.x + sample.normalX * offsetM,
    sample.elevationM - offsetM * Math.sin(sample.bankRad) + liftM,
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
  const samples=lineSamples(lap),n=samples.length;
  const progress = ((frame.progress % 1) + 1) % 1;
  const location = progress * n, index = Math.floor(location), fraction = location - index;
  const a = samples[index], b = samples[(index + 1) % n];
  const extra=frame.bankRad?0:ovalSlope(lap.trackId,frame.canonicalSM,lap.direction);
  let grade=frame.gradeRad,height=frame.elevationM;
  if(extra){
    height-=extra*frame.lineOffsetM;
    // Match the slope of the banked racing line through the entry and exit,
    // including a car crossing from one side to the other at constant bank.
    const slope=(i:number)=>{
      const before=samples[(i+n-1)%n],after=samples[(i+1)%n];
      return (ovalLift(lap.trackId,after,lap.direction)-ovalLift(lap.trackId,before,lap.direction))/
        Math.max(.01,Math.hypot(after.x-before.x,after.y-before.y));
    };
    grade=Math.atan(Math.tan(grade)+slope(index)*(1-fraction)+slope(index+1)*fraction);
  }
  const horizontal = Math.cos(grade);
  const forward = new Vector3(Math.cos(frame.headingRad) * horizontal, Math.sin(grade), -Math.sin(frame.headingRad) * horizontal).normalize();
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
  // Road vertices retain the engine's plan-view width and −offset×sin(bank) height.
  // atan(sin(bank)) is consequently the rendered cross-slope, not an extra displacement.
  const bank = a.bankRad + (b.bankRad - a.bankRad) * fraction;
  right.applyAxisAngle(forward, -Math.atan(Math.sin(bank)+extra)).normalize();
  const up = new Vector3().crossVectors(right, forward).normalize();
  const quaternion = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, forward.clone().negate()));
  return { position: new Vector3(frame.x, height, -frame.y), quaternion, forward, right, up,
    headingRad: Math.atan2(-forward.z, forward.x) };
}
