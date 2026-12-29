import {v1ElevationCacheTag} from '../lib/interchange';
import type {LineSetup, TrackDefinition, TravelDirection, VehicleProfile} from './schema';
import type {TrajectoryAudit} from './optimizationValidation';

export const OPTIMIZATION_MODEL_VERSION = 'point-mass-1.4.1';
export const OPTIMIZATION_CATALOG_FORMAT = 'smartrace-optimized-setups';

export interface OptimizationCatalogRecord {
  id:string;
  trackId:string;
  vehicleId:string;
  direction:TravelDirection;
  trackFingerprint:string;
  vehicleFingerprint:string;
  setup:LineSetup;
  globalSetup:LineSetup;
  /** Prior filtered-curvature model comparator. Only the original Indianapolis cases were historical app benchmarks. */
  legacyReferenceTimeS:number;
  /** All three current-stage times use identical vehicle, road, and dynamics at 1 m. */
  referenceTimeS:number;
  globalTimeS:number;
  optimizedTimeS:number;
  validation:{
    passed:boolean;
    spacingM:number;
    referenceTimeS:number;
    globalTimeS:number;
    optimizedTimeS:number;
    retainedGainS:number;
    resolutionDifferenceS:number;
    minimumClearanceM:number;
    maximumGripUsage:number;
    maximumForceViolation:number;
    converged:boolean;
    continuous:TrajectoryAudit;
  };
  search:{
    algorithmVersion:string;
    requestedBudgets:{global:number;joint:number;fine:number};
    evaluations:number;
    globalEvaluations:number;
    jointEvaluations:number;
    fineEvaluations:number;
    validationEvaluations:number;
    rejected:number;
    elapsedMs:number;
    stopReason:string;
  };
}

export interface OptimizationCatalog {
  format:typeof OPTIMIZATION_CATALOG_FORMAT;
  schemaVersion:1;
  modelVersion:string;
  optimizerVersion:string;
  generatedAt:string;
  records:OptimizationCatalogRecord[];
}

function canonical(value:unknown):string {
  if(Array.isArray(value))return `[${value.map(canonical).join(',')}]`;
  if(value!==null&&typeof value==='object')return `{${Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>`${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  return JSON.stringify(value)??'null';
}

/** Deterministic content identity for cache invalidation, not an authentication signature. */
function fingerprint(value:unknown):string {
  const input=canonical(value);let a=0x811c9dc5,b=0x9e3779b9;
  for(let i=0;i<input.length;i++){const c=input.charCodeAt(i);a=Math.imul(a^c,0x01000193);b=Math.imul(b^(c+i),0x85ebca6b);}
  return `content-${(a>>>0).toString(16).padStart(8,'0')}${(b>>>0).toString(16).padStart(8,'0')}`;
}
const trackCache=new WeakMap<TrackDefinition,string>();
const vehicleCache=new WeakMap<VehicleProfile,string>();

export function trackOptimizationFingerprint(track:TrackDefinition):string {
  const cached=trackCache.get(track);if(cached)return cached;
  const profile=track.elevationProfile;
  const elevationProfile=profile && {...profile,format:v1ElevationCacheTag(profile.format)};
  const result=fingerprint({id:track.id,lengthM:track.lengthM,canonicalDirection:track.canonicalDirection,
    centerline:track.centerline,corners:track.corners.map(({id,startU,apexU,endU,handedness,linkedGroup})=>({id,startU,apexU,endU,handedness,linkedGroup})),elevationProfile});
  trackCache.set(track,result);return result;
}

export function vehicleOptimizationFingerprint(vehicle:VehicleProfile):string {
  const cached=vehicleCache.get(vehicle);if(cached)return cached;
  const {name:_name,description:_description,assumptions:_assumptions,...parameters}=vehicle;
  const result=fingerprint(parameters);vehicleCache.set(vehicle,result);return result;
}
