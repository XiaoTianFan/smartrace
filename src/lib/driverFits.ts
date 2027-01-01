import {studyData} from './studyData';
import {setupFingerprint} from '../model/optimizationCatalog';
import type {LineSetup,LineParameters} from '../model/schema';

interface Zone {
  fit:string;
  turn:string;
  change:Partial<LineParameters>;
  before:number;
  after:number;
  observed:number;
  seconds:number;
  delay:number;
}

interface Fit {
  zones?:Zone[];
  year:number;
  driver:string;
  base:string;
  fit:string;
  edits:number;
  seconds:number;
  // JSON imports infer absent turn keys on the other drivers as optional.
  corners:Partial<LineSetup['corners']>;
}
const catalog:Record<string,Fit[]>=studyData.fits;

function definedCorners(value:Fit['corners']):value is LineSetup['corners']{
  return Object.values(value).every(row=>row!==undefined&&row!==null);
}

/** Only validated anchors and pedal inputs. Never load a saved speed trace
 * from the measured lap. A changed track or car will have no matching base. */
export function matchedFits(stock?:LineSetup) {
  const id=stock?.spline?.trackId;
  if(!id||!stock||stock.direction!=='forward')return [];
  const base=setupFingerprint(stock);
  return (catalog[id]??[]).flatMap(r=>{
    if(r.base!==base||!definedCorners(r.corners))return [];
    const setup={...stock,corners:r.corners};
    if(setupFingerprint(setup)!==r.fit)return [];
    const turns=(r.zones??[]).flatMap(z=>{
      const edited={...stock,corners:{...stock.corners,[z.turn]:z.change}};
      return setupFingerprint(edited)===z.fit?[{...z,setup:edited}]:[];
    });
    return [{...r,setup,turns}];
  });
}

/** Choose chronologically, before looking at the comparison lap's pace.
 * A field can be checked against the most recent earlier guide. Named
 * drivers can also try an exact fit when that source lap was a guide. */
export function fitForReference(fits:ReturnType<typeof matchedFits>,year?:number,driver?:string){
  if(!year||year>=2026)return;
  const direct=driver&&fits.find(f=>f.driver===driver&&f.year===year);
  if(direct)return direct;
  let prior:typeof fits[number]|undefined;
  for(const fit of fits)if(fit.year<year&&(!prior||fit.year>prior.year))prior=fit;
  return prior;
}
