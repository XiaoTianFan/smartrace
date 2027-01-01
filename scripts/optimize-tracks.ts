import {searchIdentity} from './search-identity';
import {searchPace} from './pace-search';
import {spawn,execFileSync} from 'node:child_process';
import {validateCompleteCatalog} from './summarize-optimization';
import {unlinkSync,existsSync} from 'node:fs';
import {mkdir,open,readFile,rename,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tracks} from '../src/data/index';
import {vehicleProfiles} from '../src/model/vehicles';
import {defaultLineSetup,MODEL_VERSION,simulateLap} from '../src/model/engine';
import {LINE_OPTIMIZER_VERSION,OPTIMIZER_DEFAULT_BUDGETS,optimizeLineSetup,optimizationResolutionIsStable,type LineOptimizationResult,type OptimizationOptions} from '../src/model/optimizer';
import {auditTrajectory,type TrajectoryAudit} from '../src/model/optimizationValidation';
import {OPTIMIZATION_CATALOG_FORMAT,trackOptimizationFingerprint,vehicleOptimizationFingerprint,type OptimizationCatalog,type OptimizationCatalogRecord} from '../src/model/optimizationCatalog';
import type {TravelDirection} from '../src/model/schema';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2);
const value=(flag:string)=>{const i=args.indexOf(flag);return i<0?undefined:args[i+1];};
const flags=new Set(['--jobs','--track','--vehicle','--direction','--force','--quick','--ready','--check','--help','--worker','--global-budget','--joint-budget','--fine-budget']);
for(let i=0;i<args.length;i++){if(!flags.has(args[i]))throw new Error(`Unknown option: ${args[i]}`);if(!['--force','--quick','--ready','--check','--help'].includes(args[i])){if(!args[i+1]||args[i+1].startsWith('--'))throw new Error(`Missing value for ${args[i]}`);i++;}}
const direction=value('--direction');
if(direction&&!['forward','reverse','all'].includes(direction))throw new Error('Direction must be forward, reverse, or all.');
const budget=(flag:string,fallback?:number)=>{const raw=value(flag);if(raw===undefined)return fallback;const n=Number(raw);if(!Number.isInteger(n)||n<0||n>100000)throw new Error(`Invalid ${flag}`);return n;};
const quick=args.includes('--quick');
const searchOptions:OptimizationOptions={globalBudget:budget('--global-budget',quick?24:undefined),jointBudget:budget('--joint-budget',quick?48:undefined),fineBudget:budget('--fine-budget',quick?8:undefined)};
const requestedBudgets={global:searchOptions.globalBudget??OPTIMIZER_DEFAULT_BUDGETS.global,joint:searchOptions.jointBudget??OPTIMIZER_DEFAULT_BUDGETS.joint,fine:searchOptions.fineBudget??OPTIMIZER_DEFAULT_BUDGETS.fine};
const caseKey=(trackId:string,vehicleId:string,d:TravelDirection)=>`${trackId}/${vehicleId}/${d}`;
const cases=tracks.flatMap(track=>vehicleProfiles.flatMap(vehicle=>(['forward','reverse'] as const).map(d=>({track,vehicle,direction:d,key:caseKey(track.id,vehicle.id,d)}))));
const subset=value('--track')?.split(',');
if(subset?.some(key=>!tracks.some(t=>t.id===key)))throw new Error('Unregistered layout in --track selection.');
const requested=cases.filter(c=>(!subset||subset.includes(c.track.id))&&(!value('--vehicle')||c.vehicle.id===value('--vehicle'))&&(!direction||direction==='all'||c.direction===direction));
if(!requested.length)throw new Error('No registered track/car/direction matches the requested filters.');
const catalogPath=resolve(root,'src/data/optimized-setups.json');
const reportRoot=resolve(root,'docs/optimization');
const checkpointPath=resolve(root,'qa/pace/checkpoint.json');

