import test from 'node:test';
import assert from 'node:assert/strict';
import { tracks } from '../src/data';
import { defaultLineSetup, simulateLap, vehicleProfiles } from '../src/model';
import { vehicleForceState, vehicleGripUsage, type SegmentGeometry } from '../src/model/vehicleDynamics';
import type { VehicleProfile } from '../src/model/schema';

const road: SegmentGeometry = {curvature:0,grade:0,bank:0,verticalCurvature:0,brakeUtil:1,throttleUtil:1};
const tractionCar: VehicleProfile = {...vehicleProfiles[0],wheelPowerKw:800,maxDriveForceN:60000,
  downforceCoefficientAreaM2:0,staticFrontWeightFraction:.5,frontAeroFraction:.5,driveGripFraction:1};
const state=(car:VehicleProfile,point=road,speed=12)=>vehicleForceState(speed**2,point,car,car.frictionCoefficient,false);

test('CG height and drivetrain change driven-axle traction in the physical direction',()=>{
  const low={...tractionCar,cgHeightM:.2},high={...tractionCar,cgHeightM:.8};
  const fwdLow=state({...low,drivetrain:'FWD'}),fwdHigh=state({...high,drivetrain:'FWD'});
  const rwdLow=state({...low,drivetrain:'RWD'}),rwdHigh=state({...high,drivetrain:'RWD'});
  assert.ok(fwdHigh.propulsion<fwdLow.propulsion-.5,'A higher CG unloads a driven front axle.');
  assert.ok(rwdHigh.propulsion>rwdLow.propulsion+.5,'A higher CG loads a driven rear axle.');
  assert.ok(state({...high,drivetrain:'AWD'}).propulsion>rwdHigh.propulsion);
  assert.ok(state({...high,wheelbaseM:4,drivetrain:'FWD'}).propulsion>fwdHigh.propulsion,'A longer wheelbase reduces load transfer.');
  assert.ok(state({...low,staticFrontWeightFraction:.65,drivetrain:'FWD'}).propulsion>fwdLow.propulsion);
});

test('power, mass, drag, downforce, aero balance and braking have explicit force effects',()=>{
  const low=state({...tractionCar,wheelPowerKw:60},road,60),high=state({...tractionCar,wheelPowerKw:300},road,60);
  assert.ok(high.engineAccel>low.engineAccel*4.9);
  assert.ok(state({...tractionCar,massKg:tractionCar.massKg*1.3},road,60).engineAccel<state(tractionCar,road,60).engineAccel);
  assert.ok(state({...tractionCar,dragCoefficientAreaM2:2},road,60).resistance>state(tractionCar,road,60).resistance);
  const balanced={...tractionCar,downforceCoefficientAreaM2:3};
  assert.ok(state(balanced,road,60).lateralLimit>state(tractionCar,road,60).lateralLimit);
  assert.ok(state({...balanced,frontAeroFraction:.8},road,60).lateralLimit<state(balanced,road,60).lateralLimit,'An aero balance mismatch saturates one axle earlier.');
  assert.ok(state({...tractionCar,maxBrakeDecelMps2:3}).braking<state(tractionCar).braking);
  assert.ok(state({...tractionCar,frictionCoefficient:.8}).braking<state(tractionCar).braking);
});

test('acceleration and braking respect both axle friction circles while steering left or right',()=>{
  for(const drivetrain of ['FWD','RWD','AWD'] as const) for(const curvature of [-.012,.012]){
    const car={...tractionCar,drivetrain},f=state(car,{...road,curvature},24);
    assert.ok(vehicleGripUsage(f.propulsion,f,car,car.frictionCoefficient)<=1.00001);
    assert.ok(vehicleGripUsage(-f.braking,f,car,car.frictionCoefficient)<=1.00001);
    const mirrored=state(car,{...road,curvature:-curvature},24);
    assert.equal(f.propulsion,mirrored.propulsion);
    assert.equal(f.braking,mirrored.braking);
    assert.equal(f.lateral,-mirrored.lateral);
  }
});

test('vehicle power is independently rescored in the time-selected line fit at identical width and clearance',()=>{
  const car={...vehicleProfiles[2],maxDriveForceN:50000};
  const low=simulateLap(tracks[0],{...car,wheelPowerKw:105},defaultLineSetup(),{spacingM:4});
  const high=simulateLap(tracks[0],{...car,wheelPowerKw:330},defaultLineSetup(),{spacingM:4});
  assert.ok(high.lapTimeS<low.lapTimeS);
  // A finite set of line families can select the same shape at different powers.
  // Its scored times and cache entry must nevertheless reflect the changed car.
  assert.notStrictEqual(high.vehicleLineFit,low.vehicleLineFit);
  assert.ok(high.vehicleLineFit!.referenceLapTimeS<low.vehicleLineFit!.referenceLapTimeS);
  assert.ok(high.vehicleLineFit!.selectedLapTimeS<low.vehicleLineFit!.selectedLapTimeS);
  for(const lap of [low,high]){
    assert.equal(lap.vehicleLineFit?.candidateCount,10);
    assert.ok(lap.vehicleLineFit!.selectedLapTimeS<=lap.vehicleLineFit!.referenceLapTimeS);
    assert.ok(Math.abs(lap.vehicleLineFit!.selectedLapTimeS-lap.lapTimeS)<1e-8);
    assert.ok(lap.diagnostics.converged&&lap.diagnostics.maximumGripUsage<1.002);
    assert.ok(lap.diagnostics.minimumBoundaryClearanceM>=.25);
  }
  const edit=defaultLineSetup();edit.corners[tracks[0].corners[0].id]={apexShift:.1};
  const edited=simulateLap(tracks[0],{...car,wheelPowerKw:330},edit,{spacingM:4});
  assert.strictEqual(edited.vehicleLineFit,high.vehicleLineFit,'A manual line edit reuses the cached vehicle fit.');
  const frontDrive=simulateLap(tracks[0],{...car,wheelPowerKw:330,drivetrain:'FWD'},defaultLineSetup(),{spacingM:4});
  assert.ok(frontDrive.lapTimeS>high.lapTimeS+.1,'Changing only the driven axle changes traction-limited lap time.');
  assert.ok(frontDrive.diagnostics.converged&&frontDrive.diagnostics.maximumGripUsage<1.002);
});

test('legacy profiles without axle parameters remain supported',()=>{
  const legacy={...tractionCar};delete legacy.cgHeightM;delete legacy.staticFrontWeightFraction;delete legacy.frontAeroFraction;
  const f=state(legacy);
  assert.equal(f.usesAxleModel,false);
  assert.ok(f.propulsion>0&&f.braking>0&&Number.isFinite(f.maxAccel));
});
