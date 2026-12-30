import {verifySpatial} from './verify-spatial';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tracks} from '../src/data/index';
import {vehicleProfiles} from '../src/model/vehicles';
import {MODEL_VERSION} from '../src/model/engine';
import {LINE_OPTIMIZER_VERSION,OPTIMIZER_DEFAULT_BUDGETS,optimizationResolutionIsStable} from '../src/model/optimizer';
import {OPTIMIZATION_CATALOG_FORMAT,OPTIMIZATION_MODEL_VERSION,trackOptimizationFingerprint,vehicleOptimizationFingerprint,
  type OptimizationCatalog,type OptimizationCatalogRecord} from '../src/model/optimizationCatalog';
import type {TravelDirection} from '../src/model/schema';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const catalogPath=resolve(root,'src/data/optimized-setups.json');
const directions=['forward','reverse'] as const;
const epsilon=.0001;
const stages=['global','joint','fine'] as const;
const caseKey=(trackId:string,vehicleId:string,direction:TravelDirection)=>`${trackId}/${vehicleId}/${direction}`;
const expected=tracks.flatMap(track=>vehicleProfiles.flatMap(vehicle=>directions.map(direction=>
  ({id:caseKey(track.id,vehicle.id,direction),track,vehicle,direction}))));
const expectedById=new Map(expected.map(item=>[item.id,item]));
const trackById=new Map(tracks.map(track=>[track.id,track]));
const vehicleById=new Map(vehicleProfiles.map(vehicle=>[vehicle.id,vehicle]));
const alphabetic=(a:string,b:string)=>a<b?-1:a>b?1:0;
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
const integer=(n:unknown):n is number=>finite(n)&&Number.isInteger(n)&&n>=0;

