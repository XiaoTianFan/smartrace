import type { VehicleProfile } from './schema';

/** Stable IDs preserve installed meshes, saved setups, replay links and sound profiles. */
export const DEFAULT_VEHICLE_ID = 'aeroFormula';

/** Dry qualifying representatives. Source distributions, assumptions, and validation in docs/pace. */
export const vehicleProfiles: VehicleProfile[] = [
  {
    id: 'touringRWD', name: 'GT · RWD', description: 'Front-engine GT3 with balance-of-performance restrictions and fixed wings.',
    massKg: 1430, widthM: 2.049, wheelPowerKw: 362, maxDriveForceN: 11700,
    maxBrakeDecelMps2: 23, frictionCoefficient: 1.54, tireLoadSensitivity:.105,
    dragCoefficientAreaM2: 1.16, downforceCoefficientAreaM2: 2.65,
    straightDragReduction:0, straightDownforceReduction:0,
    rollingResistanceCoefficient: 0.015, maxSpeedKph: 294, driveGripFraction: 0.97, drivetrain: 'RWD',
    wheelbaseM: 2.63, steeringRatio: 14, cgHeightM: .397, staticFrontWeightFraction: .495, frontAeroFraction: .452,
    assumptions: ['GT3 with driver and qualifying fuel. Mass draws on 2025 IMSA GTD BoP tables. Wheel power is an estimate after restrictions and driveline losses.',
      'The front-engine chassis uses a 2.63 m wheelbase. Fixed aero, CG, tyre and steering parameters are estimates.'],
  },
  {
    id: 'momentumFWD', name: 'Cup · FWD', description: 'Front-drive one-make cup hatchback on racing tyres.',
    massKg: 1130, widthM: 1.988, wheelPowerKw: 127, maxDriveForceN: 7500,
    maxBrakeDecelMps2: 16, frictionCoefficient: 1.25, tireLoadSensitivity:.105,
    dragCoefficientAreaM2: .78, downforceCoefficientAreaM2: .08,
    straightDragReduction:0, straightDownforceReduction:0,
    rollingResistanceCoefficient: .015, maxSpeedKph: 213, driveGripFraction: .97, drivetrain: 'FWD',
    wheelbaseM: 2.579, steeringRatio: 15, cgHeightM: .485, staticFrontWeightFraction: .624, frontAeroFraction: .53,
    assumptions: ['Fifth-generation Cup reference with the 2025–26 racing weight, driver included. The 200+ bhp rating translates to roughly 127 kW at the wheels with 15% driveline losses.',
      'The driven front tyres unload under power. The width includes the mirrors. CG, tyre grip, aero and steering ratio are estimates.'],
  },
  {
    id: 'aeroFormula', name: 'Formula · Aero', description: 'Ground-effect Formula car on a low-fuel qualifying lap with straight-line drag reduction.',
    massKg: 805, widthM: 2, wheelPowerKw: 630, maxDriveForceN: 13400,
    maxBrakeDecelMps2: 36, frictionCoefficient: 1.90, tireLoadSensitivity:.155,
    dragCoefficientAreaM2: 1.68, downforceCoefficientAreaM2: 6.8,
    straightDragReduction:.31, straightDownforceReduction:.30,
    rollingResistanceCoefficient: .014, maxSpeedKph: 360, driveGripFraction: .88, drivetrain: 'RWD',
    wheelbaseM: 3.6, steeringRatio: 12, understeerDegPerG:.20, cgHeightM: .302, staticFrontWeightFraction: .455, frontAeroFraction: .452,
    assumptions: ['Formula reference based on 2023–25 dry qualifying. Running mass includes the driver and a small fuel load. Wheel power includes effective hybrid assistance.',
      'Two wing states approximate straight-line deployment. The model omits slipstream, battery management and the different 2026 energy rules.'],
  },
];

export const vehicles = vehicleProfiles;
