import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {vehicleProfiles,simulateLap} from '../src/model';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {reviewedTimeTrial,type TimeTrials} from '../src/lib/timeTrials';
import {roadPosition} from '../src/lib/roadPosition';
import {lineChoiceFor} from '../src/components/LineChoices';
import trials from '../src/data/time-options.json';
import checks from '../src/data/line-checks.json';

test('both displayed presets reproduce the lap time, edge use and film checks for each new circuit',()=>{
  const venues=tracks.filter(t=>t.conditions);
  const car=vehicleProfiles.find(c=>c.id==='aeroFormula')!;
  assert.equal(Object.keys(checks).length,venues.length);
  for(const track of venues){
    const record=optimizationRecordFor(track,car,'forward')!;
    const fast=reviewedTimeTrial(record,trials as TimeTrials)??record.search.spatial!.fastest!;
    const check=lineChoiceFor(record,fast.lapTimeS)!;
    assert.ok(check,track.id);
    assert.equal(check.role,track.id==='madrid-gp'?'guide':'check');
    assert.ok(check.fast.time<check.stock.time);
    assert.equal(lineChoiceFor(record,fast.lapTimeS-.1),undefined);
    assert.equal(lineChoiceFor({...record,direction:'reverse'},fast.lapTimeS),undefined);
    assert.equal(lineChoiceFor({...record,vehicleId:'touringRWD'},fast.lapTimeS),undefined);
    for(const [setup,expected] of [[record.setup,check.stock],[fast.setup,check.fast]] as const){
      const lap=simulateLap(track,car,setup);
      assert.ok(Math.abs(lap.lapTimeS-expected.time)<.00051);
      const road=roadPosition(lap,check.year)!;
      assert.equal(road.clip?.url,check.url);
      assert.equal(road.clip?.driver,check.driver);
      const {nearPct,hits,observations}=road.usage(0,1,1,car.widthM);
      assert.equal(hits,expected.matches,track.id);
      assert.equal(observations,check.samples);
      assert.ok(Math.abs(nearPct-expected.edge)<.051,track.id);
      const side=road.clip!.points.filter(p=>p[1]);
      assert.equal(side.length,expected.sideCount);
      const agrees=side.filter(([s,marker])=>{
        const p=s*road.n/road.length;
        const fraction=(i:number)=>{
          const row=road.at(i/road.n);
          return row.offset/((row.offset>=0?row.left:row.right)-car.widthM/2);
        };
        const i=Math.floor(p);
        return marker*((1-p+i)*fraction(i)+(p-i)*fraction(i+1))>0;
      });
      assert.equal(agrees.length,expected.side,track.id);
    }
  }
});
