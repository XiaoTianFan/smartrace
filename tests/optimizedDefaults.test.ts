import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {applyVehicleConfiguration,configurationFromVehicle,defaultLineSetup,vehicleProfiles,type LineSetup,type TravelDirection,type VehicleProfile} from '../src/model';
import {OPTIMIZATION_CATALOG_FORMAT,OPTIMIZATION_MODEL_VERSION,trackOptimizationFingerprint,vehicleOptimizationFingerprint,type OptimizationCatalog,type OptimizationCatalogRecord} from '../src/model/optimizationCatalog';
import {freshOptimizedStudy,lineSetupsMatch,migrateUntouchedCandidates,normalizeStudyBaselines,optimizationRecordFor,optimizedSetupFor,resetOptimizedCorner,resetStudyBaseline,switchStudyVehicle} from '../src/lib/optimizedDefaults';
import {exportPreset,importPreset,sessionFromHash,sessionToHash,validateSession} from '../src/lib/persistence';

const track=tracks[0],firstVehicle=vehicleProfiles[0],secondVehicle=vehicleProfiles[1],cornerId=track.corners[0].id;
function record(vehicle:VehicleProfile,direction:TravelDirection):OptimizationCatalogRecord {
  const setup=defaultLineSetup(direction),amount=vehicle===firstVehicle?.10:.20;
  setup.global.apexShift=direction==='forward'?amount:-amount;
  setup.corners[cornerId]={entryWidth:-.08,lineBias:.09};
  return {id:`${track.id}:${vehicle.id}:${direction}`,trackId:track.id,vehicleId:vehicle.id,direction,trackFingerprint:trackOptimizationFingerprint(track),vehicleFingerprint:vehicleOptimizationFingerprint(vehicle),setup,globalSetup:{...setup,corners:{}},legacyReferenceTimeS:100,referenceTimeS:110,globalTimeS:108,optimizedTimeS:105,
    validation:{passed:true,spacingM:.5,referenceTimeS:110,globalTimeS:108,optimizedTimeS:105,retainedGainS:5,resolutionDifferenceS:0,minimumClearanceM:.25,maximumGripUsage:1,maximumForceViolation:0,converged:true,continuous:{passed:true,minimumClearanceM:.25,maximumGripUsage:1,maximumForceViolationMps2:0,maximumCurvatureEnvelopeLeak1pm:0,minimumForwardProgressRatio:1,sampleCount:100}},
    search:{algorithmVersion:'test',requestedBudgets:{global:160,joint:600,fine:48},evaluations:10,globalEvaluations:3,jointEvaluations:3,fineEvaluations:2,validationEvaluations:2,rejected:0,elapsedMs:1,stopReason:'test'}};
}
function fixture():OptimizationCatalog {return {format:OPTIMIZATION_CATALOG_FORMAT,schemaVersion:1,modelVersion:OPTIMIZATION_MODEL_VERSION,optimizerVersion:'test',generatedAt:'2026-11-16T00:00:00Z',records:[record(firstVehicle,'forward'),record(firstVehicle,'reverse'),record(secondVehicle,'forward'),record(secondVehicle,'reverse')]};}

test('optimized seeds require matching model, verified physical track, and vehicle inputs',()=>{
  const catalog=fixture();
  assert.ok(optimizationRecordFor(track,firstVehicle,'forward',catalog));
  const renamed=configurationFromVehicle(firstVehicle,'My stock car');
  assert.ok(optimizationRecordFor(track,applyVehicleConfiguration(firstVehicle,renamed),'forward',catalog),'a name does not change physical identity');
  const changed={...firstVehicle,massKg:firstVehicle.massKg+5};
  assert.equal(optimizationRecordFor(track,changed,'forward',catalog),undefined);
  const elevated={...track,centerline:track.centerline.map((point,index)=>({...point,elevationM:point.elevationM+(index===0?1:0)}))};
  assert.equal(optimizationRecordFor(elevated,firstVehicle,'forward',catalog),undefined);
  assert.equal(optimizationRecordFor(track,firstVehicle,'forward',{...catalog,modelVersion:'old-model'}),undefined);
  const failed=fixture();failed.records[0].validation.passed=false;
  assert.equal(optimizationRecordFor(track,firstVehicle,'forward',failed),undefined);
});