/** Pure pre-write gate. No filesystem mutation or simulation is performed here. */
export function validateCompleteCatalog(input:unknown):OptimizationCatalog{
  if(!input||typeof input!=='object')throw new Error('Optimization catalog must be an object.');
  const catalog=input as OptimizationCatalog;
  const header:string[]=[];
  if(catalog.format!==OPTIMIZATION_CATALOG_FORMAT||catalog.schemaVersion!==1)header.push('Unknown optimization catalog format/schema.');
  if(MODEL_VERSION!==OPTIMIZATION_MODEL_VERSION)header.push('Engine and catalog model versions disagree.');
  if(catalog.modelVersion!==MODEL_VERSION)header.push(`Expected model ${MODEL_VERSION}, found ${String(catalog.modelVersion)}.`);
  if(catalog.optimizerVersion!==LINE_OPTIMIZER_VERSION)header.push(`Expected optimizer ${LINE_OPTIMIZER_VERSION}, found ${String(catalog.optimizerVersion)}.`);
  if(typeof catalog.generatedAt!=='string'||!Number.isFinite(Date.parse(catalog.generatedAt)))header.push('Catalog generatedAt must be a valid timestamp.');
  if(!Array.isArray(catalog.records))header.push('Catalog records must be an array.');
  if(expectedById.size!==expected.length||new Set(tracks.map(t=>t.id)).size!==tracks.length||new Set(vehicleProfiles.map(v=>v.id)).size!==vehicleProfiles.length)header.push('Registry IDs must be unique.');
  if(header.length)throw new Error(header.join('\n'));

  const byId=new Map<string,OptimizationCatalogRecord>(),duplicates:string[]=[],unknown:string[]=[];
  for(const record of catalog.records){
    const id=record?.id;
    if(typeof id!=='string'||!expectedById.has(id)){unknown.push(String(id));continue;}
    if(byId.has(id))duplicates.push(id);else byId.set(id,record);
  }
  const missing=expected.filter(item=>!byId.has(item.id)).map(item=>item.id);
  if(catalog.records.length!==expected.length||missing.length||duplicates.length||unknown.length){
    const sample=(items:string[])=>items.slice(0,12).join(', ')+(items.length>12?`, … (${items.length} total)`:'' );
    throw new Error([
      `Catalog coverage is incomplete or invalid: require exactly ${expected.length} cases (${tracks.length} tracks × ${vehicleProfiles.length} stock cars × 2 directions); found ${catalog.records.length} records and ${byId.size} recognized unique cases.`,
      missing.length?`Missing: ${sample(missing)}`:'',duplicates.length?`Duplicate IDs: ${sample(duplicates)}`:'',unknown.length?`Unknown IDs: ${sample(unknown)}`:'',
      'No summary files were written.',
    ].filter(Boolean).join('\n'));
  }

  const issues:string[]=[];
  for(const item of expected){
    const r=byId.get(item.id)!,v=r.validation,c=v?.continuous,s=r.search;
    const bad=(message:string)=>issues.push(`${item.id}: ${message}`);
    if(r.trackId!==item.track.id||r.vehicleId!==item.vehicle.id||r.direction!==item.direction)bad('record identity disagrees with its case ID.');
    if(r.setup?.direction!==item.direction||r.globalSetup?.direction!==item.direction)bad('saved setup direction disagrees with its case ID.');
    if(r.trackFingerprint!==trackOptimizationFingerprint(item.track))bad('track fingerprint is stale.');
    if(r.vehicleFingerprint!==vehicleOptimizationFingerprint(item.vehicle))bad('stock vehicle fingerprint is stale.');
    if(v?.passed!==true||v?.converged!==true||c?.passed!==true)bad('all publication, convergence, and continuous-audit pass flags are required.');
    if(s?.algorithmVersion!==LINE_OPTIMIZER_VERSION)bad('record optimizer version is stale.');
    if(!v||!c||!s){bad('validation/audit/search metadata is missing.');continue;}
    verifySpatial(r,item.track.lengthM,bad);
    const times=[r.referenceTimeS,r.globalTimeS,r.optimizedTimeS,v.referenceTimeS,v.globalTimeS,v.optimizedTimeS];
    if(!times.every(n=>finite(n)&&n>0))bad('all current-model comparison times must be finite and positive.');
    if(!finite(v.spacingM)||v.spacingM<.5||v.spacingM>1)bad('validation spacing must be between 0.5 m and 1 m.');
    if(!finite(v.retainedGainS)||!finite(v.resolutionDifferenceS)||v.resolutionDifferenceS<0)bad('gain/resolution metadata must be finite.');
    if(times.every(finite)){
      if(r.optimizedTimeS>r.referenceTimeS+epsilon||r.optimizedTimeS>r.globalTimeS+epsilon
        ||v.optimizedTimeS>v.referenceTimeS+epsilon||v.optimizedTimeS>v.globalTimeS+epsilon)bad('optimized lap regresses against its same-resolution reference/global result.');
      if(Math.abs(v.retainedGainS-(v.referenceTimeS-v.optimizedTimeS))>1e-8)bad('stored retained gain does not match validation times.');
      if(Math.abs(v.resolutionDifferenceS-Math.abs(r.optimizedTimeS-v.optimizedTimeS))>1e-8)bad('stored resolution difference does not match the final times.');
      if(!optimizationResolutionIsStable(r.optimizedTimeS,v.optimizedTimeS))bad('final/validation resolution gate failed.');
    }
    // Mirror the existing publication gate; never reinterpret a failed result as publishable.
    if(!finite(v.minimumClearanceM)||v.minimumClearanceM<.24999||!finite(v.maximumGripUsage)||v.maximumGripUsage>1.0005
      ||!finite(v.maximumForceViolation)||v.maximumForceViolation>.0001)bad('station diagnostics exceed the publication limits.');
    if(!finite(c.minimumClearanceM)||c.minimumClearanceM<.248||!finite(c.maximumGripUsage)||c.maximumGripUsage>1.002
      ||!finite(c.maximumForceViolationMps2)||c.maximumForceViolationMps2>.01
      ||!finite(c.maximumCurvatureEnvelopeLeak1pm)||c.maximumCurvatureEnvelopeLeak1pm>1e-9
      ||!finite(c.minimumForwardProgressRatio)||c.minimumForwardProgressRatio<=0
      ||!integer(c.sampleCount)||c.sampleCount===0)bad('continuous diagnostics exceed the existing trajectory-audit limits.');
    for(const stage of stages){
      const requested=s.requestedBudgets?.[stage];
      if(!integer(requested)||requested<OPTIMIZER_DEFAULT_BUDGETS[stage])bad(`${stage} requested budget is below the full production budget.`);
    }
    const counts=[s.evaluations,s.globalEvaluations,s.jointEvaluations,s.fineEvaluations,s.validationEvaluations,s.rejected];
    if(!counts.every(integer)||s.evaluations===0||s.rejected>s.evaluations)bad('evaluation counts must be consistent nonnegative integers.');
    if(s.evaluations!==s.globalEvaluations+s.jointEvaluations+s.fineEvaluations+s.validationEvaluations)bad('evaluation stage totals do not add up.');
    if(s.globalEvaluations!==s.requestedBudgets?.global||s.jointEvaluations!==s.requestedBudgets?.joint||s.fineEvaluations!==s.requestedBudgets?.fine)bad('stage evaluations must match the requested budgets.');
    if(!finite(s.elapsedMs)||s.elapsedMs<0)bad('search elapsed time must be finite and nonnegative.');
    if(!['scheduled-search-complete','evaluation-budget-reached','no-validated-improvement'].includes(s.stopReason))bad('search stop reason is missing or unknown.');
  }
  if(issues.length)throw new Error(`Catalog validation failed (${issues.length} issues):\n${issues.join('\n')}\nNo summary files were written.`);
  return {...catalog,records:[...byId.values()].sort((a,b)=>alphabetic(a.id,b.id))};
}