async function atomicJson(path:string,data:unknown){await mkdir(dirname(path),{recursive:true});const temp=`${path}.tmp`;await writeFile(temp,JSON.stringify(data,null,2)+'\n');await rename(temp,path);}
async function loadCatalog(path=catalogPath):Promise<OptimizationCatalog>{try{return JSON.parse(await readFile(path,'utf8'));}catch{return {format:OPTIMIZATION_CATALOG_FORMAT,schemaVersion:1,modelVersion:MODEL_VERSION,optimizerVersion:LINE_OPTIMIZER_VERSION,generatedAt:'',records:[]};}}
function matching(c:typeof cases[number],catalog:OptimizationCatalog,requireBudget=false){return catalog.modelVersion===MODEL_VERSION&&catalog.optimizerVersion===LINE_OPTIMIZER_VERSION&&catalog.records.find(r=>r.id===c.key&&r.setup.spline?.trackId===c.track.id&&r.setup.spline.direction===c.direction&&r.search.spatial&&r.search.spatial.authoringId===(searchIdentity(c.track.id,c.direction)??r.search.spatial.authoringId)&&r.validation.passed&&r.validation.continuous?.passed&&r.trackFingerprint===trackOptimizationFingerprint(c.track)&&r.vehicleFingerprint===vehicleOptimizationFingerprint(c.vehicle)&&(!requireBudget||(['global','joint','fine'] as const).every(stage=>(r.search.requestedBudgets?.[stage]??-1)>=requestedBudgets[stage])));}
async function acquireLock(){
  const path=resolve(root,'.sites-runtime/optimizer.lock');await mkdir(dirname(path),{recursive:true});
  try{const old=JSON.parse(await readFile(path,'utf8'));try{process.kill(old.pid,0);throw new Error(`An optimization job is already running (PID ${old.pid}).`);}catch(error){if((error as NodeJS.ErrnoException).code==='ESRCH')unlinkSync(path);else throw error;}}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  const handle=await open(path,'wx');await handle.writeFile(JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()}));await handle.close();
  let released=false;const release=()=>{if(!released){released=true;try{unlinkSync(path);}catch{/* Already removed on shutdown. */}}};process.on('exit',release);return release;
}
function recordFor(c:typeof cases[number],result:LineOptimizationResult,legacyReferenceTimeS:number|null,continuous:TrajectoryAudit):OptimizationCatalogRecord {
  const fine=result.optimized,dense=result.validation.optimized,diag=dense.diagnostics;
  const resolutionDifferenceS=Math.abs(fine.lapTimeS-dense.lapTimeS);
  const passed=fine.lapTimeS<=result.reference.lapTimeS+.0001&&fine.lapTimeS<=result.global.lapTimeS+.0001
    &&result.validation.retainedGainS>=-.0001&&dense.lapTimeS<=result.validation.global.lapTimeS+.0001
    &&diag.converged&&diag.maximumGripUsage<=1.0005&&diag.maximumConstraintViolationMps2<=.0001
    &&diag.minimumBoundaryClearanceM>=.24999&&optimizationResolutionIsStable(fine.lapTimeS,dense.lapTimeS)&&continuous.passed;
  if(!passed)throw new Error(`Validation rejected ${c.key}: fine/dense difference ${resolutionDifferenceS.toFixed(4)} s; gain ${result.validation.retainedGainS.toFixed(4)} s.`);
  return {id:c.key,trackId:c.track.id,vehicleId:c.vehicle.id,direction:c.direction,
    trackFingerprint:trackOptimizationFingerprint(c.track),vehicleFingerprint:vehicleOptimizationFingerprint(c.vehicle),
    setup:fine.setup,globalSetup:result.global.setup,legacyReferenceTimeS,
    referenceTimeS:result.reference.lapTimeS,globalTimeS:result.global.lapTimeS,optimizedTimeS:fine.lapTimeS,
    validation:{passed,spacingM:result.validation.spacingM,referenceTimeS:result.validation.reference.lapTimeS,
      globalTimeS:result.validation.global.lapTimeS,optimizedTimeS:dense.lapTimeS,retainedGainS:result.validation.retainedGainS,
      resolutionDifferenceS,minimumClearanceM:diag.minimumBoundaryClearanceM,maximumGripUsage:diag.maximumGripUsage,
      maximumForceViolation:diag.maximumConstraintViolationMps2,converged:diag.converged,continuous},
    search:{spatial:result.spatial,algorithmVersion:result.algorithmVersion,requestedBudgets:{global:result.settings.globalBudget,joint:result.settings.jointBudget,fine:result.settings.fineBudget},evaluations:result.statistics.evaluations,
      globalEvaluations:result.statistics.byStage.global,jointEvaluations:result.statistics.byStage.joint,
      fineEvaluations:result.statistics.byStage.fine,validationEvaluations:result.statistics.byStage.validation,
      rejected:result.statistics.rejected,elapsedMs:result.statistics.elapsedMs,stopReason:result.statistics.stopReason}};
}
async function writeReports(catalog:OptimizationCatalog){
  await atomicJson(resolve(reportRoot,'results.json'),catalog);
  await atomicJson(resolve(root,'public/optimization/results.json'),catalog);
  const columns=['track_id','vehicle_id','direction','previous_e31305b_s','current_default_s','global_search_s','optimized_s','saved_s','saved_percent','validation_0_5m_s','resolution_difference_s','minimum_clearance_m','maximum_grip_use','evaluations','stop_reason'];
  const rows=catalog.records.map(r=>[r.trackId,r.vehicleId,r.direction,r.legacyReferenceTimeS??'',r.referenceTimeS,r.globalTimeS,r.optimizedTimeS,r.referenceTimeS-r.optimizedTimeS,(r.referenceTimeS-r.optimizedTimeS)/r.referenceTimeS*100,r.validation.optimizedTimeS,r.validation.resolutionDifferenceS,r.validation.minimumClearanceM,r.validation.maximumGripUsage,r.search.evaluations,r.search.stopReason]);
  const csv=[columns,...rows].map(row=>row.map(v=>typeof v==='number'?v.toFixed(6):`"${String(v).replaceAll('"','""')}"`).join(',')).join('\n')+'\n';
  await writeFile(resolve(reportRoot,'results.csv'),csv);
  await writeFile(resolve(root,'public/optimization/results.csv'),csv);
}

