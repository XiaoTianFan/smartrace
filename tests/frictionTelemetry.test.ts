import test from 'node:test';
import assert from 'node:assert/strict';
import { tracks } from '../src/data';
import { defaultLineSetup, frictionAtFrame, sampleLapAtProgress, sampleLapAtTime, simulateLap, vehicleProfiles } from '../src/model';
import { vehicleForceState, vehicleFrictionSnapshot, vehicleGripUsage, type SegmentGeometry } from '../src/model/vehicleDynamics';
import type { VehicleProfile } from '../src/model/schema';

const flat: SegmentGeometry={curvature:0,grade:0,bank:0,verticalCurvature:0,brakeUtil:1,throttleUtil:1};
const tractionCar:VehicleProfile={...vehicleProfiles[0],wheelPowerKw:800,maxDriveForceN:60000,
  downforceCoefficientAreaM2:0,staticFrontWeightFraction:.5,frontAeroFraction:.5,driveGripFraction:1};
const force=(car:VehicleProfile,road=flat,speed=20)=>vehicleForceState(speed**2,road,car,car.frictionCoefficient,false);

function near(actual:number,expected:number,tolerance=1e-10){assert.ok(Math.abs(actual-expected)<tolerance,`${actual} ≠ ${expected}`);}

test('friction telemetry shows the limiting driven axle without treating aggregate spare grip as spare driven grip',()=>{
  for(const drivetrain of ['FWD','RWD'] as const){
    const car={...tractionCar,drivetrain},f=force(car),snapshot=vehicleFrictionSnapshot(f.propulsion,f,car,car.frictionCoefficient);
    assert.equal(snapshot.model,'axle');
    assert.equal(snapshot.limitingAxle,drivetrain==='FWD'?'front':'rear');
    near(snapshot.utilization,vehicleGripUsage(f.propulsion,f,car,car.frictionCoefficient));
    assert.ok(snapshot.utilization>.99999 && snapshot.utilization<1.000001);
    assert.ok(snapshot.total.utilization<snapshot.utilization-.2);
    assert.equal(drivetrain==='FWD'?snapshot.rear!.longitudinal:snapshot.front!.longitudinal,0);
    near(snapshot.total.longitudinal,snapshot.tireLongitudinalMps2/snapshot.availableGripMps2);
  }
});

test('normalized demand preserves steering and braking signs with the exact axle allocation',()=>{
  for(const drivetrain of ['FWD','RWD','AWD'] as const)for(const curvature of [-.006,.006]){
    const car={...tractionCar,drivetrain},f=force(car,{...flat,curvature});
    for(const tireAccel of [f.propulsion,-f.braking]){
      const snapshot=vehicleFrictionSnapshot(tireAccel,f,car,car.frictionCoefficient);
      assert.equal(Math.sign(snapshot.total.longitudinal),Math.sign(tireAccel));
      assert.equal(Math.sign(snapshot.total.lateral),Math.sign(curvature));
      near(snapshot.utilization,Math.max(snapshot.front!.utilization,snapshot.rear!.utilization));
      for(const circle of [snapshot.total,snapshot.front!,snapshot.rear!]){
        near(Math.hypot(circle.longitudinal,circle.lateral),circle.utilization);
        assert.ok(circle.utilization<=1.00001);
      }
    }
  }
});

test('constant speed uphill still requires longitudinal tyre force and bank support changes lateral tyre demand',()=>{
  const uphill=force(tractionCar,{...flat,grade:.08},35);
  const requiredAtConstantSpeed=uphill.resistance+uphill.gravity;
  const snapshot=vehicleFrictionSnapshot(requiredAtConstantSpeed,uphill,tractionCar,tractionCar.frictionCoefficient);
  assert.ok(snapshot.tireLongitudinalMps2>0 && snapshot.total.longitudinal>0);
  near(snapshot.tireLongitudinalMps2-uphill.resistance-uphill.gravity,0);
  const banked=force(tractionCar,{...flat,curvature:.006,bank:.08},30);
  const bankedSnapshot=vehicleFrictionSnapshot(0,banked,tractionCar,tractionCar.frictionCoefficient);
  assert.ok(bankedSnapshot.tireLateralMps2<30**2*.006);
});

test('stored friction snapshots match grip diagnostics and remain segment-consistent in time and progress playback',()=>{
  for(const direction of ['forward','reverse'] as const){
    const lap=simulateLap(tracks[2],vehicleProfiles[2],defaultLineSetup(direction),{spacingM:4});
    assert.ok(lap.samples.some(p=>p.friction!.total.longitudinal<0));
    assert.ok(lap.samples.some(p=>p.friction!.total.longitudinal>0));
    assert.ok(lap.samples.some(p=>p.friction!.total.lateral<0));
    assert.ok(lap.samples.some(p=>p.friction!.total.lateral>0));
    for(const sample of lap.samples){
      const snapshot=sample.friction!;
      near(sample.gripUsage,snapshot.utilization);
      near(sample.availableGripMps2,snapshot.availableGripMps2);
      const driven=sample.throttlePct>0 ? sample.throttlePct : sample.brakePct;
      assert.ok(Number.isFinite(snapshot.total.longitudinal)&&Number.isFinite(snapshot.total.lateral)&&Number.isFinite(driven));
    }
    const sample=lap.samples[Math.floor(lap.samples.length*.37)];
    const timeFrame=sampleLapAtTime(lap,sample.timeS+sample.segmentTimeS*.42);
    const progressFrame=sampleLapAtProgress(lap,(sample.index+.42)/lap.samples.length);
    assert.equal(timeFrame.index,sample.index);
    assert.equal(progressFrame.index,sample.index);
    assert.strictEqual(frictionAtFrame(timeFrame),sample.friction);
    assert.strictEqual(frictionAtFrame(progressFrame),sample.friction);
  }
});

test('new aggregate profiles supply a total circle while old archived frames remain explicitly unavailable',()=>{
  const legacy={...tractionCar};delete legacy.cgHeightM;delete legacy.staticFrontWeightFraction;delete legacy.frontAeroFraction;
  const f=force(legacy),snapshot=vehicleFrictionSnapshot(f.propulsion,f,legacy,legacy.frictionCoefficient);
  assert.equal(snapshot.model,'aggregate');assert.equal(snapshot.limitingAxle,'total');
  assert.equal(snapshot.front,undefined);assert.equal(snapshot.rear,undefined);
  near(snapshot.utilization,snapshot.total.utilization);
  assert.equal(frictionAtFrame({}),null);
});
