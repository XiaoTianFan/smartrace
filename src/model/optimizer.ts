import {buildTrackGeometry, defaultLineSetup, effectiveParameters, parameterRanges, simulateLap} from './engine';
import type {LapDiagnostics, LapResult, LineParameters, LineSetup, SimulationOptions, TrackDefinition, TravelDirection, VehicleProfile} from './schema';

/** These budgets count full simulation passes. Sparse QP and nonlinear
 * iterations are recorded separately, never as browser lap evaluations. */
export const LINE_OPTIMIZER_VERSION = 'quintic-collocation-2.1';
export const OPTIMIZER_DEFAULT_BUDGETS = Object.freeze({global:8,joint:6,fine:48});
const CONTROL_SEARCH_VERSION='coupled-controls-2';
const CONTROL_BUDGETS=Object.freeze({global:160,joint:600,fine:48});
export const GEOMETRY_PARAMETERS = ['apexShift','entryWidth','exitWidth','lineBias','apexWidth','turnInShift','exitShift','straightBias'] as const;
type GeometryParameter = typeof GEOMETRY_PARAMETERS[number];
export type OptimizationStage = 'reference' | 'global' | 'joint' | 'fine' | 'validation' | 'complete';
type BudgetStage = 'global' | 'joint' | 'fine' | 'validation';

export interface OptimizationLapSummary {
  setup: LineSetup;
  lapTimeS: number;
  pathLengthM: number;
  meanSpeedKph: number;
  diagnostics: LapDiagnostics;
}
export interface OptimizationProgress {
  stage: OptimizationStage;
  evaluations: number;
  spacingM: number;
  bestLapTimeS: number;
  improvementS: number;
}
export interface OptimizationSettings {
  globalBudget: number;
  jointBudget: number;
  fineBudget: number;
  shortlistSize: number;
  coarseSpacingM: number;
  fineSpacingM: number;
  validationSpacingM: number;
  sequenceOffset: number;
  simulation: Omit<SimulationOptions, 'spacingM'>;
}
export interface OptimizationOptions extends Partial<Omit<OptimizationSettings, 'simulation'>> {
  simulation?: Omit<SimulationOptions, 'spacingM'>;
  onProgress?: (event: OptimizationProgress) => void;
  /** Additional deterministic checks, e.g. continuous corridor checks, at production resolution. */
  validateCandidate?: (lap: LapResult, stage: OptimizationStage, spacingM: number) => boolean;
}
export interface LineOptimizationResult {
  algorithmVersion: typeof LINE_OPTIMIZER_VERSION | typeof CONTROL_SEARCH_VERSION;
  spatial?:SpatialSearch;
  trackId: string;
  vehicleId: string;
  direction: TravelDirection;
  reference: OptimizationLapSummary;
  global: OptimizationLapSummary;
  optimized: OptimizationLapSummary;
  validation: {
    spacingM: number;
    reference: OptimizationLapSummary;
    global: OptimizationLapSummary;
    optimized: OptimizationLapSummary;
    retainedGainS: number;
  };
  statistics: {
    evaluations: number;
    cacheHits: number;
    rejected: number;
    byStage: Record<BudgetStage, number>;
    elapsedMs: number;
    stopReason: 'scheduled-search-complete' | 'evaluation-budget-reached' | 'no-validated-improvement';
  };
  history: OptimizationProgress[];
  settings: OptimizationSettings;
}

export interface SpatialSearch {
  authoringId:string;
  knots:number;
  stepM:number;
  collocation:number;
  paddingM:number;
  warmIterations:number;
  warmTimeS:number|null;
  contenders:{regularization:number;sideWeight:number;iterations:number;evaluations:number;collocationTimeS:number;timeS:number|null}[];
  guidance:{kind:'observed'|'inferred';laps:number;lengthM:number;windows:number};
  fastest?:{setup:LineSetup;lapTimeS:number;validationTimeS:number;minimumClearanceM:number};
  penaltyS:number;
  source:string;
}

