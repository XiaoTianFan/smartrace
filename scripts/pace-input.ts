/** Export the same 1 m coordinate system that the browser uses. No web
 * service or Python process is needed to consume an optimized setup. */
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {tracks} from '../src/data';
import {buildTrackGeometry,MODEL_VERSION} from '../src/model/engine';
import {trackOptimizationFingerprint,vehicleOptimizationFingerprint} from '../src/model/optimizationCatalog';
import {inConditions} from '../src/model/conditions';
import {vehicleProfiles} from '../src/model/vehicles';

const root=resolve(process.argv[2]??'qa/pace');
mkdirSync(resolve(root,'roads'),{recursive:true});
for(const track of tracks)for(const direction of ['forward','reverse'] as const){
  const {samples,corners,lengthM:length}=buildTrackGeometry(track,direction);
  const road=samples.map(p=>[p.trackSM,p.x,p.y,p.elevationM,p.widthLeftM,p.widthRightM,
    p.bankRad,p.normalX,p.normalY,Number(p.wingFraction)]);
  if(samples.some(p=>p.crossfallRate1pm))
    for(const [i,p] of samples.entries())road[i].push(p.crossfallRate1pm??0);
  const fingerprint=trackOptimizationFingerprint(track);
  // Use the same effective force parameters as the replay and audit. Keep
  // the garage fingerprint and the circuit fingerprint independent.
  const effective=track.conditions?Object.fromEntries(vehicleProfiles.map(vehicle=>{
    const {frictionCoefficient,dragCoefficientAreaM2,downforceCoefficientAreaM2}=inConditions(vehicle,track.conditions);
    return [vehicle.id,{frictionCoefficient,dragCoefficientAreaM2,downforceCoefficientAreaM2}];
  })):undefined;
  writeFileSync(resolve(root,'roads',track.id+'-'+direction+'-road.json'),JSON.stringify({
    model:MODEL_VERSION,track:track.id,direction,fingerprint,length,corners,road,effective,
  }));
}
writeFileSync(resolve(root,'vehicles.json'),JSON.stringify(Object.fromEntries(vehicleProfiles.map(v=>
  [v.id,{...v,fingerprint:vehicleOptimizationFingerprint(v)}])),null,2)+'\n');
