import {shapeDisplayGrid} from '../../src/lib/ovalBank.ts';
/** Authoring coordinates always refer to physical forward station, measured in m. */
import {mkdirSync, writeFileSync} from 'node:fs';
import {tracks} from '../../src/data/index.ts';
import {buildTrackGeometry,simulateLap,defaultLineSetup,vehicleProfiles} from '../../src/model/index.ts';
mkdirSync('qa/guides',{recursive:true});
const subset=process.argv.slice(2);
for(const track of tracks){
  if(subset.length&&!subset.includes(track.id))continue;
  const {samples,corners}=shapeDisplayGrid(track.id,buildTrackGeometry(track,'forward'));
  const rubber=simulateLap(track, vehicleProfiles.find(v=>v.id==='aeroFormula')!, defaultLineSetup('forward')).samples;
  const stations=samples.map(p=>[p.x,p.y,p.elevationM,p.normalX,p.normalY,Math.sin(p.bankRad),p.widthLeftM,p.widthRightM,rubber[Math.floor(p.index*rubber.length/samples.length)].lineOffsetM]);
  const turns=corners.map(c=>[c.physicalId,c.handedness==='left'?1:-1,c.startM,c.apexM,c.endM]);
  writeFileSync('qa/guides/'+track.id+'.json', JSON.stringify({track:track.id,length:track.lengthM,stations,turns}));
}
