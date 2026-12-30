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
const metadata=JSON.parse(readFileSync('tools/pace/onboards.json','utf8'));
const car=vehicleProfiles.find(c=>c.id==='aeroFormula')!;
const field=sections as Record<string,{year:number;driver:string;role:string;seconds:number}[]>;
const results:Record<string,unknown[]>={};
const table:string[]=[];
for(const [key,clips] of Object.entries(field))for(const clip of clips){
  if(clip.role!=='guide')continue;
  const name=Object.keys(metadata).find(k=>metadata[k].layout===key&&metadata[k].year===clip.year)!;
  const path='qa/pace/drivers/'+name+'-fit.json';
  if(!existsSync(path)&&partial)continue;
  const current=optimizationRecordFor(tracks.find(t=>t.id===key)!,car,'forward',catalog);
  const {driver,year,base,fit,corners,proof,result,baseline,referenceS,attempts,layout}=JSON.parse(readFileSync(path,'utf8'));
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
  (results[key]??=[]).push({year,driver,base,fit,corners,seconds:Number(result.seconds.toFixed(3)),edits});
  for(const [variant,row] of [['default',baseline],['fit',result]]){
    const out={layout,clip:name,variant,referenceS,...row,edits:variant==='fit'?edits:0,
      attempts:variant==='fit'?attempts:0,
      denseS:variant==='fit'?proof.denseS:current.validation.optimizedTimeS,
      clearanceM:variant==='fit'?proof.clearanceM:current.validation.continuous.minimumClearanceM};
    if(!table.length)table.push(Object.keys(out).join(','));
    table.push(Object.values(out).map(v=>typeof v==='number'?+v.toFixed(5):v??'').join(','));
  }
}
writeFileSync('src/data/driver-fits.json',JSON.stringify(results)+'\n');
writeFileSync('docs/pace/driver-fits.csv',table.join('\n')+'\n');
console.log((table.length-1)/2,'eligible Formula fits');
