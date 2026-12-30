import { readFormat } from '../lib/interchange';
import type { VehicleConfiguration, VehicleParameters, VehicleProfile } from './schema';

export type NumericVehicleParameterKey = Exclude<keyof VehicleParameters, 'drivetrain'>;
export interface VehicleParameterDefinition {
  key: NumericVehicleParameterKey;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  group: 'Chassis' | 'Powertrain' | 'Tyres / brakes' | 'Aerodynamics';
  description: string;
}

export const vehicleParameterDefinitions: VehicleParameterDefinition[] = [
  {key:'massKg',label:'Mass',unit:'kg',min:200,max:3000,step:5,group:'Chassis',description:'Total running mass, including the driver and fuel.'},
  {key:'widthM',label:'Width',unit:'m',min:.8,max:2.6,step:.01,group:'Chassis',description:'Vehicle width reserves clearance from both road edges.'},
  {key:'wheelbaseM',label:'Wheelbase',unit:'m',min:1,max:4.5,step:.01,group:'Chassis',description:'Changes longitudinal load transfer and the geometric steering angle.'},
  {key:'cgHeightM',label:'CG height',unit:'m',min:.1,max:1.2,step:.01,group:'Chassis',description:'Higher centers of gravity transfer more normal load rearward under acceleration.'},
  {key:'staticFrontWeightFraction',label:'Front weight fraction',unit:'ratio',min:.25,max:.75,step:.01,group:'Chassis',description:'Fraction of static vehicle weight carried by the front axle on level ground.'},
  {key:'steeringRatio',label:'Steering ratio',unit:':1',min:5,max:30,step:.5,group:'Chassis',description:'Steering-wheel rotation per equivalent road-wheel rotation; changes the display angle, not tire grip.'},
  {key:'understeerDegPerG',label:'Understeer gradient',unit:'°/g',min:0,max:2,step:.05,group:'Chassis',description:'Adds front-wheel angle per g of lateral tyre demand. Zero gives geometric steering. It leaves the grip limit unchanged.'},
  {key:'wheelPowerKw',label:'Wheel power',unit:'kW',min:10,max:1500,step:5,group:'Powertrain',description:'Power at the driven wheels; high-speed propulsion is limited by power divided by speed.'},
  {key:'maxDriveForceN',label:'Drive-force limit',unit:'N',min:500,max:100000,step:100,group:'Powertrain',description:'Low-speed wheel-force limit, representing available wheel torque and gearing.'},
  {key:'maxSpeedKph',label:'Speed limiter',unit:'km/h',min:60,max:500,step:5,group:'Powertrain',description:'Hard gearing or electronic speed cap; drag and power may prevent reaching it.'},
  {key:'driveGripFraction',label:'Driven-axle utilization',unit:'ratio',min:.4,max:1,step:.01,group:'Powertrain',description:'Usable fraction of the driven axle’s remaining friction-circle capacity.'},
  {key:'frictionCoefficient',label:'Tyre friction',unit:'μ',min:.4,max:2.5,step:.01,group:'Tyres / brakes',description:'Dry friction at static load. Braking, propulsion and cornering share the same grip budget.'},
  {key:'tireLoadSensitivity',label:'Tyre load sensitivity',unit:'ratio',min:0,max:.5,step:.005,group:'Tyres / brakes',description:'Each additional car weight of downforce adds this fraction to the divisor of tyre friction.'},
  {key:'maxBrakeDecelMps2',label:'Brake-force limit',unit:'m/s²',min:2,max:60,step:.5,group:'Tyres / brakes',description:'Maximum wheel braking force divided by mass; tire grip may impose a lower limit.'},
  {key:'rollingResistanceCoefficient',label:'Rolling resistance',unit:'Crr',min:.003,max:.05,step:.001,group:'Tyres / brakes',description:'Rolling resistance scales with normal load and opposes motion.'},
  {key:'dragCoefficientAreaM2',label:'Drag area',unit:'CdA m²',min:.1,max:3,step:.01,group:'Aerodynamics',description:'Drag equals half air density × CdA × speed squared.'},
  {key:'downforceCoefficientAreaM2',label:'Downforce area',unit:'ClA m²',min:0,max:10,step:.05,group:'Aerodynamics',description:'Positive downforce adds speed-squared normal load; this setting is independent of drag area.'},
  {key:'frontAeroFraction',label:'Front aero fraction',unit:'ratio',min:.15,max:.85,step:.01,group:'Aerodynamics',description:'Fraction of downforce acting at the front axle; affects its remaining traction capacity.'},
  {key:'straightDragReduction',label:'Straight drag reduction',unit:'ratio',min:0,max:.6,step:.01,group:'Aerodynamics',description:'Fraction of drag area removed in straight mode. Set both reductions to zero for fixed wings.'},
  {key:'straightDownforceReduction',label:'Straight downforce loss',unit:'ratio',min:0,max:.7,step:.01,group:'Aerodynamics',description:'Fraction of downforce area removed in the same straight-mode windows.'},
];

