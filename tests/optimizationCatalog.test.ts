import test from 'node:test';
import assert from 'node:assert/strict';
import catalogData from '../src/data/optimized-setups.json';
import {tracks} from '../src/data/index';
import {vehicleProfiles} from '../src/model/vehicles';
import {MODEL_VERSION,simulateLap} from '../src/model/engine';
import {LINE_OPTIMIZER_VERSION,OPTIMIZER_DEFAULT_BUDGETS,optimizationLapIsFeasible,optimizationResolutionIsStable} from '../src/model/optimizer';
import {OPTIMIZATION_MODEL_VERSION,trackOptimizationFingerprint,vehicleOptimizationFingerprint,type OptimizationCatalog} from '../src/model/optimizationCatalog';

const catalog=catalogData as unknown as OptimizationCatalog;

test('every registered track, default car and direction has a current independently validated search record',()=>{
  assert.equal(catalog.modelVersion,MODEL_VERSION);assert.equal(OPTIMIZATION_MODEL_VERSION,MODEL_VERSION);
  assert.equal(catalog.optimizerVersion,LINE_OPTIMIZER_VERSION);
  const expected=tracks.flatMap(t=>vehicleProfiles.flatMap(v=>['forward','reverse'].map(d=>`${t.id}/${v.id}/${d}`)));
  assert.deepEqual(catalog.records.map(r=>r.id).sort(),expected.sort());
  for(const r of catalog.records){
    assert.equal(r.id,`${r.trackId}/${r.vehicleId}/${r.direction}`,'Coverage keys must identify the exact track/car/direction being validated.');
    const track=tracks.find(t=>t.id===r.trackId)!,vehicle=vehicleProfiles.find(v=>v.id===r.vehicleId)!;
    assert.equal(r.trackFingerprint,trackOptimizationFingerprint(track));assert.equal(r.vehicleFingerprint,vehicleOptimizationFingerprint(vehicle));
    assert.equal(r.setup.direction,r.direction);assert.equal(r.globalSetup.direction,r.direction);
    assert.equal(r.validation.passed,true);assert.equal(r.validation.continuous.passed,true);
    assert.ok(r.optimizedTimeS<=r.globalTimeS+.0001);assert.ok(r.globalTimeS<=r.referenceTimeS+.0001);
    assert.ok(r.validation.optimizedTimeS<=r.validation.globalTimeS+.0001);
    assert.ok(r.validation.globalTimeS<=r.validation.referenceTimeS+.0001);
    assert.ok(optimizationResolutionIsStable(r.optimizedTimeS,r.validation.optimizedTimeS));
    assert.equal(r.setup.gripScale??1,1);assert.equal(r.setup.global.brakeUtilization,1);assert.equal(r.setup.global.throttleUtilization,1);
    for(const local of Object.values(r.setup.corners)){assert.equal(local.brakeUtilization??0,0);assert.equal(local.throttleUtilization??0,0);}
    for(const stage of ['global','joint','fine'] as const)assert.ok(r.search.requestedBudgets[stage]>=OPTIMIZER_DEFAULT_BUDGETS[stage]);
  }
});

test('all published optimized lap times reproduce with the actual app solver and retain force/clearance feasibility',()=>{
  assert.ok(catalog.records.length>0,'Generate the catalog before the integration test.');
  for(const record of catalog.records){
    const track=tracks.find(t=>t.id===record.trackId)!,vehicle=vehicleProfiles.find(v=>v.id===record.vehicleId)!;
    const lap=simulateLap(track,vehicle,record.setup);
    assert.ok(Math.abs(lap.lapTimeS-record.optimizedTimeS)<1e-7,`${record.id}: published time does not reproduce`);
    assert.ok(optimizationLapIsFeasible(lap),`${record.id}: current trajectory is infeasible`);
    assert.equal(lap.curvatureMethod,'trajectory');
  }
});

test('optimization fingerprints invalidate changed road geometry, altitude, and vehicle physical parameters',()=>{
  const track=tracks[0],car=vehicleProfiles[0];
  assert.equal(trackOptimizationFingerprint(structuredClone(track)),trackOptimizationFingerprint(track));
  assert.equal(vehicleOptimizationFingerprint({...car,name:'Renamed profile'}),vehicleOptimizationFingerprint(car));
  const shifted=structuredClone(track);shifted.centerline[2].x+=.01;
  assert.notEqual(trackOptimizationFingerprint(shifted),trackOptimizationFingerprint(track));
  const elevated=structuredClone(track);elevated.centerline[2].elevationM+=1;
  assert.notEqual(trackOptimizationFingerprint(elevated),trackOptimizationFingerprint(track));
  assert.notEqual(vehicleOptimizationFingerprint({...car,wheelPowerKw:car.wheelPowerKw+1}),vehicleOptimizationFingerprint(car));
});
