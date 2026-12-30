import test from 'node:test';
import assert from 'node:assert/strict';
import oldCars from './fixtures/old-cars.json';
import type {VehicleProfile} from '../src/model/schema';
import {tracks} from '../src/data';
import {auditTrajectory,defaultLineSetup,simulateLap,sampleLapAtProgress,vehicleProfiles,MODEL_VERSION} from '../src/model';
import {PeriodicPath} from '../src/model/periodicCurve';
import {smoothCorridorLimit,trajectoryCurvatureAt,trajectoryCurvatureBounds} from '../src/model/trajectoryGeometry';

test('analytic cubic curvature bounds include all interior extrema, beyond endpoint-only bounds',()=>{
  const path=new PeriodicPath([[0,0],[45,0],[70,15],[55,45],[15,65],[-15,30]].map(([x,y])=>({x,y,elevationM:0})));
  let interiorExtremum=false;
  for(let segment=0;segment<6;segment++){
    const bounds=trajectoryCurvatureBounds(path,segment),endpoints=Math.max(Math.abs(trajectoryCurvatureAt(path,segment,0)),Math.abs(trajectoryCurvatureAt(path,segment,1)));
    interiorExtremum ||= Math.abs(bounds.envelope)>endpoints+1e-6;
    let sampledMin=Infinity,sampledMax=-Infinity;
    for(let j=0;j<=2048;j++){
      const k=trajectoryCurvatureAt(path,segment,j/2048);
      assert.ok(k>=bounds.minimum-1e-10&&k<=bounds.maximum+1e-10,`${segment}/${j}: ${k} outside ${JSON.stringify(bounds)}`);
      sampledMin=Math.min(sampledMin,k);sampledMax=Math.max(sampledMax,k);
    }
    assert.ok(sampledMin-bounds.minimum<1e-6&&bounds.maximum-sampledMax<1e-6);
  }
  assert.ok(interiorExtremum,'The fixture must exercise extrema between station endpoints.');
});

test('smooth physical corridor saturation stays bounded and has continuous slope and curvature at its joins',()=>{
  const low=-6,high=7,band=.4,h=1e-4;
  const f=(x:number)=>smoothCorridorLimit(x,low,high,band);
  let prior=low;
  for(let x=-9;x<=10;x+=.01){const y=f(x);assert.ok(y>=low-1e-12&&y<=high+1e-12);assert.ok(y>=prior-1e-12);prior=y;}
  for(const point of [low-band,low+band,high-band,high+band]){
    const leftSlope=(f(point)-f(point-h))/h,rightSlope=(f(point+h)-f(point))/h;
    const leftSecond=(f(point)-2*f(point-h)+f(point-2*h))/(h*h),rightSecond=(f(point+2*h)-2*f(point+h)+f(point))/(h*h);
    assert.ok(Math.abs(leftSlope-rightSlope)<1e-5);
    assert.ok(Math.abs(leftSecond-rightSecond)<.005);
  }
});

test('Sport Formula has a reproducible legacy reference while corrected dynamics follow the actual continuous trajectory',()=>{
  const track=tracks.find(t=>t.id==='indy-sport-historic')!,car=vehicleProfiles.find(v=>v.id==='aeroFormula')!,setup=defaultLineSetup('forward');
  const original={...oldCars.find(v=>v.id===car.id)!,name:car.name,description:'',assumptions:[]} as VehicleProfile;
  const old=simulateLap(track,original,setup,{curvatureMode:'legacy-fitted'});
  assert.ok(Math.abs(old.lapTimeS-95.08057834322972)<1e-7,'Historical comparison must preserve the old path and curvature model.');
  assert.equal(old.modelVersion,'point-mass-1.3.1');
  const lap=simulateLap(track,car,setup),dense=simulateLap(track,car,setup,{spacingM:.5});
  assert.equal(lap.modelVersion,MODEL_VERSION);assert.equal(lap.curvatureMethod,'trajectory');
  assert.ok(Math.abs(lap.lapTimeS-dense.lapTimeS)<.3,'The corrected path must converge under finer sampling rather than grow clipping curvature spikes.');
  const curve=new PeriodicPath(lap.samples);
  for(const progress of [.031245,.171171,.573451,.999991]){
    const location=progress*lap.samples.length,index=Math.floor(location),t=location-index,frame=sampleLapAtProgress(lap,progress);
    assert.ok(Math.abs(frame.curvature1pm-trajectoryCurvatureAt(curve,index,t))<1e-10);
    const geo=Math.atan(car.wheelbaseM!*frame.curvature1pm)*180/Math.PI;
    const c=Math.cos(frame.gradeRad);
    const demandG=(frame.speedMps*c)**2*frame.curvature1pm*Math.cos(frame.bankRad)/9.80665-c*Math.sin(frame.bankRad);
    assert.ok(Math.abs(frame.roadWheelDeg-geo-(car.understeerDegPerG??0)*demandG)<1e-10);
  }
  for(const solution of [lap,dense]){
    const audit=auditTrajectory(track,car,solution);
    assert.ok(audit.passed,JSON.stringify(audit));
    assert.ok(audit.minimumClearanceM>=.25);
    assert.ok(audit.maximumGripUsage<=1.002);
    assert.ok(audit.maximumForceViolationMps2<=.01);
    assert.equal(audit.sampleCount,solution.samples.length*5);
  }
});
