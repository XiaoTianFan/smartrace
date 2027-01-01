import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roadTables,telemetryTables,partitionStudies} from '../scripts/pack-studies';
import {studyData} from '../src/lib/studyData';
import {setupFingerprint,type OptimizationCatalog} from '../src/model/optimizationCatalog';
import fields from '../src/data/qualifying.json';

const source:OptimizationCatalog=JSON.parse(readFileSync('src/data/optimized-setups.json','utf8'));
const {prepare,...data}=studyData;
const {road,signals}=partitionStudies(source,data);
test('production charts page all corners, onboards and position priors by the exact layout',()=>{
  assert.equal(prepare('yas-marina-gp',false),undefined);
  assert.equal(road.size,new Set(source.records.map(r=>r.trackId)).size);
  const combined:Record<string,Record<string,unknown>>={};
  for(const [layout,page] of road){
    assert.ok(page.schedule[layout+'/forward']&&page.schedule[layout+'/reverse']);
    const keys=source.records.filter(r=>r.trackId===layout).map(r=>setupFingerprint(r.setup));
    assert.ok(Object.keys(page.arcs).every(k=>keys.includes(k)));
    for(const [k,items] of Object.entries(page)){
      assert.ok(Object.hasOwn(roadTables,k));
      Object.assign(combined[k]??={},items);
    }
    if(page.onboards)assert.deepEqual(Object.keys(page.onboards),[layout]);
  }
  for(const k of Object.keys(roadTables))assert.deepEqual(combined[k],data[k as keyof typeof roadTables]);
  assert.throws(()=>partitionStudies(source,{...data,arcs:{'stale-setup':[]}}),/Missing layout/);
});

test('full-lap telemetry downloads only accompany a field with curves and keep the two Yas routes distinct',()=>{
  const eligible=Object.entries(fields).filter(([,v])=>'peakKph' in v&&(!('curveYears' in v)||v.curveYears!=='')).map(([k])=>k.split('/')[0]);
  assert.deepEqual(new Set(signals.keys()),new Set(eligible));
  const combined:Record<string,Record<string,unknown>>={};
  for(const [layout,page] of signals){
    const primary=fields[(layout+'/aeroFormula') as keyof typeof fields];
    const reference=layout+('newGeneration' in primary&&primary.newGeneration?'-2026':'');
    assert.ok(page.curves[reference]&&page.stops[reference],reference);
    for(const [k,items] of Object.entries(page)){
      assert.ok(Object.hasOwn(telemetryTables,k));
      Object.assign(combined[k]??={},items);
      assert.ok(Object.keys(items).every(id=>id===layout||id===layout+'-2026'));
    }
  }
  for(const k of Object.keys(telemetryTables))assert.deepEqual(combined[k],data[k as keyof typeof telemetryTables]);
  assert.throws(()=>partitionStudies(source,{stats:{'yas-marina-gp-2000':[]}}),/Missing layout/);
});
