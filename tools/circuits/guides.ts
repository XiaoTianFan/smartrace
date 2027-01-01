/** Authoring coordinates always refer to physical forward station, measured in m. */
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {tracks} from '../../src/data/index.ts';
import {optimizedSetupFor} from '../../src/lib/optimizedDefaults.ts';
import {buildTrackGeometry,simulateLap,vehicleProfiles} from '../../src/model/index.ts';
mkdirSync('qa/guides',{recursive:true});
const subset=process.argv.slice(2);
const catalog=process.env.PACE_CATALOG?JSON.parse(readFileSync(process.env.PACE_CATALOG,'utf8')):undefined;
const formula=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
for(const track of tracks){
  if(subset.length&&!subset.includes(track.id))continue;
  const {samples,corners}=buildTrackGeometry(track,'forward');
  const rubber=(()=>{
  if(process.env.DRAFT)return;
  const line=optimizedSetupFor(track,formula,'forward',catalog);
  if(!line.spline)throw new Error('Missing validated forward Formula line for '+track.id);
  return simulateLap(track,formula,line).samples;
  })();
  const stations=samples.map(p=>[p.x,p.y,p.elevationM,p.normalX,p.normalY,Math.tan(p.bankRad),p.widthLeftM,p.widthRightM,rubber?rubber[Math.floor(p.index*rubber.length/samples.length)].lineOffsetM:0]);
  if(samples.some(p=>p.crossfallRate1pm))
    for(const [i,p] of samples.entries())stations[i].push(p.crossfallRate1pm??0);
  const turns=corners.map(c=>[c.physicalId,c.handedness==='left'?1:-1,c.startM,c.apexM,c.endM]);
  writeFileSync('qa/guides/'+track.id+'.json', JSON.stringify({track:track.id,length:track.lengthM,gridBeforeFinishM:track.gridBeforeFinishM,stations,turns}));
}
