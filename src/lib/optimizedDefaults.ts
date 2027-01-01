import catalogData from '../data/optimized-setups.json';
import previousSetups from '../data/previous-setups.json';
import {setupFingerprint} from '../model/optimizationCatalog';
import {applyVehicleConfiguration,defaultLineSetup,parameterRanges,vehicleProfiles} from '../model';
import type {CircuitStudySession,LineParameters,LineSetup,TrackDefinition,TravelDirection,VehicleConfiguration,VehicleProfile} from '../model';
import {OPTIMIZATION_CATALOG_FORMAT,OPTIMIZATION_MODEL_VERSION,trackOptimizationFingerprint,vehicleOptimizationFingerprint,type OptimizationCatalog,type OptimizationCatalogRecord} from '../model/optimizationCatalog';

const directions:TravelDirection[]=['forward','reverse'];
const keys=Object.keys(parameterRanges) as (keyof LineParameters)[];
const catalog=catalogData as unknown as import('./splineWire').RoutedCatalog;

/** A development checkout or authoring run already contains every record. */
export function prepareOptimizedTrack(trackId:string,retry=false) {
  return catalog.prepare?.(trackId,retry);
}

/** Compiled seeds apply only to the exact physical problem on which they were verified. */
export function optimizationRecordFor(track:TrackDefinition,vehicle:VehicleProfile,direction:TravelDirection,source:OptimizationCatalog=catalog):OptimizationCatalogRecord|undefined {
  if(source===catalog&&catalog.ready&&!catalog.ready(track.id))throw new Error('Load racing lines before starting '+track.id);
  if(source.format!==OPTIMIZATION_CATALOG_FORMAT||source.schemaVersion!==1||source.modelVersion!==OPTIMIZATION_MODEL_VERSION)return undefined;
  const trackFingerprint=trackOptimizationFingerprint(track),vehicleFingerprint=vehicleOptimizationFingerprint(vehicle);
  return source.records.find(record=>record.trackId===track.id&&record.vehicleId===vehicle.id&&record.direction===direction&&record.setup.direction===direction&&record.validation.passed&&record.validation.continuous?.passed&&record.trackFingerprint===trackFingerprint&&record.vehicleFingerprint===vehicleFingerprint);
}

export function optimizedSetupFor(track:TrackDefinition,vehicle:VehicleProfile,direction:TravelDirection,source:OptimizationCatalog=catalog):LineSetup {
  return structuredClone(optimizationRecordFor(track,vehicle,direction,source)?.setup??defaultLineSetup(direction));
}

/** Ignore explicit zero offsets and the omitted default grip multiplier, but preserve real edits. */
export function lineSetupsMatch(a:LineSetup,b:LineSetup):boolean {
  if(a.direction!==b.direction||Math.abs((a.gripScale??1)-(b.gripScale??1))>1e-10)return false;
  if(a.spline?.knots!==b.spline?.knots||a.spline?.direction!==b.spline?.direction||a.spline?.trackId!==b.spline?.trackId)return false;
  if(keys.some(key=>Math.abs(a.global[key]-b.global[key])>1e-10))return false;
  return [...new Set([...Object.keys(a.corners),...Object.keys(b.corners)])].every(id=>
    keys.every(key=>Math.abs((a.corners[id]?.[key]??0)-(b.corners[id]?.[key]??0))<1e-10));
}

export function configuredStudyVehicle(profile:VehicleProfile,configuration?:VehicleConfiguration|null):VehicleProfile {
  return configuration?applyVehicleConfiguration(profile,configuration):profile;
}

export function freshOptimizedStudy(track:TrackDefinition,profile:VehicleProfile,configuration?:VehicleConfiguration|null,source:OptimizationCatalog=catalog):CircuitStudySession {
  const vehicle=configuredStudyVehicle(profile,configuration);
  const forward=optimizedSetupFor(track,vehicle,'forward',source),reverse=optimizedSetupFor(track,vehicle,'reverse',source);
  return {schemaVersion:1,trackId:track.id,vehicleId:profile.id,...(configuration?{vehicleConfiguration:configuration}:{}),activeDirection:'forward',
    setupsByDirection:{forward:{base:forward,candidate:structuredClone(forward)},reverse:{base:reverse,candidate:structuredClone(reverse)}}};
}

/** Apply the current searched reference on every restore, including older local,
 * shared and imported studies. Candidates remain the user's exact working setup.
 * A custom physical problem without a matching record keeps its existing reference;
 * it must never be presented as having the stock car's validated optimum.
 */
