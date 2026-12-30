import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import {wingOpening,straightWindows} from '../src/model/straightMode';
import {vehicleForceState,vehicleGripUsage,type SegmentGeometry} from '../src/model/vehicleDynamics';
import {rampBrakeOnsets} from '../src/model/brakeRamp';
import {packGuide,unpackGuide} from '../src/model/racingSpline';
import {auditTrajectory} from '../src/model/optimizationValidation';
import type {OptimizationCatalog} from '../src/model/optimizationCatalog';
import raw from '../src/data/optimized-setups.json';
import {defaultLineSetup,effectiveParameters,simulateLap} from '../src/model/engine';
import type {VehicleProfile} from '../src/model/schema';

const gp=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const flat:SegmentGeometry={grade:0,bank:0,curvature:0,verticalCurvature:0,brakeUtil:1,throttleUtil:1};
const at=(car:VehicleProfile,kph:number,wingFraction=0,curvature=0)=>
  vehicleForceState((kph/3.6)**2,{...flat,curvature,wingFraction},car,car.frictionCoefficient,false);

test('the Formula speed is power-limited well below the limiter on a flat straight',()=>{
  const v=330;
  const closed=at(gp,v),open=at(gp,v,1);
  assert.ok(closed.maxAccel<0 && open.maxAccel>0);
  assert.ok(open.resistance<closed.resistance);
  assert.ok(open.lateralLimit<closed.lateralLimit);
  assert.ok(open.effectiveMu>closed.effectiveMu&&open.effectiveMu<gp.frictionCoefficient);
  assert.ok(at(gp,350,1).maxAccel<0 && gp.maxSpeedKph>350);
  assert.ok(Math.abs(open.engineAccel*gp.massKg*v/3.6/1000-gp.wheelPowerKw)<1e-6);
  const fixed=vehicleProfiles.filter(v=>v!==gp);
  for(const car of fixed)assert.deepEqual(at(car,175),at(car,175,1));
  const constant=at({...gp,tireLoadSensitivity:undefined},260);
  assert.equal(constant.effectiveMu,gp.frictionCoefficient);
  assert.ok(constant.grip>at(gp,260).grip);
});

test('straight-line mode is periodic and the two Yas layouts have distinct schedules',()=>{
  for(const t of tracks)for(const direction of ['forward','reverse'] as const){
    const windows=straightWindows(t.id,direction);
    const L=t.lengthM,read=(s:number)=>wingOpening(t.id,direction,(s+L)%L,L);
    for(const [a,b] of windows){
      assert.ok(a>=0&&a<L&&b>=0&&b<L&&((b-a+L)%L)>100);
      assert.equal(read(a),0);
      assert.ok(Math.abs(read(a+7.5)-.5)<1e-8);
      assert.equal(read(a+30),1);
      assert.equal(read(b-10),.5);
      assert.equal(read(b),0);
    }
    assert.ok(Math.abs(read(L-.01)-read(.01))<.005);
  }
  assert.deepEqual(straightWindows('yas-marina-gp','forward'),[[1630,2410],[2775,3450]]);
  assert.deepEqual(straightWindows('yas-marina-gp-2009','forward'),[[1665,2520],[2875,3545]]);
  assert.equal(wingOpening('hockenheim-gp','forward',0,4574),0);
  assert.equal(wingOpening('spa-francorchamps-gp','forward',0,7004),1);
});

test('driven axle force roots retain the feasible side under lateral load',()=>{
  let tested=0;
  for(const car of vehicleProfiles)for(const drive of ['FWD','RWD'] as const){
    const v={...car,drivetrain:drive,maxDriveForceN:90_000,wheelPowerKw:2500};
    for(const speed of [45,88,161,250])for(const wing of [0,.53,1])for(const radius of [-208,-42,100,210,500,1e9]){
      const f=at(v,speed,wing,1/radius);
      if(Math.abs(f.lateral)>f.lateralLimit-.01)continue;
      for(const command of [-f.braking,f.propulsion]){
        const use=vehicleGripUsage(command,f,v,v.frictionCoefficient);
        assert.ok(Number.isFinite(use)&&use<=1.000001,car.id+' '+drive+' '+use);
      }
      tested++;
    }
  }
  assert.ok(tested>200);
});

test('finite brake application preserves the speed ceiling and commutes with a lap rotation',()=>{
  const raw=Array.from({length:260},(_,k)=>k<6?26:Math.min(48,26+(k<129?k-6:260-k)*.55));
  const steps=raw.map((_,k)=>({ds:1+.13*Math.sin(k*.4)}));
  const rotate=<T>(a:T[],i:number)=>a.slice(i).concat(a.slice(0,i));
  const a=raw.slice(),b=rotate(raw,141);
  const jerk=90;
  assert.ok(rampBrakeOnsets(steps,a,jerk)>.1);
  rampBrakeOnsets(rotate(steps,141),b,jerk);
  const c=rotate(b,b.length-141);
  const dt=a.map((v,i)=>2*steps[i].ds/(a[(i+1)%a.length]+v));
  const ax=a.map((v,i)=>(a[(i+1)%a.length]-v)/dt[i]);
  for(let i=0;i<raw.length;i++){
    const next=(i+1)%a.length;
    assert.ok(Math.abs(a[i]-c[i])<1e-8);
    assert.ok(a[i]<=raw[i] && a[i]>0);
    assert.ok(ax[next]-ax[i]>=-jerk*(dt[i]+dt[next])*.5-1e-7);
  }
});

test('the front-drive car resolves overlapping pedal limits on the Red Bull Ring gradient',()=>{
  const car=vehicleProfiles.find(v=>v.id==='momentumFWD')!;
  const track=tracks.find(t=>t.id==='red-bull-ring-gp')!;
  const {setup}=(raw as unknown as OptimizationCatalog).records.find(r=>
    r.trackId===track.id && r.vehicleId===car.id && r.direction==='forward')!;
  for(const trial of [{...car,massKg:car.massKg+20},{...car,dragCoefficientAreaM2:.76}]){
    for(const spacingM of [1,.5]){
      const lap=simulateLap(track,trial,setup,{spacingM,toleranceMps:1e-8});
      assert.ok(lap.diagnostics.converged && lap.diagnostics.iterations<45,JSON.stringify(lap.diagnostics));
      assert.ok(lap.diagnostics.maximumConstraintViolationMps2<1e-4);
      const audit=auditTrajectory(track,trial,lap,{spacingM});
      assert.ok(audit.passed,JSON.stringify(audit));
      const regular=simulateLap(track,trial,setup,{spacingM});
      assert.ok(regular.diagnostics.converged && Math.abs(regular.lapTimeS-lap.lapTimeS)<.002);
    }
  }
});

test('spline packets preserve signed offsets and reject wrong scales and malformed data',()=>{
  const controls=[-12.53,-9.99001,-5,-.002,0,1e-5,4.3267,7,12.33335];
  const g=packGuide('test','reverse',controls);
  assert.deepEqual(Array.from(unpackGuide(g,45)),controls);
  assert.throws(()=>unpackGuide(g,1000));
  assert.throws(()=>unpackGuide({...g,knots:g.knots.slice(1)}));
  assert.throws(()=>unpackGuide({...g,knots:' '.repeat(40)}));
  assert.throws(()=>packGuide('test','forward',[13.1]));
  const base=defaultLineSetup();
  base.corners.T1={turnInShift:1,exitShift:-1,apexWidth:1,straightBias:-2};
  const p=effectiveParameters(base,'T1');
  assert.deepEqual([p.turnInShift,p.exitShift,p.apexWidth,p.straightBias],[.3,-.3,1,-1]);
});
