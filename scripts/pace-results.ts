/** Export *actual* stock frames for an independent, offline field comparison.
 * This also works in a clean checkout of e31305b, using --baked.
 * Every row uses the direction-of-travel centreline as the station key.
 */
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import {tracks} from '../src/data/index';
import {buildTrackGeometry,simulateLap,vehicleProfiles} from '../src/model';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {RevCounter} from '../src/audio/powertrain';

const args=process.argv.slice(2);
const output=resolve(args[0]??'qa/pace/laps');
const fitted=args.includes('--fits')?(await import('../src/lib/driverFits')).matchedFits:undefined;
const source=process.env.PACE_CATALOG?JSON.parse(readFileSync(process.env.PACE_CATALOG,'utf8')):undefined;
mkdirSync(output,{recursive:true});

for(const track of tracks)for(const direction of ['forward','reverse'] as const){
  const only=args.slice(1).filter(s=>!s.startsWith('--'));
  if(only.length && !only.includes(track.id))continue;
  let road:ReturnType<typeof buildTrackGeometry>|undefined;
  for(const car of vehicleProfiles){
    const record=optimizationRecordFor(track,car,direction,source);
    if(!record){
      if(args.includes('--partial'))continue;
      throw new Error('Missing approved line at '+[track.id,direction,car.id].join('/'));
    }
    const fastest=record.search.spatial?.fastest;
    const trials=fitted?fitted(record.setup).map(r=>({folder:r.year+'-'+r.driver,setup:r.setup,time:r.seconds})):
      args.includes('--fastest')?fastest?[{folder:'',setup:fastest.setup,time:fastest.lapTimeS}]:[]:
        [{folder:'',setup:record.setup,time:record.optimizedTimeS}];
    for(const trial of trials){
      const lap=args.includes('--baked')&&!fitted&&!args.includes('--fastest')?unpackReplay(
        Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer,track,car,record,
      ).lap:simulateLap(track,car,trial.setup);
      if(Math.abs(lap.lapTimeS-trial.time)>(fitted?.00051:1e-7))throw new Error('Stale lap at '+record.id);
      road??=buildTrackGeometry(track,direction);
      const counter=new RevCounter(car);
      const data=lap.samples.map((s,i)=>{
        const r=road!.samples[i];
        const edge=Math.min(r.widthLeftM-s.lineOffsetM,r.widthRightM+s.lineOffsetM)-car.widthM/2;
        return [s.trackSM,s.sM,s.x,s.y,s.lineOffsetM,s.curvature1pm,s.timeS,s.speedKph,s.throttlePct,s.brakePct,
          s.steeringWheelDeg,s.longitudinalAccelMps2,s.lateralAccelMps2,s.gripUsage,edge,counter.sample(s).gear,
          r.widthLeftM,r.widthRightM,car.widthM,car.steeringRatio] as const;
      });
      if(trial.folder)mkdirSync(resolve(output,trial.folder),{recursive:true});
      const outputPath=resolve(output,trial.folder,[track.id,direction,car.id].join('-')+'.json');
      writeFileSync(outputPath,JSON.stringify({
        time:lap.lapTimeS,max:lap.maxSpeedKph,min:Math.min(...data.map(a=>a[7])),length:lap.pathLengthM,data,
      }));
      console.log(record.id,lap.lapTimeS.toFixed(3),lap.maxSpeedKph.toFixed(1),trial.folder);
    }
  }
}
