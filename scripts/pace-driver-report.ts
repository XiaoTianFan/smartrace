/** Link optional slider fits to the exact validated setups they modify.
 * The time-search catalogue does not depend on this report. */
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {setupFingerprint,type OptimizationCatalog} from '../src/model/optimizationCatalog';
import {optimizationResolutionIsStable} from '../src/model/optimizer';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import sections from '../src/data/onboard-sections.json';

const partial=process.argv.includes('--partial');
const catalog:OptimizationCatalog|undefined=process.env.PACE_CATALOG?
  JSON.parse(readFileSync(process.env.PACE_CATALOG,'utf8')):undefined;
import {eligibleClips as metadata,calendarClips,driverSignature} from './driver-sources';
const calendar=process.argv.includes('--calendar');
const prior=calendar?JSON.parse(readFileSync('docs/pace/season26/previous-fits.json','utf8')).records:{};
const car=vehicleProfiles.find(c=>c.id==='aeroFormula')!;
const field=sections as Record<string,{year:number;driver:string;role:string;seconds:number}[]>;
const results:Record<string,unknown[]>={};
const table:string[]=[];
const zonePath='qa/pace/braking-trials/verified.json';
type Patch={turn:string;fit:string;change:Record<string,number>;seconds:number;delay:number};
const patches:Record<string,{base:string;signature:string;zones:Patch[]}>=existsSync(zonePath)&&process.argv.includes('--with-braking')?
  JSON.parse(readFileSync(zonePath,'utf8')):{};
if(process.argv.includes('--with-braking')&&Object.keys(patches).length!==19)
  throw new Error('Run the independent braking trial checks first.');
for(const [key,clips] of Object.entries(field))for(const clip of clips){
  if(clip.role!=='guide'||clip.year>=2026)continue;
  const name=Object.keys(metadata).find(k=>metadata[k].layout===key&&metadata[k].year===clip.year)!;
  const path='qa/pace/drivers/'+name+'-fit.json';
  // Keep the original ten fits reproducible without fetching the earlier
  // study's camera, timing and archive inputs or overwriting its reports.
  const archived=calendar&&!calendarClips.includes(name);
  if(!archived&&!existsSync(path)&&partial)continue;
  const current=optimizationRecordFor(tracks.find(t=>t.id===key)!,car,'forward',catalog);
  const input=archived?prior[name]:JSON.parse(readFileSync(path,'utf8'));
  const {driver,year,base,fit,corners,proof,result,baseline,referenceS,attempts,layout}=input;
  if(!archived&&current){
    const target=JSON.parse(readFileSync('qa/pace/drivers/'+name+'.json','utf8'));
    if(input.signature!==driverSignature('pace-fit',target,current))
      throw new Error('Stale driver inputs at '+name);
    if(process.argv.includes('--with-braking')&&calendarClips.includes(name)&&
        patches[name]?.signature!==driverSignature('season-braking',target,current))
      throw new Error('Stale braking targets at '+name);
  }
  if(!current||year!==clip.year||driver!==clip.driver||metadata[name].role!=='guide'||
    Math.abs(referenceS-clip.seconds)>.00051||key!==layout||base!==setupFingerprint(current.setup)||
    fit!==setupFingerprint({...current.setup,corners})||!optimizationResolutionIsStable(result.seconds,proof.denseS)||
    Math.abs(baseline.seconds-current.optimizedTimeS)>1e-7||!(proof.clearanceM>=.25&&
      result.cost<baseline.cost&&result.speed<baseline.speed&&result.throttle<baseline.throttle&&
      result.brake<=baseline.brake&&result.bands>=baseline.bands&&result.missed<=baseline.missed&&
      result.minKph<=baseline.minKph&&(result.wheel??0)<=(baseline.wheel??0)&&
      Math.abs(result.seconds-referenceS)<=Math.max(.25,Math.abs(baseline.seconds-referenceS))))
    throw new Error('Driver fit is stale or unverified at '+name);
  const edits=Object.values(corners as Record<string,object>).reduce((n,row)=>n+Object.keys(row).length,0);
  const group=patches[name];
  if(group&&(base!==group.base||group.zones.some(z=>{
    const edited={...current.setup,corners:{...current.setup.corners,[z.turn]:z.change}};
    return setupFingerprint(edited)!==z.fit||Math.abs(z.seconds-current.optimizedTimeS-z.delay)>.0011;
  })))throw new Error('Stale braking trial at '+name);
  (results[key]??=[]).push({year,driver,base,fit,corners,seconds:Number(result.seconds.toFixed(3)),edits,
    ...(group?.zones.length?{zones:group.zones}:{})});
  for(const [variant,row] of [['default',baseline],['fit',result]]){
    const out={layout,clip:name,variant,referenceS,...row,edits:variant==='fit'?edits:0,
      attempts:variant==='fit'?attempts:0,
      denseS:variant==='fit'?proof.denseS:current.validation.optimizedTimeS,
      clearanceM:variant==='fit'?proof.clearanceM:current.validation.continuous.minimumClearanceM};
    if(!table.length)table.push(Object.keys(out).join(','));
    table.push(Object.values(out).map(v=>typeof v==='number'?+v.toFixed(5):v??'').join(','));
  }
}
if(!partial&&(table.length-1)/2!==Object.keys(metadata).length)throw new Error('Incomplete driver table.');
writeFileSync('src/data/driver-fits.json',JSON.stringify(results)+'\n');
writeFileSync('docs/pace/driver-fits.csv',table.join('\n')+'\n');
console.log((table.length-1)/2,'eligible Formula fits');
