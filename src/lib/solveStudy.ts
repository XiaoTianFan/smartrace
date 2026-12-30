import {simulateLap} from '../model/engine';
import type {LapResult,LineSetup,TrackDefinition,VehicleProfile} from '../model/schema';
import type {SegmentGeometry} from '../model/vehicleDynamics';

/** A sharp grade change can make two advisory pedal caps incompatible
 * within a whole metre. Rebuild that entire edited lap at half spacing
 * once. This keeps the axle limits and convergence tests unchanged.
 * Authoring, stock records and manual resolution tests stay on their
 * explicitly requested grids. */
export function solveStudy(track:TrackDefinition,vehicle:VehicleProfile,setup:LineSetup,
    capture?:(segments:readonly SegmentGeometry[])=>void,
    progress?:(completed:number)=>void):LapResult{
  const lap=simulateLap(track,vehicle,setup,{},capture,progress);
  if(lap.diagnostics.converged)return lap;
  const finer=simulateLap(track,vehicle,setup,{spacingM:.5});
  const d=finer.diagnostics;
  if(!d.converged||d.maximumConstraintViolationMps2>1e-4||
    d.maximumGripUsage>1.0005||d.minimumBoundaryClearanceM<0)return lap;
  finer.assumptions.push('The 1 m solve did not converge. This lap uses 0.5 m spacing throughout.');
  return finer;
}
