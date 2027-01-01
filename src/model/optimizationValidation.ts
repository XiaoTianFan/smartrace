import {buildTrackGeometry,effectiveParameters} from './engine';
import {inConditions} from './conditions';
import {localBank} from './crossfall';
import {PeriodicPath} from './periodicCurve';
import type {LapResult,SimulationOptions,TrackDefinition,VehicleProfile} from './schema';
import {trajectoryCurvatureAt,trajectoryCurvatureBounds} from './trajectoryGeometry';
import {vehicleForceState,vehicleFrictionSnapshot} from './vehicleDynamics';

export interface TrajectoryAudit {
  minimumClearanceM:number;
  maximumGripUsage:number;
  maximumForceViolationMps2:number;
  maximumCurvatureEnvelopeLeak1pm:number;
  minimumForwardProgressRatio:number;
  sampleCount:number;
  passed:boolean;
}

/** Independent quarter-segment checks on the same continuous curve used by playback.
 * The audit reconstructs instantaneous tyre demand using actual curvature and speed,
 * rather than trusting station-only clearance or the solver's average-force diagnostics.
 */
export function auditTrajectory(track:TrackDefinition,vehicle:VehicleProfile,lap:LapResult,options:SimulationOptions={}):TrajectoryAudit{
  vehicle=inConditions(vehicle,track.conditions);
  const n=lap.samples.length,margin=options.marginM??.25;
  const road=buildTrackGeometry(track,lap.direction,{...options,spacingM:track.lengthM/n*(1+1e-10)});
  if(road.samples.length!==n)throw new Error('Trajectory audit geometry must use the lap station grid.');
  const path=new PeriodicPath(lap.samples),center=new PeriodicPath(road.samples);
  const apexes=[...road.corners].sort((a,b)=>a.apexM-b.apexM);
  const mu=vehicle.frictionCoefficient*Math.max(.75,Math.min(1.15,lap.setup.gripScale??1));
  let minimumClearanceM=Infinity,maximumGripUsage=0,maximumForceViolationMps2=0,maximumCurvatureEnvelopeLeak1pm=0,minimumForwardProgressRatio=Infinity,sampleCount=0;
  for(let i=0;i<n;i++){
    const a=lap.samples[i],b=lap.samples[(i+1)%n],ra=road.samples[i],rb=road.samples[(i+1)%n];
    const bounds=trajectoryCurvatureBounds(path,i);
    const nextApex=apexes.findIndex(c=>c.apexM>=a.trackSM),nextIndex=nextApex<0?0:nextApex;
    const brake=effectiveParameters(lap.setup,apexes[nextIndex]?.id??'').brakeUtilization;
    const throttle=effectiveParameters(lap.setup,apexes[(nextIndex+apexes.length-1)%apexes.length]?.id??'').throttleUtilization;
    for(const t of [0,.25,.5,.75,1]){
      const p=path.segment(i,t),r=center.segment(i,t),roadTangent=Math.hypot(r.x.first,r.y.first),tangent=Math.hypot(p.x.first,p.y.first);
      const offset=((p.x.value-r.x.value)*(-r.y.first)+(p.y.value-r.y.value)*r.x.first)/Math.max(1e-12,roadTangent);
      const left=ra.widthLeftM+(rb.widthLeftM-ra.widthLeftM)*t,right=ra.widthRightM+(rb.widthRightM-ra.widthRightM)*t;
      minimumClearanceM=Math.min(minimumClearanceM,left-offset-vehicle.widthM/2,right+offset-vehicle.widthM/2);
      minimumForwardProgressRatio=Math.min(minimumForwardProgressRatio,(p.x.first*r.x.first+p.y.first*r.y.first)/Math.max(1e-12,tangent*roadTangent));
      const fraction=Math.max(0,Math.min(1,path.length(i,t)/a.segmentLengthM));
      const v2=a.speedMps*a.speedMps+(b.speedMps*b.speedMps-a.speedMps*a.speedMps)*fraction;
      const curvature=trajectoryCurvatureAt(path,i,t),grade=Math.atan2(p.z.first,tangent);
      const rate=(ra.crossfallRate1pm??0)*(1-t)+(rb.crossfallRate1pm??0)*t;
      const bank=localBank(ra.bankRad+(rb.bankRad-ra.bankRad)*t,offset,rate);
      const horizontalSecond=(p.x.first*p.x.second+p.y.first*p.y.second)/Math.max(1e-12,tangent);
      const verticalCurvature=(tangent*p.z.second-p.z.first*horizontalSecond)/Math.max(1e-12,(tangent*tangent+p.z.first*p.z.first)**1.5);
      maximumCurvatureEnvelopeLeak1pm=Math.max(maximumCurvatureEnvelopeLeak1pm,Math.abs(curvature)-Math.abs(bounds.envelope));
      const force=vehicleForceState(v2,{curvature,grade,bank,verticalCurvature,brakeUtil:brake,throttleUtil:throttle,wingFraction:ra.wingFraction},vehicle,mu,options.includeVerticalCurvature??false);
      const tire=a.longitudinalAccelMps2+force.resistance+force.gravity;
      const friction=vehicleFrictionSnapshot(tire,force,vehicle,mu);
      maximumGripUsage=Math.max(maximumGripUsage,friction.utilization);
      maximumForceViolationMps2=Math.max(maximumForceViolationMps2,a.longitudinalAccelMps2-force.maxAccel,-a.longitudinalAccelMps2-force.maxDecel,Math.abs(force.lateral)-force.lateralLimit,0);
      sampleCount++;
    }
  }
  const passed=lap.curvatureMethod==='trajectory'&&lap.diagnostics.converged
    &&[minimumClearanceM,maximumGripUsage,maximumForceViolationMps2,maximumCurvatureEnvelopeLeak1pm,minimumForwardProgressRatio].every(Number.isFinite)
    &&minimumClearanceM>=margin-.002&&maximumGripUsage<=1.002&&maximumForceViolationMps2<=.01
    &&maximumCurvatureEnvelopeLeak1pm<=1e-9&&minimumForwardProgressRatio>0;
  return {minimumClearanceM,maximumGripUsage,maximumForceViolationMps2,maximumCurvatureEnvelopeLeak1pm,minimumForwardProgressRatio,sampleCount,passed};
}