test('fresh studies use independent copies of the searched result for candidate and baseline',()=>{
  const catalog=fixture(),session=freshOptimizedStudy(track,firstVehicle,null,catalog);
  assert.deepEqual(session.setupsByDirection.forward.base,catalog.records[0].setup);
  assert.deepEqual(session.setupsByDirection.reverse.base,catalog.records[1].setup);
  assert.notEqual(session.setupsByDirection.forward.base,session.setupsByDirection.forward.candidate);
  assert.notEqual(session.setupsByDirection.forward.base.global,session.setupsByDirection.forward.candidate.global);
  assert.notEqual(session.setupsByDirection.forward.base.corners[cornerId],session.setupsByDirection.forward.candidate.corners[cornerId]);
  assert.equal(session.setupsByDirection.forward.candidate.global.apexShift,.10);
  assert.equal(session.setupsByDirection.reverse.candidate.global.apexShift,-.10);
  session.setupsByDirection.forward.candidate.corners[cornerId].entryWidth=.4;
  assert.equal(catalog.records[0].setup.corners[cornerId].entryWidth,-.08,'a local edit must not mutate installed defaults');
  assert.equal(session.setupsByDirection.forward.base.corners[cornerId].entryWidth,-.08,'a candidate edit must not mutate its baseline');
  assert.equal(session.setupsByDirection.reverse.candidate.corners[cornerId].entryWidth,-.08);
});

test('legacy candidate migration remains independent of baseline normalization',()=>{
  const catalog=fixture(),session=freshOptimizedStudy(track,firstVehicle,null,{...catalog,records:[]});
  session.setupsByDirection.forward.candidate.corners[cornerId]={lineBias:0};
  session.setupsByDirection.forward.base.global.apexShift=-.2;
  session.setupsByDirection.reverse.candidate.corners[cornerId]={exitWidth:-.11};
  const next=migrateUntouchedCandidates(session,track,firstVehicle,catalog);
  assert.equal(next.setupsByDirection.forward.candidate.global.apexShift,.10);
  assert.equal(next.setupsByDirection.forward.base.global.apexShift,-.2);
  assert.equal(next.setupsByDirection.reverse.candidate,session.setupsByDirection.reverse.candidate,'edited direction retains exact setup object');
  assert.equal(session.setupsByDirection.forward.candidate.global.apexShift,.05,'migration is immutable');
  assert.equal(migrateUntouchedCandidates(next,track,firstVehicle,catalog),next,'already upgraded sessions are stable');
});

test('car and configuration switches update searched baselines while preserving manual candidates',()=>{
  const catalog=fixture(),session=freshOptimizedStudy(track,firstVehicle,null,catalog);
  session.setupsByDirection.forward.base.global.entryWidth=.55;
  session.setupsByDirection.reverse.candidate.global.exitWidth=.63;
  const next=switchStudyVehicle(session,track,firstVehicle,secondVehicle,null,catalog);
  assert.equal(next.vehicleId,secondVehicle.id);
  assert.equal(next.setupsByDirection.forward.candidate.global.apexShift,.20);
  assert.deepEqual(next.setupsByDirection.forward.base,catalog.records[2].setup);
  assert.deepEqual(next.setupsByDirection.reverse.base,catalog.records[3].setup);
  assert.notEqual(next.setupsByDirection.forward.base,next.setupsByDirection.forward.candidate);
  assert.equal(next.setupsByDirection.reverse.candidate,session.setupsByDirection.reverse.candidate);
  const modified=configurationFromVehicle(secondVehicle,'Custom');modified.parameters.massKg+=5;
  const custom=switchStudyVehicle(next,track,secondVehicle,secondVehicle,modified,catalog);
  assert.equal(custom.setupsByDirection.forward.candidate,next.setupsByDirection.forward.candidate,'configuring a car preserves its starting line');
  assert.equal(optimizationRecordFor(track,applyVehicleConfiguration(secondVehicle,modified),'forward',catalog),undefined);
  assert.deepEqual(custom.setupsByDirection.forward.base,defaultLineSetup('forward'),'unsearched physical inputs have an explicit generic reference');
  const renamed=configurationFromVehicle(secondVehicle,'Personal stock setup');
  const restored=switchStudyVehicle(custom,track,secondVehicle,secondVehicle,renamed,catalog);
  assert.deepEqual(restored.setupsByDirection.forward.base,catalog.records[2].setup,'renaming an otherwise stock configuration still selects its searched baseline');
});

