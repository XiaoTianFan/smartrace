/** Publish the separate radius sweep with its complete stock-line identity.
 * Read the independently timed quarter-metre comparisons from pace-arc-times.sh. */
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {setupFingerprint,type OptimizationCatalog} from '../src/model/optimizationCatalog';
import {reviewedTimeTrial,type TimeTrial,type TimeTrials} from '../src/lib/timeTrials';
import type {ArcCatalog} from '../src/lib/cornerArc';

const read=<T>(p:string):T=>JSON.parse(readFileSync(p,'utf8'));
const {records}=read<OptimizationCatalog>('src/data/optimized-setups.json');
const arcs=read<ArcCatalog>('src/data/corner-arcs.json');
const partial=process.argv.includes('--partial');
const sweep=['track,car,direction,corner,fraction,deltaS'];
const cases=['track,car,direction,attempts,defaultS,priorS,start,turns,lap1,lap05,lap025,gain1,gain05,gain025,clearanceM,wheelRate,fit'];
const table:TimeTrials={};
for(const r of records){
  const name='qa/pace/arc-times/'+r.id.replaceAll('/','.')+'.json';
  if(!existsSync(name)&&partial)continue;
  const trial=read<{stock:string;id:string;attempts:number;ref:number;winner?:Omit<TimeTrial,'seed'>&{seed:'default'|'time'};
    samples:{turn:string;fraction:number;deltaS:number|null}[]}>(name);
  assert.equal(r.id,trial.id);
  const stock=setupFingerprint(r.setup);
  assert.equal(trial.stock,stock);
  const first=r.search.spatial?.fastest;
  assert.equal(trial.ref,first?.lapTimeS??r.optimizedTimeS);
  assert.equal((arcs[stock]?.length??0)*4,trial.samples.length);
  const signature=[r.trackId,r.vehicleId,r.direction];
  for(const s of trial.samples)sweep.push([...signature,s.turn,s.fraction,s.deltaS].join(','));
  const proof:(string|number)[]=[...signature,trial.attempts,r.optimizedTimeS.toFixed(6),trial.ref.toFixed(6)];
  const win=trial.winner;
  if(win){
    const origin=win.seed==='default'?r.setup:first!.setup;
    table[stock]={...win,seed:setupFingerprint(origin)};
    const verified=reviewedTimeTrial(r,table);
    assert.ok(verified,'Invalid result for '+r.id);
    proof.push(win.seed,win.changes.map(c=>c.turn+'@'+c.fraction).join(' '),
      ...win.times,...win.savings,win.clearance,win.rate,win.fit);
  }
  cases.push([...proof,...Array(17-proof.length).fill('')].join(','));
}
if(!partial){
  assert.equal(cases.length,records.length+1);
  writeFileSync('docs/pace/time-trials.csv',cases.join('\n')+'\n');
  writeFileSync('docs/pace/radius-sweep.csv',sweep.join('\n')+'\n');
}
writeFileSync(partial?'qa/pace/time-options-preview.json':'src/data/time-options.json',JSON.stringify(table)+'\n');
console.log(cases.length-1,'setups',sweep.length-1,'changes',Object.keys(table).length,'verified improvements');
