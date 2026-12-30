import type {LapResult,LapSample} from './schema';

/** The plots, camera and racing line share an immutable set of channels.
 * Keep per-axle force allocation and detailed diagnostics off this path. */
export type LineSample=Pick<LapSample,'progress'|'timeS'|'canonicalSM'|'x'|'y'|'elevationM'|'lineOffsetM'|
  'bankRad'|'steeringWheelDeg'|'speedMps'|'speedKph'|'brakePct'|'throttlePct'|
  'lateralAccelMps2'|'longitudinalAccelMps2'>;
const prepared=new WeakMap<LapResult,()=>LineSample[]>();
export function registerLine(lap:LapResult,read:()=>LineSample[]){
  prepared.set(lap,read);
}
export function lineSamples(lap:LapResult):readonly LineSample[]{
  const read=prepared.get(lap);
  return read?read():lap.samples;
}
