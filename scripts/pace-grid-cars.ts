/** Diagnose parameter tradeoffs on exactly the same lines for all trials.
 * Generate the parameter file with tools/pace/calibrate.py --prepare. */
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import fields from '../src/data/qualifying.json';
import events from '../src/data/class-events.json';
import {vehicleProfiles} from '../src/model/vehicles';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {sampleLapAtProgress,simulateLap} from '../src/model/engine';
import {optimizationLapIsFeasible} from '../src/model/optimizer';
import type {VehicleProfile} from '../src/model/schema';

const root=process.argv[2]??'qa/pace';
const cases=JSON.parse(readFileSync(root+'/scenarios.json','utf8')) as Record<string,Partial<VehicleProfile>[]>;
const stations=['finish','int1','int2','int3','trap'] as const;
const out=['car,test,layout,time,peak,'+stations.join(',')];
const source=process.env.PACE_CATALOG?JSON.parse(readFileSync(process.env.PACE_CATALOG,'utf8')):undefined;
for(const key of Object.keys(fields)){
  const [trackId,id]=key.split('/');
  if(!cases[id])continue;
  const car=vehicleProfiles.find(c=>c.id===id)!;
  const track=tracks.find(t=>t.id===trackId)!;
  const row=optimizationRecordFor(track,car,'forward',source);
  assert.ok(row);
  const markers:Partial<Record<typeof stations[number],number>>=events[key as keyof typeof events]?.[0].gates??{};
  let length=0;
  for(const [i,params] of [{},...cases[id]].entries()){
    const trial={...car,...params};
    const lap=simulateLap(track,trial,row.setup);
    if(!i){
      assert.ok(Math.abs(lap.lapTimeS-row.optimizedTimeS)<1e-7);
      length=lap.pathLengthM;
    }
    assert.ok(optimizationLapIsFeasible(lap)&&Math.abs(length-lap.pathLengthM)<1e-6,key+' '+i);
    const at=stations.map(k=>markers[k]===undefined?'':sampleLapAtProgress(lap,markers[k]!/track.lengthM).speedKph.toFixed(5));
    out.push([id,i,trackId,lap.lapTimeS.toFixed(5),lap.maxSpeedKph.toFixed(5),...at].join(','));
  }
  console.log(key,cases[id].length,'variants');
  writeFileSync(root+'/car-grid.csv',out.join('\n')+'\n');
}
