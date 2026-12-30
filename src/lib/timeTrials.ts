import {setupFingerprint,type OptimizationCatalogRecord} from '../model/optimizationCatalog';
import {applyArc,type ArcOption} from './cornerArc';

export type TimeTrial={
  seed:string;
  fit:string;
  changes:(Pick<ArcOption,'start'|'patch'|'turn'>&{fraction:number})[];
  times:number[];
  savings:number[];
  clearance:number;
  rate:number;
};
export type TimeTrials=Record<string,TimeTrial>;

/** Extra lap-time trials never become default racing lines. Verify the
 * underlying case, starting line, patches and all three resolution checks.
 * The initial time search stays available even if the local trial is stale. */
export function reviewedTimeTrial(record:OptimizationCatalogRecord,table:TimeTrials){
  const item=table[setupFingerprint(record.setup)];
  if(!item||!Array.isArray(item.times)||item.times.length!==3||
      !Array.isArray(item.savings)||item.savings.length!==3||
      !Array.isArray(item.changes)||!item.changes.length||
      !item.changes.every(c=>c&&typeof c.turn==='string'&&[.125,.375,.625,1].includes(c.fraction))||
      !Number.isFinite(item.rate)||item.rate<=0||!Number.isFinite(item.clearance)||
      Math.max(...item.savings)-Math.min(...item.savings)>.015001||
      !(item.clearance>=.25)||!item.times.every(t=>Number.isFinite(t)&&t>0)||
      !item.savings.every(v=>Number.isFinite(v)&&v>=.005))return;
  const first=record.search.spatial?.fastest;
  const prior=first?.lapTimeS??record.optimizedTimeS;
  const dense=first?.validationTimeS??record.validation.optimizedTimeS;
  if(Math.abs(prior-item.times[0]-item.savings[0])>.000002||
    Math.abs(dense-item.times[1]-item.savings[1])>.000002)return;
  const seed=[record.setup,first?.setup].find(x=>x&&setupFingerprint(x)===item.seed);
  if(!seed)return;
  try{
    const setup=item.changes.reduce((line,c)=>applyArc(line,c),seed);
    if(setupFingerprint(setup)===item.fit)
      return {setup,lapTimeS:item.times[0],validationTimeS:item.times[1],details:item};
  }catch{/* A malformed optional patch cannot replace the original search result. */}
}
