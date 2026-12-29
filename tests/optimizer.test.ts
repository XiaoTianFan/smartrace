import test from 'node:test';
import assert from 'node:assert/strict';
import {effectiveParameters, parameterRanges, simulateLap} from '../src/model/engine';
import {vehicleProfiles} from '../src/model/vehicles';
import {tracks} from '../src/data';
import {GEOMETRY_PARAMETERS, optimizeLineSetup, optimizationLapIsFeasible, optimizationResolutionIsStable, type OptimizationProgress} from '../src/model/optimizer';
import type {TrackDefinition} from '../src/model/schema';

function fixture(): TrackDefinition {
  const raw=Array.from({length:120},(_,i)=>{const a=i/120*2*Math.PI;return{x:104*Math.cos(a)+11*Math.cos(2*a),y:58*Math.sin(a)};});
  const ds=raw.map((p,i)=>Math.hypot(raw[(i+1)%raw.length].x-p.x,raw[(i+1)%raw.length].y-p.y));
  const lengthM=ds.reduce((a,b)=>a+b,0);let station=0;
  return {schemaVersion:1,id:'optimization-fixture',name:'Connected-corner optimization fixture',shortName:'Fixture',country:'Test',description:'An asymmetric closed loop.',
    canonicalDirection:'counterclockwise',lengthM,
    centerline:raw.map((p,i)=>{const sample={...p,u:station/lengthM,elevationM:0,widthLeftM:5.5,widthRightM:5,bankDeg:0};station+=ds[i];return sample;}),
    corners:[{id:'A',label:'A',startU:.85,apexU:0,endU:.14,handedness:'left'},
      {id:'B',label:'B',startU:.34,apexU:.50,endU:.66,handedness:'left'}],
    sources:[],quality:{geometry:'estimated',width:'estimated',elevation:'flat-assumption',banking:'flat-assumption'},modelNotes:[]};
}

test('bounded full-lap search is deterministic, preserves physical inputs, and retains gains on the denser grid',()=>{
  const track=fixture(),vehicle=vehicleProfiles[1],before=JSON.stringify({track,vehicle});
  const events:OptimizationProgress[]=[];
  const budgets={globalBudget:18,jointBudget:32,fineBudget:6,shortlistSize:3};
  const first=optimizeLineSetup(track,vehicle,'forward',{...budgets,onProgress:e=>events.push(e)});
  const second=optimizeLineSetup(track,vehicle,'forward',budgets);
  assert.deepEqual(first.optimized,second.optimized);
  assert.deepEqual(first.global,second.global);
  assert.deepEqual(first.statistics.byStage,second.statistics.byStage);
  assert.equal(JSON.stringify({track,vehicle}),before,'Optimization must not change vehicle grip, power, road geometry or the input objects.');
  assert.ok(first.global.lapTimeS<=first.reference.lapTimeS+1e-8);
  assert.ok(first.optimized.lapTimeS<=first.global.lapTimeS+1e-8);
  assert.ok(first.validation.optimized.lapTimeS<=first.validation.global.lapTimeS+.0001);
  assert.ok(first.validation.global.lapTimeS<=first.validation.reference.lapTimeS+.0001);
  assert.ok(first.statistics.byStage.global<=budgets.globalBudget);
  assert.ok(first.statistics.byStage.joint<=budgets.jointBudget);
  assert.ok(first.statistics.byStage.fine<=budgets.fineBudget);
  assert.equal(events.at(-1)?.stage,'complete');
  assert.equal(events.at(-1)?.bestLapTimeS,first.optimized.lapTimeS);
  const reproduced=simulateLap(track,vehicle,first.optimized.setup,{...first.settings.simulation,spacingM:first.settings.fineSpacingM});
  assert.equal(reproduced.lapTimeS,first.optimized.lapTimeS,'Stored objective must reproduce the whole periodic lap.');
  assert.ok(optimizationLapIsFeasible(reproduced));
  assert.ok(Math.abs(reproduced.sections.reduce((sum,section)=>sum+section.timeS,0)-first.optimized.lapTimeS)<1e-7);
  for(const point of [first.optimized.setup.global,...track.corners.map(c=>effectiveParameters(first.optimized.setup,c.id))]){
    assert.equal(point.brakeUtilization,1);assert.equal(point.throttleUtilization,1);
    for(const key of GEOMETRY_PARAMETERS){
      assert.ok(point[key]>=parameterRanges[key].min&&point[key]<=parameterRanges[key].max);
      assert.ok(Math.abs(point[key]*100-Math.round(point[key]*100))<1e-7);
    }
  }
  assert.equal(first.optimized.setup.gripScale,undefined);
  assert.equal(first.settings.simulation.marginM,.25);
  assert.ok(optimizationResolutionIsStable(first.optimized.lapTimeS,first.validation.optimized.lapTimeS));
});

test('zero search budget returns the verified reference and direction is preserved',()=>{
  const result=optimizeLineSetup(fixture(),vehicleProfiles[1],'reverse',{globalBudget:0,jointBudget:0,fineBudget:0});
  assert.deepEqual(result.optimized,result.reference);
  assert.equal(result.direction,'reverse');assert.equal(result.optimized.setup.direction,'reverse');
  assert.equal(result.statistics.stopReason,'no-validated-improvement');
  assert.equal(result.statistics.byStage.global+result.statistics.byStage.joint+result.statistics.byStage.fine,0);
  assert.equal(result.validation.retainedGainS,0);
});

test('additional production-resolution rejection cannot publish a faster but unvalidated trial',()=>{
  const result=optimizeLineSetup(fixture(),vehicleProfiles[1],'forward',{
    globalBudget:12,jointBudget:16,fineBudget:4,shortlistSize:2,
    validateCandidate:(_lap,stage)=>stage==='reference',
  });
  assert.deepEqual(result.optimized,result.reference);
  assert.ok(result.statistics.rejected>0);
  assert.throws(()=>optimizeLineSetup(fixture(),vehicleProfiles[1],'forward',{globalBudget:-1}),/budgets/);
  assert.throws(()=>optimizeLineSetup(fixture(),vehicleProfiles[1],'forward',{coarseSpacingM:.5,fineSpacingM:1}),/spacing/);
  assert.throws(()=>optimizeLineSetup(fixture(),vehicleProfiles[1],'forward',{simulation:{marginM:.1}}),/clearance/);
  assert.throws(()=>optimizeLineSetup(fixture(),vehicleProfiles[1],'forward',{simulation:{curvatureMode:'legacy-fitted'}}),/trajectory curvature/);
});

test('a failed dense-grid winner falls back to another improved joint candidate before the global seed',()=>{
  let denseJointChecks=0;
  const result=optimizeLineSetup(tracks[0],vehicleProfiles[1],'forward',{
    globalBudget:8,jointBudget:16,fineBudget:0,shortlistSize:4,
    validateCandidate:(lap,stage,spacingM)=>{
      if(stage==='validation'&&spacingM===.5&&Object.keys(lap.setup.corners).length){denseJointChecks++;return denseJointChecks>1;}
      return true;
    },
  });
  assert.ok(denseJointChecks>=2,'The validator must try another fine-ranked joint result after the first fails.');
  assert.ok(result.optimized.lapTimeS<result.global.lapTimeS-.0001,'A valid earlier joint improvement should survive a later rejected candidate.');
  assert.ok(result.validation.optimized.lapTimeS<=result.validation.global.lapTimeS+.0001);
});