export function normalizeStudyBaselines(session:CircuitStudySession,track:TrackDefinition,profile:VehicleProfile,source:OptimizationCatalog=catalog):CircuitStudySession {
  const vehicle=configuredStudyVehicle(profile,session.vehicleConfiguration);
  let changed=false;
  const setupsByDirection={...session.setupsByDirection};
  for(const direction of directions){
    const pair=setupsByDirection[direction],record=optimizationRecordFor(track,vehicle,direction,source);
    if(record&&(!lineSetupsMatch(pair.base,record.setup)||pair.base===pair.candidate||pair.base===record.setup)){
      setupsByDirection[direction]={...pair,base:structuredClone(record.setup)};changed=true;
    }
  }
  return changed?{...session,setupsByDirection}:session;
}

/** Reset only the active comparison reference. For unsearched custom physics,
 * the explicit fallback is the generic line reference, never a claimed optimum.
 */
export function resetStudyBaseline(session:CircuitStudySession,track:TrackDefinition,profile:VehicleProfile,source:OptimizationCatalog=catalog):CircuitStudySession {
  const direction=session.activeDirection,vehicle=configuredStudyVehicle(profile,session.vehicleConfiguration);
  const pair=session.setupsByDirection[direction];
  return {...session,setupsByDirection:{...session.setupsByDirection,[direction]:{
    ...pair,base:optimizedSetupFor(track,vehicle,direction,source),
  }}};
}

/** On an engine upgrade, replace an untouched local v1 candidate.
 * Shared/imported studies and edited candidates retain their line. */
export function migrateUntouchedCandidates(session:CircuitStudySession,track:TrackDefinition,profile:VehicleProfile,source:OptimizationCatalog=catalog):CircuitStudySession {
  const vehicle=configuredStudyVehicle(profile,session.vehicleConfiguration);
  let changed=false;
  const setupsByDirection={...session.setupsByDirection};
  for(const direction of directions){
    const pair=setupsByDirection[direction],record=optimizationRecordFor(track,vehicle,direction,source);
    const old=(previousSetups as Record<string,string>)[track.id+'/'+profile.id+'/'+direction];
    const untouched=lineSetupsMatch(pair.candidate,defaultLineSetup(direction))||
      (!!old && !pair.candidate.spline && setupFingerprint(pair.candidate)===old);
    if(record&&untouched&&!lineSetupsMatch(pair.candidate,record.setup)){
      setupsByDirection[direction]={...pair,candidate:structuredClone(record.setup)};changed=true;
    }
  }
  return changed?{...session,setupsByDirection}:session;
}

/** Every car/configuration switch gets its own comparison reference. Candidate
 * adoption remains limited to unedited defaults, preserving deliberate line edits.
 */
export function switchStudyVehicle(session:CircuitStudySession,track:TrackDefinition,previousProfile:VehicleProfile,nextProfile:VehicleProfile,configuration?:VehicleConfiguration|null,source:OptimizationCatalog=catalog):CircuitStudySession {
  // A prior vehicle switch can be waiting for its replay. React applies the
  // queued state before the new selection, even if the old car is still on
  // screen. Match any saved configuration to that intermediate profile.
  const activeProfile=previousProfile.id===session.vehicleId?previousProfile:
    vehicleProfiles.find(profile=>profile.id===session.vehicleId)??previousProfile;
  const previousVehicle=configuredStudyVehicle(activeProfile,session.vehicleConfiguration),nextVehicle=configuredStudyVehicle(nextProfile,configuration);
  const setupsByDirection={...session.setupsByDirection};
  for(const direction of directions){
    const pair=setupsByDirection[direction],nextRecord=optimizationRecordFor(track,nextVehicle,direction,source);
    const base=structuredClone(nextRecord?.setup??defaultLineSetup(direction));
    let candidate=pair.candidate;
    if(nextRecord){
      // An unsearched custom car keeps its starting line, which can come
      // from another stock profile. Only exact, verified defaults travel.
      const previous=optimizationRecordFor(track,previousVehicle,direction,source);
      const seeds=previous?[previous]:vehicleProfiles.map(profile=>optimizationRecordFor(track,profile,direction,source));
      if(lineSetupsMatch(candidate,defaultLineSetup(direction))||seeds.some(seed=>seed&&lineSetupsMatch(candidate,seed.setup))){
        candidate=structuredClone(nextRecord.setup);
      }
    }
    setupsByDirection[direction]={...pair,base,candidate};
  }
  return {...session,vehicleId:nextProfile.id,vehicleConfiguration:configuration||undefined,setupsByDirection};
}

/** Restore the searched corner offset while retaining any deliberate global adjustment. */
export function resetOptimizedCorner(setup:LineSetup,cornerId:string,track:TrackDefinition,vehicle:VehicleProfile,source:OptimizationCatalog=catalog):LineSetup {
  const seed=optimizedSetupFor(track,vehicle,setup.direction,source),corners={...setup.corners};
  if(seed.corners[cornerId])corners[cornerId]=structuredClone(seed.corners[cornerId]);else delete corners[cornerId];
  return {...setup,corners};
}
