import type { VehicleProfile } from './schema';

/** New sessions prefer the aero profile; explicit saved/shared vehicle choices remain independent. */
export const DEFAULT_VEHICLE_ID = 'aeroFormula';

/** Generic illustrative classes, deliberately not specifications of a licensed production model. */
export const vehicleProfiles: VehicleProfile[] = [
  {
    id: 'touringRWD', name: 'Touring · RWD', description: 'A balanced rear-drive touring car with moderate aero.',
    massKg: 1350, widthM: 1.95, wheelPowerKw: 265, maxDriveForceN: 8900,
    maxBrakeDecelMps2: 15.5, frictionCoefficient: 1.22,
    dragCoefficientAreaM2: 0.82, downforceCoefficientAreaM2: 0.95,
    rollingResistanceCoefficient: 0.015, maxSpeedKph: 285, driveGripFraction: 0.97, drivetrain: 'RWD',
    wheelbaseM: 2.75, steeringRatio: 14, cgHeightM: .52, staticFrontWeightFraction: .53, frontAeroFraction: .45,
    assumptions: ['Generic 1,350 kg touring car; 265 kW at the wheels.', 'Moderate downforce and dry performance tires; no modeled traction-control or gearshift interruptions.', 'Steering estimate assumes a generic 2.75 m wheelbase and 14:1 steering ratio.'],
  },
  {
    id: 'momentumFWD', name: 'Momentum · FWD', description: 'A light, low-power front-drive car that rewards retained speed.',
    massKg: 1080, widthM: 1.78, wheelPowerKw: 105, maxDriveForceN: 5200,
    maxBrakeDecelMps2: 12.8, frictionCoefficient: 1.08,
    dragCoefficientAreaM2: 0.67, downforceCoefficientAreaM2: 0,
    rollingResistanceCoefficient: 0.014, maxSpeedKph: 220, driveGripFraction: 0.97, drivetrain: 'FWD',
    wheelbaseM: 2.55, steeringRatio: 15, cgHeightM: .5, staticFrontWeightFraction: .61, frontAeroFraction: .55,
    assumptions: ['Generic 1,080 kg momentum car; 105 kW at the wheels.', 'Mechanical grip only, dry performance tires; front-drive traction responds to front-axle unloading and combined cornering demand.', 'Steering estimate assumes a generic 2.55 m wheelbase and 15:1 steering ratio.'],
  },
  {
    id: 'aeroFormula', name: 'Formula · Aero', description: 'A light formula car with substantial speed-dependent downforce.',
    massKg: 720, widthM: 1.9, wheelPowerKw: 330, maxDriveForceN: 12500,
    maxBrakeDecelMps2: 38, frictionCoefficient: 1.48,
    dragCoefficientAreaM2: 1.05, downforceCoefficientAreaM2: 3.0,
    rollingResistanceCoefficient: 0.016, maxSpeedKph: 310, driveGripFraction: 0.98, drivetrain: 'RWD',
    wheelbaseM: 3.1, steeringRatio: 12, cgHeightM: .3, staticFrontWeightFraction: .45, frontAeroFraction: .45,
    assumptions: ['Generic 720 kg formula car; 330 kW at the wheels; not a particular F1 ruleset.', 'Quadratic downforce and drag, dry racing tires, and a fixed aero coefficient; no ride-height/aero-stall model.', 'Steering estimate assumes a generic 3.10 m wheelbase and 12:1 steering ratio.'],
  },
];

export const vehicles = vehicleProfiles;
