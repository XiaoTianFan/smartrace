/** Allow only predeclared guide laps. Existing circuit studies exclude
 * 2025 comparisons. For the expanded circuits use the single guide in
 * reference.json, with the comparison film and all 2026 laps excluded. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setupFingerprint,type OptimizationCatalogRecord} from '../src/model/optimizationCatalog';

type Clip={layout:string;role:string;year:number;driver:string};
const read=(name:string)=>JSON.parse(readFileSync(name,'utf8'));
const legacy:Record<string,Clip>=read('tools/pace/onboards.json');
const additions:Record<string,Pick<Clip,'year'|'driver'>>=read('data-sources/season26/reference.json');
export const eligibleClips:Record<string,Clip>=Object.fromEntries(
  Object.entries(legacy).filter(([,c])=>c.role==='guide'&&c.year<2025));
export const calendarClips:string[]=[];
for(const [layout,{year,driver}] of Object.entries(additions)){
  if(year===2026)continue;
  if(year!==2025&&year!==2024)throw new Error('Unrecognized guide year at '+layout);
  const key=layout.replace(/-gp$/,'')+'-'+year;
  eligibleClips[key]={layout,year,driver,role:'guide'};
  calendarClips.push(key);
}

/** A new clock registration or lane annotation can leave the base lap
 * unchanged. Include all driver inputs in the offline result identity. */
export function driverSignature(script:'pace-fit'|'season-braking',target:unknown,record:OptimizationCatalogRecord){
  return createHash('sha256').update(readFileSync('scripts/'+script+'.ts')).update(JSON.stringify([
    target,setupFingerprint(record.setup),record.trackFingerprint,record.vehicleFingerprint,record.optimizedTimeS,
  ])).digest('hex');
}
