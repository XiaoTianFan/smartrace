// CPU from a validated setup to an interpolated first frame and section table.
// Both approaches receive identical stock inputs. The file is already local,
// so this does not measure WAN, DOM, GPU or site-wide frame rates.
import { register } from 'tsx/esm/api';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { performance } from 'node:perf_hooks';
register();
const { tracks } = await import('../src/data/index.ts');
const { simulateLap, compareLapResults, sampleLapAtTime, vehicleProfiles } = await import('../src/model/index.ts');
const { computeRacingApexes } = await import('../src/lib/racingApex.ts');
const { optimizationRecordFor } = await import('../src/lib/optimizedDefaults.ts');
const { getStockLap, replayLaps } = await import('../src/lib/replayLaps.ts');
const { lineSamples } = await import('../src/model/lineSeries.ts');

const originalFetch = globalThis.fetch;
// Same compressed files as the Vercel response. Include the disk read,
// decompression and Response copy on every cold run, even on a warm OS cache.
globalThis.fetch = async path => new Response(gunzipSync(readFileSync('public' + path)));
const median = a => { const b = [...a].sort((x,y)=>x-y); return (b[Math.floor((b.length-1)/2)] + b[Math.floor(b.length/2)])/2 };
const cases = [
  ['indy-sport-historic','aeroFormula','forward'],
  ['cota-gp','touringRWD','forward'],
  ['spa-francorchamps-gp','aeroFormula','reverse'],
  ['yas-marina-gp','momentumFWD','forward'],
];
const rows=[];
try {
  for (const [id,car,direction] of cases) {
    const original = tracks.find(t=>t.id===id);
    const vehicle = vehicleProfiles.find(v=>v.id===car);
    const record = optimizationRecordFor(original,vehicle,direction);
    const setup = record.setup, copy = structuredClone(setup);
    const before = [], after = [], retained = [], plotted=[], single=[];
    // Warm the decoder, compilation and the local filesystem.
    const warm = await getStockLap(original,vehicle,record);
    assert.ok(warm);
    sampleLapAtTime(warm,0);
    lineSamples(warm);
    const frame = (track,base,candidate) => {
      const comparison = compareLapResults(base,candidate);
      const lap = comparison.candidate;
      const apexes = computeRacingApexes(track,lap);
      const first = sampleLapAtTime(lap,0);
      if (base !== candidate) sampleLapAtTime(base,0);
      return [comparison.deltaTimeS,lap.lapTimeS,first.speedKph,...apexes.map(a=>a.timeS)];
    };
    const count = Number(process.env.TRIALS || 5);
    for (let i=0;i<count;i++) {
      // A different track identity on each trial prevents reusing a solution
      // left behind by a prior trial. Within a study the baseline is reused.
      const a = structuredClone(original), b = structuredClone(original);
      const start = performance.now();
      const base=simulateLap(a,vehicle,setup);
      const firstSolve=performance.now();
      const candidate=simulateLap(a,vehicle,copy);
      const reference = frame(a,base,candidate);
      const baselinePlot=lineSamples(candidate);
      const end = performance.now();
      const stock = await getStockLap(b,vehicle,record);
      assert.ok(stock);
      const solve = replayLaps(b,vehicle,stock);
      const current=solve(copy);
      const actual = frame(b,solve(setup),current);
      const decoded = performance.now();
      const currentPlot=lineSamples(current);
      const ready = performance.now();
      const rounds = 40;
      for (let j=0;j<rounds;j++){
        frame(b,solve(setup),solve(copy));
        lineSamples(current);
      }
      retained.push((performance.now()-ready)/rounds);
      single.push(firstSolve-start);
      before.push(end-start);
      after.push(decoded-end);
      plotted.push(ready-end);
      assert.deepEqual(actual,reference);
      assert.equal(baselinePlot.length,currentPlot.length);
      const keys=Object.keys(currentPlot[0]);
      assert.ok(!keys.includes('friction'));
      for(let k=0;k<currentPlot.length;k++)for(const field of keys){
        if(!Object.is(baselinePlot[k][field],currentPlot[k][field]))
          assert.fail(id+' plot mismatch at '+k+' for '+field);
      }
    }
    const row = {id,car,direction,trials:count,solverMs:+median(before).toFixed(2),
      localFileMs:+median(after).toFixed(2),inMemoryMs:+median(retained).toFixed(3),
      factor:+(median(before)/median(after)).toFixed(1),
      localWithPlotMs:+median(plotted).toFixed(2),plotFactor:+(median(before)/median(plotted)).toFixed(1),
      singleSolverMs:+median(single).toFixed(2),singleToPlotFactor:+(median(single)/median(plotted)).toFixed(1)};
    rows.push(row);
    console.log(JSON.stringify(row));
  }
} finally {
  globalThis.fetch = originalFetch;
}
for(const key of ['factor','plotFactor','singleToPlotFactor']){
  console.log('Node',process.version,'median',key,median(rows.map(x=>x[key])).toFixed(2)+'x');
}
