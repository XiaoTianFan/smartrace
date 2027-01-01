import type {VehicleProfile} from './schema';
import {AIR_DENSITY} from './vehicleDynamics';

/** Representative dry qualifying conditions. Formula trim jointly scales
 * the reference lift and drag areas. The grip factor represents the tyre's
 * usable envelope on that circuit, not a measurement of asphalt friction. */
export type CircuitConditions={
  airDensityKgM3:number;
  formulaGrip:number;
  formulaAero:number;
};

/** Keep the user's garage configuration untouched. Scaling both areas by
 * rho/rho0 is exactly equivalent to changing density in the force equations.
 * Turbo power, wind, cooling and thermal derating are held fixed. */
export function inConditions(vehicle:VehicleProfile,conditions?:CircuitConditions):VehicleProfile {
  if(!conditions)return vehicle;
  const {airDensityKgM3,formulaGrip,formulaAero}=conditions;
  if(!(airDensityKgM3>=.8&&airDensityKgM3<=1.35&&formulaGrip>=.75&&formulaGrip<=1.1&&
       formulaAero>=.8&&formulaAero<=1.25))throw new Error('Invalid circuit conditions.');
  const formula=vehicle.id==='aeroFormula';
  const pressure=airDensityKgM3/AIR_DENSITY*(formula?formulaAero:1);
  return {...vehicle,
    frictionCoefficient:vehicle.frictionCoefficient*(formula?formulaGrip:1),
    dragCoefficientAreaM2:vehicle.dragCoefficientAreaM2*pressure,
    downforceCoefficientAreaM2:vehicle.downforceCoefficientAreaM2*pressure,
  };
}