const EPSILON_S = .0001;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const copy = (setup: LineSetup): LineSetup => structuredClone(setup);
const quantize = (key: GeometryParameter, value: number) => {
  const range = parameterRanges[key];
  return Number(clamp(Math.round(value / range.step) * range.step, range.min, range.max).toFixed(6));
};
const coordinate = (key: GeometryParameter, unit: number) => {
  const {min, max} = parameterRanges[key];
  return quantize(key, min + unit * (max - min));
};
const valueAt = (setup: LineSetup, id: string | null, key: GeometryParameter) => id ? effectiveParameters(setup, id)[key] : setup.global[key];
function change(setup: LineSetup, id: string | null, key: GeometryParameter, value: number): LineSetup {
  const next = copy(setup), result = quantize(key, value);
  if (id === null) next.global[key] = result;
  else {
    const difference = Number((result - next.global[key]).toFixed(6));
    next.corners[id] = {...next.corners[id], [key]: difference};
    if (Math.abs(difference) < 1e-8) delete next.corners[id][key];
    if (!Object.keys(next.corners[id]).length) delete next.corners[id];
  }
  return next;
}
function setupKey(setup: LineSetup, cornerIds: string[]): string {
  return [GEOMETRY_PARAMETERS.map(key => setup.global[key]),
    cornerIds.map(id => {const p = effectiveParameters(setup, id);return GEOMETRY_PARAMETERS.map(key => p[key]);})].flat(2).join(',');
}
function halton(index: number, base: number): number {
  let result = 0, fraction = 1;
  while (index > 0) {fraction /= base;result += fraction * (index % base);index = Math.floor(index / base);}
  return result;
}
export function summary(lap: LapResult): OptimizationLapSummary {
  return {setup:copy(lap.setup),lapTimeS:lap.lapTimeS,pathLengthM:lap.pathLengthM,
    meanSpeedKph:lap.meanSpeedKph,diagnostics:{...lap.diagnostics}};
}

/** Diagnostics are checked at every resolution; denser validation is required for final selection. */
export function optimizationLapIsFeasible(lap: LapResult, marginM = .25): boolean {
  const d = lap.diagnostics;
  return Number.isFinite(lap.lapTimeS) && lap.lapTimeS > 0 && Number.isFinite(lap.pathLengthM)
    && d.converged && d.maximumConstraintViolationMps2 <= .0001
    && d.maximumGripUsage <= 1.0005 && d.minimumBoundaryClearanceM >= marginM - .00001
    && lap.samples.every(p => Number.isFinite(p.speedMps) && p.speedMps > .1
      && Number.isFinite(p.segmentLengthM) && p.segmentLengthM > 0
      && Number.isFinite(p.segmentTimeS) && p.segmentTimeS > 0);
}

/** A numerical-resolution gate in addition to retaining the measured improvement. */
export function optimizationResolutionIsStable(fineTimeS:number,denseTimeS:number):boolean {
  return Number.isFinite(fineTimeS)&&Number.isFinite(denseTimeS)
    && Math.abs(fineTimeS-denseTimeS)<=Math.max(.3,fineTimeS*.005);
}