const total=(values:number[])=>values.reduce((sum,value)=>sum+value,0);
const mean=(values:number[])=>total(values)/values.length;
const median=(values:number[])=>{const sorted=[...values].sort((a,b)=>a-b),i=Math.floor(sorted.length/2);return sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2;};
const gain=(r:OptimizationCatalogRecord)=>r.referenceTimeS-r.optimizedTimeS;
const gainPercent=(r:OptimizationCatalogRecord)=>gain(r)/r.referenceTimeS*100;
function aggregate(records:OptimizationCatalogRecord[]){
  const gains=records.map(gain),percentages=records.map(gainPercent),reference=total(records.map(r=>r.referenceTimeS)),saved=total(gains);
  return {cases:records.length,improvedCases:gains.filter(v=>v>epsilon).length,tiedWithinToleranceCases:gains.filter(v=>Math.abs(v)<=epsilon).length,
    referenceTimeSumS:reference,optimizedTimeSumS:total(records.map(r=>r.optimizedTimeS)),savedTimeSumS:saved,
    globalSavedTimeSumS:total(records.map(r=>r.referenceTimeS-r.globalTimeS)),afterGlobalSavedTimeSumS:total(records.map(r=>r.globalTimeS-r.optimizedTimeS)),
    meanSavedTimeS:mean(gains),medianSavedTimeS:median(gains),meanGainPercent:mean(percentages),medianGainPercent:median(percentages),
    minimumGainPercent:Math.min(...percentages),maximumGainPercent:Math.max(...percentages),weightedGainPercent:saved/reference*100,
    evaluations:total(records.map(r=>r.search.evaluations))};
}
function extremum(records:OptimizationCatalogRecord[],value:(r:OptimizationCatalogRecord)=>number,minimum=false){
  let selected=records[0];for(const r of records)if(minimum?value(r)<value(selected):value(r)>value(selected))selected=r;
  return {value:value(selected),caseId:selected.id};
}