test('car switches recognize stock lines through pending, configured and restored intermediate cars',()=>{
  const catalog=fixture(),displayed=vehicleProfiles[2],seed=record(displayed,'forward');
  seed.setup.global.apexShift=.30;
  catalog.records.push(seed);
  const initial=freshOptimizedStudy(track,displayed,null,catalog);
  const edit=initial.setupsByDirection.reverse.candidate;
  edit.global.exitWidth=.63;
  const saved=configurationFromVehicle(firstVehicle,'My stock car'),custom=structuredClone(saved);
  custom.parameters.massKg+=5;
  for(const preference of [undefined,saved,custom]){
    const pending=switchStudyVehicle(initial,track,displayed,firstVehicle,preference,catalog);
    // The picker still displays the initial car until the first replay resolves.
    for(const visible of [displayed,firstVehicle]){
      const result=switchStudyVehicle(pending,track,visible,secondVehicle,null,catalog);
      assert.deepEqual(result.setupsByDirection.forward.candidate,catalog.records[2].setup);
      assert.equal(result.setupsByDirection.reverse.candidate,edit);
    }
    const restored=validateSession(JSON.parse(JSON.stringify(pending)),tracks,vehicleProfiles);
    const result=switchStudyVehicle(restored,track,firstVehicle,secondVehicle,null,catalog);
    assert.deepEqual(result.setupsByDirection.forward.candidate,catalog.records[2].setup);
    assert.equal(result.setupsByDirection.reverse.candidate,restored.setupsByDirection.reverse.candidate);
  }
});

test('corner reset restores searched offsets while retaining global and other corner edits',()=>{
  const catalog=fixture(),setup=optimizedSetupFor(track,firstVehicle,'forward',catalog),other=track.corners[1].id;
  setup.global.entryWidth=.91;setup.corners[cornerId]={entryWidth:.05};setup.corners[other]={lineBias:.15};
  const reset=resetOptimizedCorner(setup,cornerId,track,firstVehicle,catalog);
  assert.equal(reset.global.entryWidth,.91);
  assert.deepEqual(reset.corners[cornerId],catalog.records[0].setup.corners[cornerId]);
  assert.equal(reset.corners[other],setup.corners[other]);
  assert.equal(setup.corners[cornerId].entryWidth,.05);
  assert.equal(resetOptimizedCorner(setup,cornerId,track,firstVehicle,{...catalog,records:[]}).corners[cornerId],undefined);
});

test('optimized study exports retain all searched settings and comparison semantics',()=>{
  const session=freshOptimizedStudy(track,firstVehicle,null,fixture());
  const imported=importPreset(exportPreset({id:'optimized-study',name:'Optimized',updatedAt:'2026-11-16T00:00:00Z',session}),tracks,vehicleProfiles).session;
  for(const direction of ['forward','reverse'] as const){
    assert.ok(lineSetupsMatch(imported.setupsByDirection[direction].candidate,session.setupsByDirection[direction].candidate));
    assert.ok(lineSetupsMatch(imported.setupsByDirection[direction].base,session.setupsByDirection[direction].base));
  }
  const changed:LineSetup={...defaultLineSetup(),gripScale:1.01};
  assert.equal(lineSetupsMatch(changed,defaultLineSetup()),false);
});

test('restoring old local, shared and imported studies normalizes both baselines without altering candidate edits',()=>{
  const catalog=fixture(),original=freshOptimizedStudy(track,firstVehicle,null,{...catalog,records:[]});
  original.activeDirection='reverse';
  original.setupsByDirection.forward.candidate.global.apexShift=.31;
  original.setupsByDirection.reverse.candidate.corners[cornerId]={exitWidth:-.17};
  original.setupsByDirection.reverse.base.global.entryWidth=.2;
  const persisted=validateSession(JSON.parse(JSON.stringify(original)),tracks,vehicleProfiles);
  const shared=sessionFromHash(sessionToHash(original),tracks,vehicleProfiles)!;
  const imported=importPreset(exportPreset({id:'older-preset',name:'Older study',updatedAt:'2026-11-16T00:00:00Z',session:original}),tracks,vehicleProfiles).session;
  for(const session of [persisted,shared,imported]){
    const next=normalizeStudyBaselines(session,track,firstVehicle,catalog);
    assert.equal(next.activeDirection,'reverse');
    assert.deepEqual(next.setupsByDirection.forward.base,catalog.records[0].setup);
    assert.deepEqual(next.setupsByDirection.reverse.base,catalog.records[1].setup);
    for(const direction of ['forward','reverse'] as const){
      assert.equal(next.setupsByDirection[direction].candidate,session.setupsByDirection[direction].candidate);
    }
    assert.equal(normalizeStudyBaselines(next,track,firstVehicle,catalog),next,'normalization is idempotent');
    assert.equal(session.setupsByDirection.reverse.base.global.entryWidth,.2,'the incoming study is not mutated');
  }
  const future=fixture();future.records[0].setup.global.apexShift=.12;
  const upgraded=normalizeStudyBaselines(normalizeStudyBaselines(persisted,track,firstVehicle,catalog),track,firstVehicle,future);
  assert.equal(upgraded.setupsByDirection.forward.base.global.apexShift,.12,'later searched results replace old defaults without a one-time migration flag');
  assert.equal(upgraded.setupsByDirection.forward.candidate.global.apexShift,.31);
});