function resolvedSettings(options: OptimizationOptions): OptimizationSettings {
  const integer = (value: number | undefined, fallback: number, minimum: number, maximum: number) => {
    if (value !== undefined && (!Number.isFinite(value) || !Number.isInteger(value) || value < minimum || value > maximum)) throw new Error('Optimization budgets and sequence offset must be bounded integers.');
    return value ?? fallback;
  };
  const result: OptimizationSettings = {
    globalBudget:integer(options.globalBudget,CONTROL_BUDGETS.global,0,100000),
    jointBudget:integer(options.jointBudget,CONTROL_BUDGETS.joint,0,100000),
    fineBudget:integer(options.fineBudget,CONTROL_BUDGETS.fine,0,100000),
    shortlistSize:integer(options.shortlistSize,8,1,64),
    coarseSpacingM:options.coarseSpacingM ?? 4,
    fineSpacingM:options.fineSpacingM ?? 1,
    validationSpacingM:options.validationSpacingM ?? .5,
    sequenceOffset:integer(options.sequenceOffset,0,0,1000000),
    simulation:{marginM:.25,maxIterations:90,toleranceMps:.00005,curvatureMode:'trajectory',...options.simulation},
  };
  if (![result.coarseSpacingM,result.fineSpacingM,result.validationSpacingM].every(n=>Number.isFinite(n)&&n>=.5&&n<=12)
    || result.coarseSpacingM < result.fineSpacingM || result.fineSpacingM < result.validationSpacingM) throw new Error('Search spacing must be coarse ≥ final ≥ validation, within 0.5–12 m.');
  if (!Number.isFinite(result.simulation.marginM) || result.simulation.marginM! < .25) throw new Error('Optimization preserves at least 0.25 m body clearance.');
  if(result.simulation.curvatureMode!=='trajectory')throw new Error('Optimization requires trajectory curvature; legacy fitted curvature is for historical benchmarks only.');
  return result;
}

interface Evaluation {key: string; setup: LineSetup; score: number; value: OptimizationLapSummary | null;}
interface Coordinate {id: string | null; key: GeometryParameter; importance: number;}

/**
 * Deterministic coarse-to-fine search of the existing editable line family.
 * 1. Low-discrepancy global starts, then bounded multistart pattern search.
 * 2. Joint corner-vector sweeps and adjacent-corner blocks, always measuring total lap time.
 * 3. Production-grid shortlist/refinement and a denser, non-regression validation gate.
 * Effort caps stay at one: reducing either cap only shrinks this model's feasible speeds.
 */
