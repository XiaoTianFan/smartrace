import type { VehicleProfile } from './schema';
import { roadLoads, type SegmentGeometry, type ForceState } from './vehicleDynamics';

const clamp = (x:number, lo:number, hi:number) => Math.max(lo, Math.min(hi,x));

/** Derive both pedal values from the same net wheel demand for a full
 * sample or a plotted channel. Keep the arithmetic order bit-identical. */
export function pedalState(speed:number,nextSpeed:number,ds:number,vehicle:VehicleProfile,
    f:Pick<ForceState,'resistance'|'gravity'|'engineAccel'>) {
  const accel = (nextSpeed * nextSpeed - speed * speed) / (2 * ds);
  const tireAccel = accel + f.resistance + f.gravity;
  const throttlePct = tireAccel > 0 ? clamp(tireAccel / Math.max(1e-9, f.engineAccel) * 100, 0, 100) : 0;
  const brakePct = tireAccel < 0 ? clamp(-tireAccel / vehicle.maxBrakeDecelMps2 * 100, 0, 100) : 0;
  return {accel,tireAccel,throttlePct,brakePct};
}

type DriverSegment={ds:number; liftDistanceM:number; throttleRiseS:number; brakeReleaseS:number};
const lift=6; // Estimated maximum fraction of full throttle released per second.

/** Locate the first brake application on the unconstrained lap. A driver
 * can lift some metres earlier and coast towards that point. Keep the
 * reference fixed across energy iterations so an early lift cannot move
 * itself further back on every pass. Ignore short corrective touches. */
export function coastingZones(path: readonly Pick<DriverSegment,'ds'|'liftDistanceM'>[],
    brake:Float64Array,dt:Float64Array) {
  const n=path.length, mask=new Uint8Array(n);
  for(let i=0;i<n;i++){
    const distance=path[i].liftDistanceM;
    if(!(distance>0) || brake[i]<=.01 || brake[(i+n-1)%n]>.01)continue;
    let duration=0, peak=0;
    for(let j=i;j<i+n&&brake[j%n]>.01;j++){
      duration+=dt[j%n];
      peak=Math.max(peak,brake[j%n]);
    }
    if(duration<.24||peak<.12)continue;
    // Segment centres keep the length error below half a segment.
    let travel=0;
    for(let k=i+n-1;k>=i;k--){
      const j=k%n;
      if(brake[j]>.01||travel+path[j].ds*.5>distance)break;
      mask[j]=1;
      travel+=path[j].ds;
    }
  }
  return mask;
}

/** Compute an upper envelope on commanded force for another energy solve.
 * Work in time at segment midpoints. A forward sweep limits opening, a
 * backward sweep anticipates a lift and brake release. Each runs twice
 * around the loop to include the timing seam. No replay field is filtered.
 *
 * Each update is a one-sided target. A corner or unloaded tyre may demand
 * an even sharper reduction. On an initially unbraked segment, the next
 * solve must still be free to move braking earlier. The small dead bands
 * absorb differences between midpoint force and endpoint constraints.
 */
export function pedalEnvelope(path: readonly DriverSegment[], geometries:readonly SegmentGeometry[],
    speeds:readonly number[], vehicle:VehicleProfile, vertical:boolean,
    invalidate:(i:number,drive:boolean,brake:boolean)=>void,priorCoast?:Uint8Array) {
  const n=speeds.length, gas=new Float64Array(n),brake=new Float64Array(n),dt=new Float64Array(n);
  for(let i=0;i<n;i++){
    const p=geometries[i],v=speeds[i],u=speeds[(i+1)%n];
    const f=roadLoads(.5*(v*v+u*u),p.grade,p.bank,p.curvature,vertical?p.verticalCurvature:0,vehicle,p.wingFraction);
    const state=pedalState(v,u,path[i].ds,vehicle,f);
    gas[i]=state.throttlePct/100;
    brake[i]=state.brakePct/100;
    dt[i]=2*path[i].ds/Math.max(.2,v+u);
  }
  const originalGas=gas.slice(),originalBrake=brake.slice();
  const coasting=priorCoast??coastingZones(path,brake,dt);
  for(let i=0;i<n;i++)if(coasting[i])gas[i]=0;
  for(let k=0;k<2*n;k++){
    const i=k%n,j=(i+n-1)%n;
    gas[i]=Math.min(gas[i],gas[j]+.5*(dt[i]+dt[j])/path[i].throttleRiseS);
  }
  for(let k=2*n-1;k>=0;k--){
    const i=k%n,j=(i+1)%n;
    gas[i]=Math.min(gas[i],gas[j]+lift*.5*(dt[i]+dt[j]));
    brake[i]=Math.min(brake[i],brake[j]+.5*(dt[i]+dt[j])/path[i].brakeReleaseS);
  }
  let tightened=false;
  for(let i=0;i<n;i++){
    gas[i]=coasting[i]?0:Math.min(1,gas[i]+.004);
    brake[i]=brake[i]===0?1:Math.min(1,brake[i]+.002);
    const lessGas=gas[i]<originalGas[i],lessBrake=brake[i]<originalBrake[i];
    if(lessGas||lessBrake){
      invalidate(i,lessGas,lessBrake);
      tightened=true;
    }
  }
  return {gas,brake,tightened,coasting};
}
