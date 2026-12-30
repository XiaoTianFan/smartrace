import type {LapResult} from './schema';
import {lineSamples} from './lineSeries';

/** Maximum over a 0.2 s steering interval, including the lap seam. */
export function maxSlew(lap:LapResult){
  const points=lineSamples(lap),n=points.length;
  if(!n||!(lap.lapTimeS>.2))return Infinity;
  const at=(k:number)=>points[k%n];
  const time=(k:number)=>at(k).timeS+(k>=n?lap.lapTimeS:0);
  let peak=0;
  for(let i=0,j=0;i<n;i++){
    const end=time(i)+.2;
    while(time(j+1)<end)j++;
    const u=(end-time(j))/(time(j+1)-time(j));
    const wheel=at(j).steeringWheelDeg*(1-u)+at(j+1).steeringWheelDeg*u;
    peak=Math.max(peak,Math.abs(wheel-at(i).steeringWheelDeg)/.2);
  }
  return peak;
}

/** A change may not introduce an abrupt handwheel reversal. Allow a
 * small margin when the existing setup already calls for fast hands. */
export const steeringLimit=(lap:LapResult)=>Math.max(425,1.08*maxSlew(lap));