if(args.includes('--help')){
  console.log('Run once per new/changed track: npm run optimize:tracks -- [--track ID] [--vehicle ID] [--direction forward|reverse|all] [--jobs 3]. Current matching records are reused. --force reruns selected cases; --check only checks coverage; --ready processes cases with cached spatial proposals; --quick is development-only and never writes the production catalog. Budgets: --global-budget N --joint-budget N --fine-budget N.');
}else if(value('--worker')){
  for(const key of value('--worker')!.split(',')){
  const c=cases.find(item=>item.key===key);if(!c)throw new Error('Unknown optimization case.');
  let lastSent=0,lastStage='';
  const onProgress:NonNullable<OptimizationOptions['onProgress']>=event=>{
    const now=performance.now();if(event.stage!==lastStage||now-lastSent>10000){process.send?.({type:'progress',key:c.key,event});lastSent=now;lastStage=event.stage;}
  };
  if(!quick){
    const {result,legacy,finalAudit}=searchPace(c,{...searchOptions,onProgress});
    process.send?.({type:'result',key:c.key,result,record:recordFor(c,result,legacy,finalAudit)});
  }else{
  const legacy=simulateLap(c.track,c.vehicle,defaultLineSetup(c.direction),{curvatureMode:'legacy-fitted'}).lapTimeS;
  const audits=new Map<string,TrajectoryAudit>();
  const result=optimizeLineSetup(c.track,c.vehicle,c.direction,{...searchOptions,validateCandidate:lap=>{
    const audit=auditTrajectory(c.track,c.vehicle,lap);audits.set(`${JSON.stringify(lap.setup)}|${lap.samples.length}`,audit);return audit.passed;
  },onProgress});
  const finalAudit=audits.get(`${JSON.stringify(result.optimized.setup)}|${Math.max(80,Math.ceil(c.track.lengthM/result.validation.spacingM))}`);
  if(!finalAudit)throw new Error('Final trajectory lacks its independent continuous audit.');
  process.send?.({type:'result',key:c.key,result,record:recordFor(c,result,legacy,finalAudit)});
  }
  }
  process.disconnect?.();
}else{
  // Own the catalog before reading its checkpoint. A prior job may finish just
  // before this one acquires the lock; its newly saved records must be retained.
  const releaseLock=args.includes('--check')?undefined:await acquireLock();
  try{
  const published=await loadCatalog();
  // Retain the last complete app catalog until every new record passes.
  // A failed solve is resumable, including across filtered invocations.
  const staged=!quick&&!args.includes('--check')&&existsSync(checkpointPath)?await loadCatalog(checkpointPath):undefined;
  const existing=staged?.modelVersion===MODEL_VERSION && staged.optimizerVersion===LINE_OPTIMIZER_VERSION?staged:published;
  const valid=cases.flatMap(c=>{const r=matching(c,existing);return r?[r]:[];});
  // Validate new elevated inputs early; independent cases retain deterministic results.
  const pending=requested.filter(c=>args.includes('--check')||!args.includes('--ready')||existsSync(resolve(root,'qa/pace/solutions',[c.track.id,c.direction,c.vehicle.id].join('-')+'.json'))).filter(c=>args.includes('--force')||!matching(c,existing,true)||quick)
    .sort((a,b)=>Number(b.direction==='forward')-Number(a.direction==='forward') ||
      Number(!!b.track.elevationProfile)-Number(!!a.track.elevationProfile));
  if(args.includes('--check')){
    if(pending.length)throw new Error(`Missing/stale optimized setups (${pending.length}): ${pending.map(c=>c.key).join(', ')}. Run npm run optimize:tracks.`);
    if(requested.length===cases.length)validateCompleteCatalog(existing);
    console.log(`Validated optimized setup coverage: ${requested.length}/${requested.length}; model ${MODEL_VERSION}; ${LINE_OPTIMIZER_VERSION}.`);
  }else if(!pending.length){
    console.log(`No pending searches among selected cases. ${valid.length}/${cases.length} current records.`);
  }else{
    if(!quick) {
      for(const stage of ['global','joint','fine'] as const) {
        if(requestedBudgets[stage]<OPTIMIZER_DEFAULT_BUDGETS[stage])throw new Error('Use --quick for reduced budgets. Production requires '+stage+' >= '+OPTIMIZER_DEFAULT_BUDGETS[stage]);
      }
      execFileSync(process.execPath,['--import','tsx','scripts/pace-input.ts'],{cwd:root,stdio:'inherit'});
    }
    const jobs=Math.max(1,Math.min(8,budget('--jobs',3)!));
    const catalog:OptimizationCatalog={format:OPTIMIZATION_CATALOG_FORMAT,schemaVersion:1,modelVersion:MODEL_VERSION,optimizerVersion:LINE_OPTIMIZER_VERSION,generatedAt:new Date().toISOString(),records:valid};
    let next=0,completed=0,failed=false;
    let saveQueue=Promise.resolve();
    console.log(`Calibrating ${pending.length} track/car/direction cases with ${jobs} workers${quick?' (development run)':''}.`);
    const run=async()=>{
      while(next<pending.length&&!failed){
        // Reuse the evaluator, compiled code and geometry between cases.
        // Bound the lifetime of large grids, then shorten the final batches
        // to spread the remaining work fairly. Each case checkpoints alone.
        const size=Math.min(6,Math.ceil((pending.length-next)/(2*jobs)));
        const batch=pending.slice(next,next+size);
        next+=batch.length;
        await new Promise<void>((accept,reject)=>{
          const workerArgs=['--import','tsx',fileURLToPath(import.meta.url),'--worker',batch.map(c=>c.key).join(',')];
          for(const flag of ['--global-budget','--joint-budget','--fine-budget'])if(value(flag))workerArgs.push(flag,value(flag)!);
          if(quick)workerArgs.push('--quick');
          const child=spawn(process.execPath,workerArgs,{cwd:root,stdio:['ignore','pipe','pipe','ipc']});
          let received=0,errors='';child.stderr.on('data',chunk=>{errors+=chunk.toString();});
          child.stdout.on('data',chunk=>process.stdout.write(chunk));
          child.on('message',(message:any)=>{
            const c=batch[received];
            if(!c || message.key!==c.key || (message.type==='result'&&message.record?.id!==c.key)){
              errors+='Unexpected optimization case '+String(message.key);
              failed=true;
              child.kill();
              return;
            }
            if(message.type==='progress')console.log(`${c.key}: ${message.event.stage}, ${message.event.evaluations} evaluations, ${message.event.bestLapTimeS.toFixed(3)} s at ${message.event.spacingM} m.`);
            if(message.type==='result'){
              received++;completed++;
              const record=message.record as OptimizationCatalogRecord;
              console.log(`[${completed}/${pending.length}] ${c.key}: ${record.referenceTimeS.toFixed(3)} → ${record.globalTimeS.toFixed(3)} → ${record.optimizedTimeS.toFixed(3)} s; saved ${(record.referenceTimeS-record.optimizedTimeS).toFixed(3)} s.`);
              saveQueue=saveQueue.then(async()=>{
                await atomicJson(resolve(reportRoot,quick?'development':'cases',`${c.track.id}--${c.vehicle.id}--${c.direction}.json`),{record,result:message.result});
                if(!quick){catalog.records=catalog.records.filter(r=>r.id!==record.id).concat(record).sort((a,b)=>a.id.localeCompare(b.id));catalog.generatedAt=new Date().toISOString();await atomicJson(checkpointPath,catalog);}
              });
            }
          });
          child.on('error',error=>{failed=true;reject(error);});
          child.on('exit',code=>{if(code!==0||received!==batch.length){failed=true;reject(new Error(`Optimization failed for ${batch[received]?.key??batch[batch.length-1].key}: ${errors||`exit ${code}`}`));}else accept();});
        });
      }
    };
    const outcomes=await Promise.allSettled(Array.from({length:Math.min(jobs,pending.length)},run));await saveQueue;
    for(const outcome of outcomes)if(outcome.status==='rejected')throw outcome.reason;
    if(!quick && catalog.records.length===cases.length){
      const complete=validateCompleteCatalog(catalog);
      await atomicJson(catalogPath,complete);
      await writeReports(complete);
      unlinkSync(checkpointPath);
    }
    console.log(`Finished ${completed} cases; ${quick?'development results only':`${catalog.records.length}/${cases.length} production records available`}.`);
  }
  }finally{releaseLock?.();}
}