/** Deterministic aggregation: registry and validated catalog are the only inputs. */
export function buildOptimizationSummary(input:unknown){
  const catalog=validateCompleteCatalog(input),records=catalog.records;
  const budgetGroups=new Map<string,{global:number;joint:number;fine:number;cases:number}>();
  const stops=new Map<string,number>();
  for(const r of records){const b=r.search.requestedBudgets,key=`${b.global}/${b.joint}/${b.fine}`;const old=budgetGroups.get(key);if(old)old.cases++;else budgetGroups.set(key,{...b,cases:1});stops.set(r.search.stopReason,(stops.get(r.search.stopReason)??0)+1);}
  const actual={global:total(records.map(r=>r.search.globalEvaluations)),joint:total(records.map(r=>r.search.jointEvaluations)),fine:total(records.map(r=>r.search.fineEvaluations)),validation:total(records.map(r=>r.search.validationEvaluations))};
  return {
    format:'smartrace-optimization-summary',schemaVersion:1,modelVersion:catalog.modelVersion,optimizerVersion:catalog.optimizerVersion,
    catalogGeneratedAt:catalog.generatedAt,sourceCatalog:'src/data/optimized-setups.json',
    qualification:'Simulated dry qualifying laps with a quasi-static vehicle model. The reference and searched line share the same car, road, direction and solver. The search finds a validated local solution. See the calibration report for separate comparisons with measured qualifying results.',
    coverage:{tracks:tracks.length,stockVehicles:vehicleProfiles.length,directions:directions.length,cases:records.length,validatedCases:records.length},
    grids:{productionSpacingM:1,validationSpacingsM:[...new Set(records.map(r=>r.validation.spacingM))].sort((a,b)=>a-b)},
    overall:aggregate(records),
    perVehicle:vehicleProfiles.map(vehicle=>({vehicleId:vehicle.id,name:vehicle.name,...aggregate(records.filter(r=>r.vehicleId===vehicle.id))})),
    validation:{
      minimumBodyClearanceM:extremum(records,r=>Math.min(r.validation.minimumClearanceM,r.validation.continuous.minimumClearanceM),true),
      maximumStationGripUsage:extremum(records,r=>r.validation.maximumGripUsage),
      maximumContinuousGripUsage:extremum(records,r=>r.validation.continuous.maximumGripUsage),
      maximumStationForceViolationMps2:extremum(records,r=>r.validation.maximumForceViolation),
      maximumContinuousForceViolationMps2:extremum(records,r=>r.validation.continuous.maximumForceViolationMps2),
      maximumCurvatureEnvelopeLeak1pm:extremum(records,r=>r.validation.continuous.maximumCurvatureEnvelopeLeak1pm),
      minimumForwardProgressRatio:extremum(records,r=>r.validation.continuous.minimumForwardProgressRatio,true),
      maximumResolutionDifferenceS:extremum(records,r=>r.validation.resolutionDifferenceS),
      minimumRetainedDenseGainS:extremum(records,r=>r.validation.retainedGainS,true),
      auditEvaluations:total(records.map(r=>r.validation.continuous.sampleCount)),
    },
    spatial:{
      knots:total(records.map(r=>r.search.spatial!.knots)),
      collocation:total(records.map(r=>r.search.spatial!.collocation)),
      warmIterations:total(records.map(r=>r.search.spatial!.warmIterations)),
      solves:total(records.map(r=>r.search.spatial!.contenders.length)),
      iterations:total(records.flatMap(r=>r.search.spatial!.contenders.map(p=>p.iterations))),
      functionEvaluations:total(records.flatMap(r=>r.search.spatial!.contenders.map(p=>p.evaluations))),
      measuredGuidance:records.filter(r=>r.search.spatial!.guidance.kind==='observed').length,
      alternatives:records.filter(r=>r.search.spatial!.fastest).length,
    },
    search:{fullProductionBudgets:OPTIMIZER_DEFAULT_BUDGETS,
      requestedPerCase:[...budgetGroups.entries()].sort(([a],[b])=>alphabetic(a,b)).map(([,value])=>value),
      requestedTotals:{global:total(records.map(r=>r.search.requestedBudgets.global)),joint:total(records.map(r=>r.search.requestedBudgets.joint)),fine:total(records.map(r=>r.search.requestedBudgets.fine))},
      evaluations:{...actual,total:total(Object.values(actual)),rejected:total(records.map(r=>r.search.rejected))},
      summedWorkerElapsedMs:total(records.map(r=>r.search.elapsedMs)),
      elapsedTimeQualification:'Per-case durations include offline proposal generation and scoring. Workers run concurrently.',
      stopReasons:Object.fromEntries([...stops.entries()].sort(([a],[b])=>alphabetic(a,b))),
    },
    tracks:tracks.map(t=>({id:t.id,name:t.name,shortName:t.shortName,country:t.country,lengthM:t.lengthM,canonicalDirection:t.canonicalDirection,fingerprint:trackOptimizationFingerprint(t)})),
    vehicles:vehicleProfiles.map(v=>({id:v.id,name:v.name,fingerprint:vehicleOptimizationFingerprint(v)})),
    cases:expected.map(item=>{
      const r=records.find(r=>r.id===item.id)!;
      const travelDirection=r.direction==='forward'?item.track.canonicalDirection:item.track.canonicalDirection==='clockwise'?'counterclockwise':'clockwise';
      return {id:r.id,trackId:r.trackId,vehicleId:r.vehicleId,direction:r.direction,travelDirection,
        referenceTimeS:r.referenceTimeS,globalTimeS:r.globalTimeS,optimizedTimeS:r.optimizedTimeS,savedTimeS:gain(r),gainPercent:gainPercent(r),
        validationTimeS:r.validation.optimizedTimeS,validationSpacingM:r.validation.spacingM,resolutionDifferenceS:r.validation.resolutionDifferenceS,
        knots:r.search.spatial!.knots,guidance:r.search.spatial!.guidance,source:r.search.spatial!.source,
        previousTimeS:r.legacyReferenceTimeS,fastestAlternativeS:r.search.spatial!.fastest?.lapTimeS,
        evaluations:r.search.evaluations,rejected:r.search.rejected};
    }),
  };
}

