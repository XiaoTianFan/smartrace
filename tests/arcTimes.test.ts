import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import raw from '../src/data/time-options.json';
import arcs from '../src/data/corner-arcs.json';
import {reviewedTimeTrial,type TimeTrials} from '../src/lib/timeTrials';
import type {ArcCatalog} from '../src/lib/cornerArc';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {setupFingerprint} from '../src/model/optimizationCatalog';
import {simulateLap} from '../src/model/engine';
import {vehicleProfiles} from '../src/model/vehicles';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {optimizationLapIsFeasible} from '../src/model/optimizer';
import {maxSlew} from '../src/model/steeringLimits';

const table:TimeTrials=raw;
const radius:ArcCatalog=arcs;
const spa=tracks.find(t=>t.id==='spa-francorchamps-gp')!;
const gt=vehicleProfiles.find(v=>v.id==='touringRWD')!;
const record=optimizationRecordFor(spa,gt,'forward')!;
const key=setupFingerprint(record.setup);
const trial=table[key];

test('local radius changes are opt-in and cannot silently replace a different or stale search',()=>{
  const review=reviewedTimeTrial(record,table)!;
  assert.ok(review&&record.search.spatial?.fastest);
  assert.ok(review.lapTimeS<record.search.spatial.fastest.lapTimeS-.11);
  assert.notEqual(setupFingerprint(review.setup),key);
  assert.deepEqual(trial.changes.map(c=>c.turn),['T3','T10','T17']);
  assert.equal(reviewedTimeTrial({...record,setup:{...record.setup,gripScale:.96}},table),undefined);
  for(const edit of [{fit:'wrong'},{seed:'wrong'},{times:[0,0,0]},{savings:[.11,.11,.002]},
    {savings:[.113886,.117098,1]}, {clearance:.249},{changes:[]},{rate:NaN},
    {changes:[{...trial.changes[0],patch:'aaaa'}]}, {changes:[{...trial.changes[0],start:-1}]},
    {changes:[{...trial.changes[0],fraction:2}]}]){
    assert.equal(reviewedTimeTrial(record,{[key]:{...trial,...edit}}),undefined);
  }
  assert.equal(setupFingerprint(record.setup),key);
});

test('every extra time trial loads only on the correct circuit and stays quicker at both runtime resolutions',()=>{
  const remaining=new Set(Object.keys(table));
  for(const track of tracks)for(const car of vehicleProfiles)for(const direction of ['forward','reverse'] as const){
    const r=optimizationRecordFor(track,car,direction)!;
    const result=reviewedTimeTrial(r,table);
    if(!result)continue;
    const stock=setupFingerprint(r.setup);
    assert.ok(remaining.delete(stock));
    assert.equal(result.setup.direction,direction);
    assert.equal(result.setup.spline!.trackId,track.id);
    assert.equal(result.details.fit,setupFingerprint(result.setup));
    const turns=new Set();
    for(const change of result.details.changes){
      const original=radius[stock].find(a=>a.turn===change.turn)!;
      assert.ok(original&&!turns.has(change.turn));
      assert.equal(change.start,original.start);
      assert.equal(change.patch.length,original.patch.length);
      turns.add(change.turn);
    }
    for(const [i,spacingM] of [1,.5].entries()){
      const lap=simulateLap(track,car,result.setup,{spacingM});
      const check=auditTrajectory(track,car,lap,{spacingM});
      assert.ok(check.passed&&optimizationLapIsFeasible(lap),r.id);
      assert.ok(check.minimumClearanceM>=.25&&check.minimumClearanceM>=result.details.clearance-1e-6,r.id);
      assert.ok(Math.abs(lap.lapTimeS-result.details.times[i])<1e-6,r.id);
      assert.ok(maxSlew(lap)<result.details.rate+1e-6,r.id);
    }
    assert.equal(setupFingerprint(r.setup),stock);
  }
  assert.equal(remaining.size,0);
});