const isRecord=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
function text(value:unknown,label:string,max=100):string {
  if(typeof value!=='string'||!value.trim()||value.length>max)throw new Error(`${label} is invalid.`);
  return value.trim();
}
function identifier(value:unknown,label:string):string {
  const result=text(value,label,100);
  if(!/^[a-zA-Z0-9_.:-]+$/.test(result)||['__proto__','prototype','constructor'].includes(result))throw new Error(`${label} is invalid.`);
  return result;
}

export function validateVehicleParameters(input:unknown):VehicleParameters {
  if(!isRecord(input))throw new Error('Vehicle parameters must be an object.');
  const result={} as VehicleParameters;
  // An intact v1 vehicle snapshot made before the physics update used purely geometric steering, fixed wings and constant mu.
  const added=['tireLoadSensitivity','straightDragReduction','straightDownforceReduction','understeerDegPerG'];
  const legacy=added.every(key=>!(key in input));
  for(const field of vehicleParameterDefinitions){
    const value=legacy&&added.includes(field.key)?0:input[field.key];
    if(typeof value!=='number'||!Number.isFinite(value)||value<field.min||value>field.max)throw new Error(`${field.label} must be between ${field.min} and ${field.max} ${field.unit}.`);
    result[field.key]=value;
  }
  if(!['FWD','RWD','AWD'].includes(String(input.drivetrain)))throw new Error('Drivetrain must be FWD, RWD or AWD.');
  result.drivetrain=input.drivetrain as VehicleParameters['drivetrain'];
  return result;
}

export function validateVehicleConfiguration(input:unknown,profiles?:readonly VehicleProfile[]):VehicleConfiguration {
  if(!isRecord(input)||readFormat(input.format)!=='smartrace-vehicle'||input.schemaVersion!==1)throw new Error('Expected a SmartRace vehicle configuration, version 1.');
  const baseVehicleId=identifier(input.baseVehicleId,'Base vehicle ID');
  if(profiles&&!profiles.some(profile=>profile.id===baseVehicleId))throw new Error('The configuration’s base vehicle profile is not installed.');
  const updatedAt=text(input.updatedAt,'Updated date',50);
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(updatedAt)||!Number.isFinite(Date.parse(updatedAt)))throw new Error('Updated date is invalid.');
  return {format:'smartrace-vehicle',schemaVersion:1,id:identifier(input.id,'Configuration ID'),name:text(input.name,'Configuration name',80),baseVehicleId,updatedAt,parameters:validateVehicleParameters(input.parameters)};
}

export function configurationFromVehicle(vehicle:VehicleProfile,name=vehicle.name,id?:string):VehicleConfiguration {
  const parameters=Object.fromEntries(vehicleParameterDefinitions.map(field=>[field.key,vehicle[field.key]??({wheelbaseM:2.7,steeringRatio:14,cgHeightM:.48,staticFrontWeightFraction:.5,frontAeroFraction:.5} as Partial<VehicleParameters>)[field.key]??0]));
  return validateVehicleConfiguration({format:'smartrace-vehicle',schemaVersion:1,id:id??`vehicle-${typeof crypto!=='undefined'&&'randomUUID'in crypto?crypto.randomUUID():Date.now().toString(36)}`,name,baseVehicleId:vehicle.id,updatedAt:new Date().toISOString(),parameters:{...parameters,drivetrain:vehicle.drivetrain}});
}

export function applyVehicleConfiguration(base:VehicleProfile,input:VehicleConfiguration):VehicleProfile {
  const configuration=validateVehicleConfiguration(input,[base]);
  const p=configuration.parameters;
  return {...base,...p,name:configuration.name,description:`Configured ${base.name} profile.`,assumptions:[
    `Configured ${p.massKg} kg vehicle with ${p.wheelPowerKw} kW at the wheels; ${p.drivetrain} drive.`,
    'Quasi-static driven-axle traction uses static weight distribution, longitudinal load transfer and aerodynamic balance; ideal brake-force distribution is assumed.',
    `Steering estimate uses ${p.wheelbaseM.toFixed(2)} m wheelbase and ${p.steeringRatio}:1 ratio with ${p.understeerDegPerG.toFixed(2)}°/g understeer.`,
  ]};
}