test('reset baseline restores the active direction optimum independently of candidate and other direction',()=>{
  const catalog=fixture();
  for(const direction of ['forward','reverse'] as const){
    const session=freshOptimizedStudy(track,firstVehicle,null,catalog),other=direction==='forward'?'reverse':'forward';
    session.activeDirection=direction;
    session.setupsByDirection[direction].base.global.apexShift=.33;
    session.setupsByDirection[direction].candidate.global.entryWidth=.52;
    session.setupsByDirection[other].base.global.apexShift=.22;
    const next=resetStudyBaseline(session,track,firstVehicle,catalog);
    const expected=optimizationRecordFor(track,firstVehicle,direction,catalog)!.setup;
    assert.deepEqual(next.setupsByDirection[direction].base,expected);
    assert.equal(next.setupsByDirection[direction].candidate,session.setupsByDirection[direction].candidate);
    assert.equal(next.setupsByDirection[other],session.setupsByDirection[other]);
    assert.notEqual(next.setupsByDirection[direction].base,expected);
    assert.equal(session.setupsByDirection[direction].base.global.apexShift,.33);
  }
});

test('unsearched custom physics never inherits a validated stock baseline by identity alone',()=>{
  const catalog=fixture(),custom=configurationFromVehicle(firstVehicle,'Altered mass');custom.parameters.massKg+=5;
  const session=freshOptimizedStudy(track,firstVehicle,custom,catalog);
  assert.deepEqual(session.setupsByDirection.forward.base,defaultLineSetup('forward'));
  assert.notEqual(session.setupsByDirection.forward.base,session.setupsByDirection.forward.candidate);
  session.setupsByDirection.forward.base.global.apexShift=.25;
  assert.equal(normalizeStudyBaselines(session,track,firstVehicle,catalog),session,'an existing custom comparison is not labeled or replaced as an exact stock search');
  assert.deepEqual(resetStudyBaseline(session,track,firstVehicle,catalog).setupsByDirection.forward.base,defaultLineSetup('forward'));
  const elevated={...track,centerline:track.centerline.map((point,index)=>({...point,elevationM:point.elevationM+(index===0?1:0)}))};
  const stock=freshOptimizedStudy(track,firstVehicle,null,catalog);
  assert.equal(normalizeStudyBaselines(stock,elevated,firstVehicle,catalog),stock,'changed elevation invalidates the old searched reference');
});

test('all 222 installed track, stock car and direction combinations use their exact searched baseline',()=>{
  let checked=0;
  for(const installedTrack of tracks)for(const vehicle of vehicleProfiles){
    const session=freshOptimizedStudy(installedTrack,vehicle);
    for(const direction of ['forward','reverse'] as const){
      const expected=optimizationRecordFor(installedTrack,vehicle,direction);
      assert.ok(expected,`${installedTrack.id}/${vehicle.id}/${direction} must have a current search`);
      const pair=session.setupsByDirection[direction];
      assert.deepEqual(pair.base,expected.setup);
      assert.deepEqual(pair.candidate,expected.setup);
      assert.notEqual(pair.base,pair.candidate);
      assert.notEqual(pair.base,expected.setup);
      const restored=resetStudyBaseline({...session,activeDirection:direction,setupsByDirection:{...session.setupsByDirection,[direction]:{...pair,base:defaultLineSetup(direction)}}},installedTrack,vehicle);
      assert.deepEqual(restored.setupsByDirection[direction].base,expected.setup);
      checked++;
    }
  }
  assert.equal(checked,222);
});

test('a stock draft keeps its exact line across a JSON round trip, while a steering change drops eligibility',()=>{
  for(const vehicle of vehicleProfiles){
    const saved=JSON.parse(JSON.stringify(configurationFromVehicle(vehicle,'Dry qualifying')));
    const loaded=applyVehicleConfiguration(vehicle,saved);
    assert.equal(vehicleOptimizationFingerprint(loaded),vehicleOptimizationFingerprint(vehicle));
    for(const dir of ['forward','reverse'] as const){
      const record=optimizationRecordFor(track,vehicle,dir)!;
      assert.ok(record);
      assert.equal(optimizationRecordFor(track,loaded,dir),record);
      const altered={...loaded,understeerDegPerG:(loaded.understeerDegPerG??0)+.05};
      assert.equal(optimizationRecordFor(track,altered,dir),undefined);
    }
  }
});