const decimal=(value:number,digits=3)=>{const rounded=Number(value.toFixed(digits));return (rounded===0?0:rounded).toFixed(digits);};
const escaped=(text:string)=>text.replaceAll('|','\\|').replaceAll('\n',' ');
const integerText=(n:number)=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',');
const lapTime=(s:number)=>{const ms=Math.round(s*1000),minutes=Math.floor(ms/60000),seconds=Math.floor(ms%60000/1000);return `${minutes}:${String(seconds).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;};
const compactNumber=(n:number)=>n!==0&&Math.abs(n)<.000001?n.toExponential(3):decimal(n,6);
const caseName=(id:string)=>{const [trackId,vehicleId,direction]=id.split('/');return `${trackById.get(trackId)?.shortName??trackId} · ${vehicleById.get(vehicleId)?.name??vehicleId} · ${direction}`;};

export function renderSummaryMarkdown(summary:ReturnType<typeof buildOptimizationSummary>):string{
  const s=summary,lines:string[]=[];
  lines.push('# Optimization benchmark summary','',
    `**${s.coverage.cases}/${s.coverage.cases} validated combinations** across ${s.coverage.tracks} tracks, ${s.coverage.stockVehicles} stock car models and both directions. Runs use \`${s.modelVersion}\` with \`${s.optimizerVersion}\`.`,
    '',`The catalog was generated on ${s.catalogGeneratedAt}. Run \`npm run summarize:optimized\` to check completeness and regenerate this report.`,
    '','## Model estimates (模型估算)','',s.qualification,
    '',`Reference, global and final comparisons use the ${s.grids.productionSpacingM} m production grid. Denser validation uses ${s.grids.validationSpacingsM.map(v=>`${v} m`).join(', ')}. Track geometry, elevation and vehicle calibration limit physical accuracy.`,
    '','## Overall result','',
    `The final setup improves ${s.overall.improvedCases} cases and ${s.overall.tiedWithinToleranceCases} are tied within ${epsilon} s. Mean saving is **${decimal(s.overall.meanSavedTimeS)} s** per modeled lap. Mean relative improvement is **${decimal(s.overall.meanGainPercent,2)}%** and median relative improvement is **${decimal(s.overall.medianGainPercent,2)}%**.`,
    '',`Across the complete matrix, saved model time totals ${decimal(s.overall.savedTimeSumS)} s, including ${decimal(s.overall.globalSavedTimeSumS)} s from global setup selection and ${decimal(s.overall.afterGlobalSavedTimeSumS)} s from the subsequent spatial and fine search. The ratio of summed time saved to summed reference time is ${decimal(s.overall.weightedGainPercent,2)}%. The mean percentage above weights every combination equally.`,
    '','## Per-car statistics','',
    '| Stock car | Cases | Improved | Mean saved (s) | Median saved (s) | Mean gain | Median gain | Gain range | Evaluations |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  for(const c of s.perVehicle)lines.push(`| ${escaped(c.name)} | ${c.cases} | ${c.improvedCases} | ${decimal(c.meanSavedTimeS)} | ${decimal(c.medianSavedTimeS)} | ${decimal(c.meanGainPercent,2)}% | ${decimal(c.medianGainPercent,2)}% | ${decimal(c.minimumGainPercent,2)}–${decimal(c.maximumGainPercent,2)}% | ${integerText(c.evaluations)} |`);
  lines.push('','## Search budgets and evaluations','',
    `The offline solver begins with minimum curvature. It then runs ${integerText(s.spatial.solves)} nonlinear searches on a total of ${integerText(s.spatial.knots)} control points and ${integerText(s.spatial.collocation)} dynamic stations across the catalog. These searches take ${integerText(s.spatial.iterations)} nonlinear iterations and ${integerText(s.spatial.functionEvaluations)} objective evaluations.`,
    '',`Measured side preferences inform ${s.spatial.measuredGuidance} cases. The other ${s.coverage.cases-s.spatial.measuredGuidance} use predictions from the turn sequence. The catalog retains ${s.spatial.alternatives} separate fastest alternatives. [Calibration report](../pace/README.md).`,
    '','The following counts include only full laps evaluated in the app physics engine. The joint stage tests the curvature seed and the five nonlinear solutions.','',
    '| Stage | Requested trial budget, summed | Actual evaluations |','|---|---:|---:|');
  for(const stage of stages)lines.push(`| ${stage[0].toUpperCase()+stage.slice(1)} | ${integerText(s.search.requestedTotals[stage])} | ${integerText(s.search.evaluations[stage])} |`);
  lines.push(`| Validation/reference | Outside search budgets | ${integerText(s.search.evaluations.validation)} |`,
    `| **Total** | — | **${integerText(s.search.evaluations.total)}** |`,
    '',`Requested budgets for global, spatial and fine search were ${s.search.requestedPerCase.map(b=>`${b.global} / ${b.joint} / ${b.fine} for ${b.cases} cases`).join('; ')}. The solver rejected ${integerText(s.search.evaluations.rejected)} evaluations.`,
    '',`Searches ended with ${Object.entries(s.search.stopReasons).map(([reason,count])=>`\`${reason}\` for ${count} cases`).join(', ')}. Summed worker duration was ${decimal(s.search.summedWorkerElapsedMs/3600000,3)} h. ${s.search.elapsedTimeQualification}`,
    '','## Validation extrema','',
    `Every case passed the current station diagnostics, resolution gate and independent continuous-trajectory audit. The audit performed ${integerText(s.validation.auditEvaluations)} trajectory evaluations, including repeated endpoints at adjacent segments.`,
    '', '| Metric | Worst value | Case |','|---|---:|---|');
  const extrema:[string,{value:number;caseId:string}][]=[
    ['Minimum body clearance (m)',s.validation.minimumBodyClearanceM],
    ['Maximum station friction-circle usage',s.validation.maximumStationGripUsage],
    ['Maximum continuous friction-circle usage (摩擦圆利用率)',s.validation.maximumContinuousGripUsage],
    ['Maximum station force violation (m/s²)',s.validation.maximumStationForceViolationMps2],
    ['Maximum continuous force violation (m/s²)',s.validation.maximumContinuousForceViolationMps2],
    ['Maximum curvature-envelope leak (1/m)',s.validation.maximumCurvatureEnvelopeLeak1pm],
    ['Minimum forward-progress ratio',s.validation.minimumForwardProgressRatio],
    ['Maximum final/validation time difference (s)',s.validation.maximumResolutionDifferenceS],
    ['Minimum gain retained on validation grid (s)',s.validation.minimumRetainedDenseGainS],
  ];
  for(const [label,value] of extrema)lines.push(`| ${label} | ${compactNumber(value.value)} | ${escaped(caseName(value.caseId))} |`);
  lines.push('','## Complete combination matrix','',
    'Each row is one track × stock car × direction result. CW/CCW describes physical travel. Forward and reverse refer to the registered layout. Lap times include minutes, seconds and milliseconds. Savings are in seconds. “Final” includes the spatial and fine search.',
    '', '| Track | Stock car | Direction | Default | Global | Final | Saved (s) | Gain | Validated lap | Evaluations |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|---:|');
  for(const c of s.cases)lines.push(`| ${escaped(trackById.get(c.trackId)!.shortName)} | ${escaped(vehicleById.get(c.vehicleId)!.name)} | ${c.direction} · ${c.travelDirection==='clockwise'?'CW':'CCW'} | ${lapTime(c.referenceTimeS)} | ${lapTime(c.globalTimeS)} | ${lapTime(c.optimizedTimeS)} | ${decimal(c.savedTimeS)} | ${decimal(c.gainPercent,2)}% | ${lapTime(c.validationTimeS)} | ${integerText(c.evaluations)} |`);
  lines.push('','## Track identity','', '| ID | Full registered layout name | Length (m) | Forward direction |','|---|---|---:|---|');
  for(const t of s.tracks)lines.push(`| \`${t.id}\` | ${escaped(t.name)} | ${decimal(t.lengthM,0)} | ${t.canonicalDirection==='clockwise'?'CW':'CCW'} |`);
  lines.push('','## Reproduction','',
    'The summary reads `src/data/optimized-setups.json` and the live track/car registries. It verifies exact combination coverage, matching content fingerprints, model/optimizer versions, full requested budgets, pass flags and existing numerical publication limits before creating either output. It does not run simulations or modify search results.',
    '', 'The compact aggregate and complete case matrix are available at `public/optimization/summary.json`. The source catalog and detailed case reports retain the saved parameter sets and search history.', '');
  return lines.join('\n');
}

