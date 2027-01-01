/** Paired section times for the published Formula laps. Use exactly the
 * clock code, stock replay and source choices in the Time gap chart.
 * The results never feed the road, car calibration or line search. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {tracks} from '../src/data';
import ids from '../src/data/elapsed-index.json';
import summaries from '../src/data/qualifying.json';
import {vehicleProfiles} from '../src/model/vehicles';
import {compareClocks,intervalSensitivity,modelClock,readClocks,selectClocks,type LapClock} from '../src/lib/elapsed';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';

const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const data:string[]=[];
for(const id of ids){
  const track=tracks.find(t=>t.id===id)!;
  const record=optimizationRecordFor(track,car,'forward');
  assert.ok(record,id);
  const binary=gunzipSync(readFileSync('public'+replayPath(record)));
  const {lap}=unpackReplay(Uint8Array.from(binary).buffer,track,car,record);
  const page=await readClocks(id);
  assert.equal(page.length,track.lengthM);
  const field=summaries[(id+'/aeroFormula') as keyof typeof summaries];
  const reference=selectClocks(page,{year:'newGeneration' in field&&field.newGeneration?2026:undefined});
  assert.equal(reference.length,field.n,id);
  const n=reference[0].dt.length;
  const model=modelClock(lap,n,0);
  const check=(rows:LapClock[])=>compareClocks(model,rows,0,n)!;
  const clock=check(reference);
  assert.equal(clock.observed[n],field.lapS[2],id);
  assert.ok(Math.abs(clock.model[n]-record.optimizedTimeS)<1e-7,id);
  const years=[...new Set(reference.map(r=>r.year))].sort();
  const perYear=years.map(year=>check(reference.filter(r=>r.year===year)));
  const metres=(i:number)=>i*page.length/n;
  const seconds=(s:number)=>s.toFixed(6);
  for(const [i,interval] of clock.windows.entries()){
    const {start,end,time,median,seconds:delta}=interval;
    assert.equal(start,i);
    // Keep this road segment fixed and move the reference one bin in
    // either direction to flag sensitivity to clock registration.
    const shifted=intervalSensitivity(clock.windows,i)!.offsets;
    const deltaText=(gap:number|null)=>gap===null?'':seconds(gap);
    const byYear=perYear.map(c=>c.windows[i].seconds);
    const row={
      track:id,years:years.join('+'),laps:reference.length,
      fromM:metres(start).toFixed(2),toM:metres(end).toFixed(2),
      modelS:seconds(time),fieldS:seconds(median),gapS:seconds(delta),
      elapsedGapS:seconds(clock.gap[end]),
      minYearGapS:seconds(Math.min(...byYear)),maxYearGapS:seconds(Math.max(...byYear)),
      fieldEarlierGapS:deltaText(shifted[0]),fieldLaterGapS:deltaText(shifted[2]),
      marker:interval===clock.gain?'gain':interval===clock.loss?'loss':'',
    };
    if(!data.length)data.push(Object.keys(row).join(','));
    data.push(Object.values(row).join(','));
  }
}
writeFileSync('docs/pace/season26/time-gaps.csv',data.join('\n')+'\n');
console.log(ids.length,'circuits',data.length-1,'paired intervals');