export function optimizeLineSetup(track: TrackDefinition, vehicle: VehicleProfile, direction: TravelDirection, options: OptimizationOptions = {}): LineOptimizationResult {
  const began = performance.now(), settings = resolvedSettings(options);
  const geometry = buildTrackGeometry(track,direction,{...settings.simulation,spacingM:settings.coarseSpacingM});
  const cornerIds = geometry.corners.map(c=>c.physicalId);
  const counts: Record<BudgetStage,number> = {global:0,joint:0,fine:0,validation:0};
  const cache = new Map<string,Evaluation>();
  const vectors = new WeakMap<Evaluation,number[]>();
  const history: OptimizationProgress[] = [];
  let cacheHits = 0, rejected = 0, exhausted = false;
  const count = () => Object.values(counts).reduce((a,b)=>a+b,0);
  const emit = (stage: OptimizationStage, spacingM: number, best: number, reference: number) => {
    const event = {stage,evaluations:count(),spacingM,bestLapTimeS:best,improvementS:reference-best};
    history.push(event);options.onProgress?.(event);
  };
  const limit = (stage: BudgetStage) => stage === 'global' ? settings.globalBudget : stage === 'joint' ? settings.jointBudget : stage === 'fine' ? settings.fineBudget : Infinity;
  const evaluate = (setup: LineSetup, spacingM: number, stage: OptimizationStage): Evaluation | null => {
    const budgetStage = stage === 'reference' || stage === 'complete' ? 'validation' : stage;
    const key = `${spacingM}|${setupKey(setup,cornerIds)}`;
    const cached = cache.get(key);if (cached) {cacheHits++;return cached;}
    if (counts[budgetStage] >= limit(budgetStage)) {exhausted = true;return null;}
    counts[budgetStage]++;
    let value: OptimizationLapSummary | null = null;
    try {
      const lap = simulateLap(track,vehicle,setup,{...settings.simulation,spacingM});
      if (optimizationLapIsFeasible(lap,settings.simulation.marginM)
        && (spacingM > settings.fineSpacingM || !options.validateCandidate || options.validateCandidate(lap,stage,spacingM))) value = summary(lap);
    } catch (error) {
      // A rejected trial cannot silently turn an invalid reference into a calibrated setup.
      if (stage === 'reference') throw error;
    }
    if (!value) rejected++;
    const evaluation = {key,setup:copy(setup),score:value?.lapTimeS ?? Infinity,value};
    cache.set(key,evaluation);return evaluation;
  };
  const requireEvaluation = (setup: LineSetup, spacing: number, stage: OptimizationStage) => {
    const result = evaluate(setup,spacing,stage);
    if (!result?.value) throw new Error(`The ${stage} reference has no feasible converged lap at ${spacing} m.`);
    return result;
  };
  const referenceSetup = defaultLineSetup(direction);
  const reference = requireEvaluation(referenceSetup,settings.fineSpacingM,'reference');
  const denseReference = requireEvaluation(referenceSetup,settings.validationSpacingM,'reference');
  if(!optimizationResolutionIsStable(reference.score,denseReference.score))throw new Error('The reference lap is not numerically stable between final and validation spacing.');
  emit('reference',settings.fineSpacingM,reference.score,reference.score);
  const vector = (item:Evaluation) => {
    const cached=vectors.get(item);if(cached)return cached;
    const values=[item.setup.global,...cornerIds.map(id=>effectiveParameters(item.setup,id))]
      .flatMap(p=>GEOMETRY_PARAMETERS.map(key=>{const r=parameterRanges[key];return(p[key]-r.min)/(r.max-r.min);}));
    vectors.set(item,values);return values;
  };
  const distance = (a:Evaluation,b:Evaluation) => {
    const x=vector(a),y=vector(b);return Math.sqrt(x.reduce((sum,value,i)=>sum+(value-y[i])**2,0)/x.length);
  };
  const diverse = (items:Evaluation[], size:number) => {
    const ordered=[...items].sort((a,b)=>a.score-b.score || a.key.localeCompare(b.key));
    const result:Evaluation[]=[];
    // Preserve competitive but materially different paths, rather than only consecutive tiny edits.
    const competitive=ordered.filter(p=>p.score<=ordered[0].score+Math.max(.5,ordered[0].score*.02));
    for(const candidate of competitive){if(!result.length||result.every(p=>distance(p,candidate)>=.018))result.push(candidate);if(result.length>=size)return result;}
    for(const candidate of ordered){if(!result.some(p=>p.key===candidate.key))result.push(candidate);if(result.length>=size)break;}
    return result;
  };
  const shortlist = (items: Evaluation[], item: Evaluation | null) => {
    if (!item?.value || items.some(p=>p.key===item.key)) return;
    items.push(item);items.sort((a,b)=>a.score-b.score || a.key.localeCompare(b.key));
    const capacity=Math.max(128,settings.shortlistSize*16);
    if(items.length>capacity){
      const retained=diverse(items,capacity-settings.shortlistSize*2);
      for(const top of items.slice(0,settings.shortlistSize*2))if(!retained.some(p=>p.key===top.key))retained.push(top);
      items.splice(0,items.length,...retained.sort((a,b)=>a.score-b.score || a.key.localeCompare(b.key)));
    }
  };
  const globalCandidates: Evaluation[] = [];
  let coarseGlobal = requireEvaluation(referenceSetup,settings.coarseSpacingM,'validation');
  const coarseReferenceTime = coarseGlobal.score;
  shortlist(globalCandidates,coarseGlobal);
  const tryGlobal = (setup: LineSetup) => {
    const result = evaluate(setup,settings.coarseSpacingM,'global');shortlist(globalCandidates,result);
    if (result && result.score < coarseGlobal.score-EPSILON_S) {coarseGlobal=result;emit('global',settings.coarseSpacingM,result.score,coarseReferenceTime);}
    return result;
  };
  // Include geometric extremes and balanced hand-designed seeds beside the Halton coverage.
  for (const [apex,entry,exit,bias] of [[.05,1,1,0],[0,.65,.65,.2],[.15,.7,1,.2],[-.1,1,.7,0],[.05,.35,.35,-.2],[0,1,1,.4]]) {
    if (counts.global >= settings.globalBudget) break;
    const s = copy(referenceSetup);Object.assign(s.global,{apexShift:apex,entryWidth:entry,exitWidth:exit,lineBias:bias});tryGlobal(s);
  }
  const broadCount = Math.min(48,Math.max(0,Math.floor(settings.globalBudget*.32)));
  for (let i=0;i<broadCount && counts.global<settings.globalBudget;i++) {
    const s = copy(referenceSetup);
    GEOMETRY_PARAMETERS.forEach((key,j)=>{s.global[key]=coordinate(key,halton(i+1+settings.sequenceOffset,[2,3,5,7,11,13,17,19][j]));});
    tryGlobal(s);
  }
  const starts = globalCandidates.slice(0,3);
  for (const start of starts) {
    let current = start;
    for (const step of [.18,.08,.03]) {
      for(let poll=0;poll<2;poll++){
      const previousScore=current.score;
      for (const key of GEOMETRY_PARAMETERS) {
        if (counts.global >= settings.globalBudget) {exhausted=true;break;}
        const value = current.setup.global[key], range = parameterRanges[key];
        let best = current;
        for (const sign of [-1,1]) {
          const result=tryGlobal(change(current.setup,null,key,value+sign*step*(range.max-range.min)));
          if (result && result.score<best.score-EPSILON_S) best=result;
        }
        current=best;
      }
      if(current.score>=previousScore-EPSILON_S || counts.global>=settings.globalBudget)break;
      }
    }
  }
  // Production-grid selection prevents a coarse winner from displacing a better global setting.
  const fineGlobals:Evaluation[]=[reference];
  for (const candidate of diverse(globalCandidates,settings.shortlistSize)) {
    const tested = evaluate(candidate.setup,settings.fineSpacingM,'validation');
    if(tested?.value && tested.score<reference.score-EPSILON_S)fineGlobals.push(tested);
  }
  let global=reference,denseGlobal=denseReference;
  for(const candidate of fineGlobals.sort((a,b)=>a.score-b.score)){
    const dense=evaluate(candidate.setup,settings.validationSpacingM,'validation');
    if(dense?.value && dense.score<=denseReference.score+EPSILON_S && optimizationResolutionIsStable(candidate.score,dense.score)){global=candidate;denseGlobal=dense;break;}
  }
  emit('global',settings.fineSpacingM,global.score,reference.score);

  const jointCandidates: Evaluation[] = [];
  let joint = requireEvaluation(global.setup,settings.coarseSpacingM,'validation');
  shortlist(jointCandidates,joint);
  const significance = new Map<string,Coordinate>();
  const tryJoint = (setup: LineSetup) => {
    const result=evaluate(setup,settings.coarseSpacingM,'joint');shortlist(jointCandidates,result);return result;
  };
  // A sweep changes the full vector sequentially. No corner receives an independent sector-time objective.
  for (const [pass,step] of [.18,.09,.04].entries()) {
    const ids = pass%2 ? [...cornerIds].reverse() : cornerIds;
    for (const id of ids) for (const key of GEOMETRY_PARAMETERS) {
      if (counts.joint>=settings.jointBudget) {exhausted=true;break;}
      const before=joint,value=valueAt(joint.setup,id,key),range=parameterRanges[key];
      let best=joint;
      for (const sign of [-1,1]) {
        const result=tryJoint(change(before.setup,id,key,value+sign*step*(range.max-range.min)));
        if(result && result.score<best.score-EPSILON_S)best=result;
      }
      if(best!==joint){
        const gain=joint.score-best.score,coordKey=`${id}|${key}`;
        significance.set(coordKey,{id,key,importance:(significance.get(coordKey)?.importance??0)+gain});
        joint=best;emit('joint',settings.coarseSpacingM,joint.score,coarseReferenceTime);
      }
    }
    // Couple an exit and the next entry, and move adjacent apexes together. Every block is a full-lap trial.
    for(let i=0;i<cornerIds.length && counts.joint<settings.jointBudget;i++) {
      const id=cornerIds[i],nextId=cornerIds[(i+1)%cornerIds.length];
      if(id===nextId)continue;
      for(const pair of [['exitWidth','entryWidth'],['apexShift','apexShift'],['exitShift','turnInShift']] as const) {
        const before=joint;
        for(const pattern of [[1,1],[-1,-1],[1,-1],[-1,1]]) {
          if(counts.joint>=settings.jointBudget){exhausted=true;break;}
          let trial=before.setup;
          [id,nextId].forEach((corner,j)=>{const key=pair[j],range=parameterRanges[key];trial=change(trial,corner,key,valueAt(trial,corner,key)+pattern[j]*step*(range.max-range.min));});
          const result=tryJoint(trial);
          if(result && result.score<joint.score-EPSILON_S){joint=result;emit('joint',settings.coarseSpacingM,joint.score,coarseReferenceTime);}
        }
      }
    }
  }
  let optimized=global;
  const fineCandidates:Evaluation[]=[global];
  for(const candidate of diverse(jointCandidates,settings.shortlistSize)) {
    const tested=evaluate(candidate.setup,settings.fineSpacingM,'validation');
    if(tested?.value && tested.score<global.score-EPSILON_S)fineCandidates.push(tested);
    if(tested && tested.score<optimized.score-EPSILON_S)optimized=tested;
  }
  // Fine polish prioritizes consequential local coordinates, with global directions retained as blocks.
  const fineCoordinates: Coordinate[]=[...significance.values()].sort((a,b)=>b.importance-a.importance || `${a.id}|${a.key}`.localeCompare(`${b.id}|${b.key}`));
  for(const key of GEOMETRY_PARAMETERS)fineCoordinates.push({id:null,key,importance:0});
  for(const coord of fineCoordinates) {
    if(counts.fine>=settings.fineBudget){exhausted=true;break;}
    const before=optimized,value=valueAt(before.setup,coord.id,coord.key);
    for(const sign of [-1,1]) {
      const tested=evaluate(change(before.setup,coord.id,coord.key,value+sign*.02),settings.fineSpacingM,'fine');
      if(tested?.value && tested.score<global.score-EPSILON_S && !fineCandidates.some(p=>p.key===tested.key))fineCandidates.push(tested);
      if(tested && tested.score<optimized.score-EPSILON_S){optimized=tested;emit('fine',settings.fineSpacingM,optimized.score,reference.score);}
    }
  }
  // Test fine-ranked alternatives until the fastest candidate with a retained dense-grid gain passes.
  // A failed fine-polish winner falls back through prior joint/polish candidates, then the global seed.
  optimized=global;let denseOptimized=denseGlobal;
  for(const candidate of fineCandidates.sort((a,b)=>a.score-b.score || a.key.localeCompare(b.key))){
    const dense=evaluate(candidate.setup,settings.validationSpacingM,'validation');
    if(dense?.value && dense.score<=Math.min(denseGlobal.score,denseReference.score)+EPSILON_S && optimizationResolutionIsStable(candidate.score,dense.score)){optimized=candidate;denseOptimized=dense;break;}
  }
  emit('complete',settings.fineSpacingM,optimized.score,reference.score);
  return {algorithmVersion:CONTROL_SEARCH_VERSION,trackId:track.id,vehicleId:vehicle.id,direction,
    reference:reference.value!,global:global.value!,optimized:optimized.value!,
    validation:{spacingM:settings.validationSpacingM,reference:denseReference.value!,global:denseGlobal.value!,optimized:denseOptimized.value!,retainedGainS:denseReference.score-denseOptimized.score},
    statistics:{evaluations:count(),cacheHits,rejected,byStage:counts,elapsedMs:performance.now()-began,
      stopReason:optimized.score>=reference.score-EPSILON_S?'no-validated-improvement':exhausted?'evaluation-budget-reached':'scheduled-search-complete'},
    history,settings};
}
