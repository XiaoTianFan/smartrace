/** Peak engine ratings differ from sustained output at a driven tyre.
 * Re-solve stock paths at several possible net outputs. Compare the result
 * with measured lap distributions and fixed-location speeds independently. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {tracks} from '../src/data';
import fields from '../src/data/qualifying.json';
import events from '../src/data/class-events.json';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {sampleLapAtProgress,simulateLap} from '../src/model/engine';
import {optimizationLapIsFeasible} from '../src/model/optimizer';
import {vehicleProfiles} from '../src/model/vehicles';

const source=process.env.PACE_CATALOG?JSON.parse(readFileSync(process.env.PACE_CATALOG,'utf8')):undefined;
const rows=['track,car,netKw,dragArea,mu,lapS,peakKph,deltaFastestS,deltaP25S,deltaMedianS,finish,int1,int2,int3,trap'];
const round=(v:number)=>v.toFixed(4);
type Gates=Partial<Record<'finish'|'int1'|'int2'|'int3'|'trap',number>>;
const at=['finish','int1','int2','int3','trap'] as const;
for(const [key,field] of Object.entries(fields)){
  const [trackId,vehicleId]=key.split('/');
  if(vehicleId==='aeroFormula')continue;
  const track=tracks.find(t=>t.id===trackId)!;
  const car=vehicleProfiles.find(c=>c.id===vehicleId)!;
  const record=optimizationRecordFor(track,car,'forward',source);
  assert.ok(record);
  const gates:Gates=events[key as keyof typeof events]?.[0].gates??{};
  const cup=vehicleId==='momentumFWD';
  const changes=cup?[
    [127,.78,1.25],[116,.72,1.30],[122,.72,1.30],[127,.72,1.30],[131,.72,1.30],[127,.80,1.30],
    [127,.80,1.25],[127,.86,1.25],[122,.76,1.27],[127,.72,1.25],[127,.74,1.25],[127,.76,1.25],
    [127,.76,1.24],[127,.75,1.24],[127,.78,1.24],[125,.76,1.25],[127,.74,1.24],[126,.77,1.25],
  ]:
    [[362],[350],[375],[382],[375,1.22],[375,1.22,1.50]];
  let distance=0;
  for(const [wheelPowerKw,dragCoefficientAreaM2=car.dragCoefficientAreaM2,frictionCoefficient=car.frictionCoefficient] of changes){
    const lap=simulateLap(track,{...car,wheelPowerKw,dragCoefficientAreaM2,frictionCoefficient},record.setup);
    if(!distance){
      assert.ok(Math.abs(lap.lapTimeS-record.optimizedTimeS)<1e-7);
      distance=lap.pathLengthM;
    }
    assert.ok(optimizationLapIsFeasible(lap)&&Math.abs(distance-lap.pathLengthM)<1e-6);
    const times=[lap.lapTimeS,lap.maxSpeedKph,...field.lapS.slice(0,3).map(x=>lap.lapTimeS-x)];
    const speeds=at.map(id=>gates[id]===undefined?'':round(sampleLapAtProgress(lap,gates[id]!/track.lengthM).speedKph));
    rows.push([trackId,vehicleId,wheelPowerKw,dragCoefficientAreaM2,frictionCoefficient,...times.map(round),...speeds].join(','));
  }
  console.log(key,'ok');
}
writeFileSync('docs/pace/output-sweep.csv',rows.join('\n')+'\n');