async function main(){
  const args=process.argv.slice(2);
  if(args.some(arg=>!['--check','--help'].includes(arg)))throw new Error('Usage: npm run summarize:optimized -- [--check | --help]');
  if(args.includes('--help')){console.log('Validate complete current production coverage, then write docs/optimization/benchmark-summary.md and public/optimization/summary.json. --check validates without writing; no search is run.');return;}
  const input:unknown=JSON.parse(await readFile(catalogPath,'utf8'));
  const summary=buildOptimizationSummary(input),markdown=renderSummaryMarkdown(summary);
  if(args.includes('--check')){console.log(`Summary input validated: ${summary.coverage.cases}/${summary.coverage.cases} current cases. No files written.`);return;}
  // Both documents are fully constructed after all guards and before any filesystem mutation.
  const outputs=[{path:resolve(root,'docs/optimization/benchmark-summary.md'),contents:markdown},
    {path:resolve(root,'public/optimization/summary.json'),contents:JSON.stringify(summary)+'\n'}];
  await Promise.all(outputs.map(async output=>{await mkdir(dirname(output.path),{recursive:true});await writeFile(`${output.path}.tmp-${process.pid}`,output.contents,'utf8');}));
  for(const output of outputs)await rename(`${output.path}.tmp-${process.pid}`,output.path);
  console.log(`Wrote deterministic summary for ${summary.coverage.cases}/${summary.coverage.cases} current validated cases.`);
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  main().catch(error=>{console.error(error instanceof Error?error.message:String(error));process.exitCode=1;});
}
