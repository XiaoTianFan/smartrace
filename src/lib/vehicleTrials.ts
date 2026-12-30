import {lineSamples} from '../model/lineSeries';
import {liveQueue} from './liveReplay';
import type {LapResult,TrackDefinition,VehicleProfile,VehicleParameters} from '../model/schema';

type Study = {
  label:string;
  parameters:Partial<Omit<VehicleParameters,'drivetrain'>>;
};

/** Patches touch only the named controls and are drafts until applied. */
export const vehicleTrials:Record<string,Study[]> = {
  aeroFormula:[
    {label:'Wing closed',parameters:{straightDragReduction:0,straightDownforceReduction:0}},
    {label:'2025 power fit · 627 kW',parameters:{wheelPowerKw:627}},
    // Candidate 296. Reopen both wing modes after the fixed-wing trial.
    {label:'2023–25 field fit · 622 kW',parameters:{
      wheelPowerKw:622,dragCoefficientAreaM2:1.65,downforceCoefficientAreaM2:7.15,
      straightDragReduction:.30,straightDownforceReduction:.30,
      frictionCoefficient:1.87,tireLoadSensitivity:.16,maxDriveForceN:12700,
      maxBrakeDecelMps2:34.5,driveGripFraction:.83,
    }},
  ],
  touringRWD:[
    {label:'Field fit · 348 kW',parameters:{wheelPowerKw:348,dragCoefficientAreaM2:1.20,frictionCoefficient:1.56}},
    {label:'Upper output · 375 kW',parameters:{wheelPowerKw:375}},
  ],
  momentumFWD:[
    {label:'2024 minimum · 1,110 kg',parameters:{massKg:1110}},
    {label:'Field fit · 125 kW',parameters:{wheelPowerKw:125,dragCoefficientAreaM2:.80,frictionCoefficient:1.25}},
  ],
};

/** Keep the comparison on the same candidate. The normal editor deliberately
 * allows changing width or study type, which can invalidate this experiment.
 * Reject a rebuild if its path changes or its force solve did not converge. */
export async function trialOnLine(track:TrackDefinition,car:VehicleProfile,source:LapResult) {
  if(track.id!==source.trackId||car.id!==source.vehicleId)throw new Error('Select the original vehicle to test this line.');
  await liveQueue.idle();
  const lap=await liveQueue.forStudy(track,car).get(source.setup);
  const d=lap.diagnostics,before=lineSamples(source),after=lineSamples(lap);
  const changed=after.length!==before.length||
    after.some((p,i)=>Math.abs(p.lineOffsetM-before[i].lineOffsetM)>.001);
  if(changed||!Number.isFinite(lap.lapTimeS)||lap.lapTimeS<=0||!d.converged||!(d.minimumBoundaryClearanceM>=0)||
     !(d.maximumGripUsage<=1.0005)||!(d.maximumConstraintViolationMps2<=.0001)||
     Math.abs(lap.pathLengthM-source.pathLengthM)>.001)throw new Error('No feasible result on this line.');
  return {seconds:lap.lapTimeS,peak:lap.maxSpeedKph,delta:lap.lapTimeS-source.lapTimeS,
    change:lap.maxSpeedKph-source.maxSpeedKph};
}
