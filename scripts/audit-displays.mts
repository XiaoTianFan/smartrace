/**
 * npm run audit:displays [-- cota-gp ...]
 * Project the physical instrument glass at each lens stop. Uses the live
 * camera, steering and suspension. Checks cropping, not hand occlusion.
 */
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {PerspectiveCamera,Vector3} from 'three';
import {tracks} from '../src/data/index.ts';
import {sampleLapAtProgress,vehicleProfiles} from '../src/model/index.ts';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults.ts';
import {replayPath,unpackReplay} from '../src/lib/replayFile.ts';
import {loadCircuit} from '../src/three/venues.ts';
import {loadVehicle} from '../src/three/vehicleAsset.ts';
import {disposeGroup} from '../src/three/assets.ts';
import {panel} from '../src/three/instrument.ts';
import {roadHeight} from '../src/three/roadHeight.ts';
import {regripFor} from '../src/three/driverHands.ts';
import {poseAtFrame} from '../src/three/driveMath.ts';
import {driveCamera,frameViewport} from '../src/three/camera.ts';

const ids=process.argv.slice(2);
if(ids.some(id=>!tracks.some(t=>t.id===id)))throw new Error('Unknown circuit');
const step=Number(process.env.STEP??10);
if(!(step>0&&Number.isSafeInteger(step)))throw new Error('Expected a positive integer sampling distance');
const bytes=(path:string)=>Uint8Array.from(readFileSync('public/drive/'+path+'.glb')).buffer;
const rigs=[];
for(const vehicle of vehicleProfiles){
  const car=await loadVehicle(vehicle,bytes('models/'+vehicle.id));
  rigs.push({vehicle,car,lcd:car.group.getObjectByName('LCD')!});
}
const views=[
  [16,9,0],[4,3,0],[21,9,0],[390,844,0],
  [1920,1080,48],[640,360,48],[844,390,69],[390,844,82],
].map(([width,height,controlsPx])=>{
  const camera=new PerspectiveCamera(59,width/height,.084,1200);
  frameViewport(camera,width,height,controlsPx);
  return {aspect:width+'x'+height,controlsPx,scale:height/(height-controlsPx),camera,aim:driveCamera(camera),
    checked:0,clipped:0,edge:0,worst:{},aboveTangent:1};
});
const corners=[new Vector3(),new Vector3(),new Vector3(),new Vector3()];
const p=new Vector3();
let laps=0,stations=0;
for(const track of tracks.filter(t=>!ids.length||ids.includes(t.id))){
  const venue=await loadCircuit(track,()=>{},bytes('circuits/'+track.id));
  const surface=roadHeight(venue)!;
  for(const {vehicle,car,lcd} of rigs)for(const direction of ['forward','reverse'] as const){
    const rec=optimizationRecordFor(track,vehicle,direction)!;
    const file=gunzipSync(readFileSync('public'+replayPath(rec)));
    const {lap}=unpackReplay(Uint8Array.from(file).buffer,track,vehicle,rec);
    laps++;
    for(let metres=0;metres<track.lengthM;metres+=step){
      const frame=sampleLapAtProgress(lap,metres/track.lengthM),pose=poseAtFrame(lap,frame);
      stations++;
      car.group.position.copy(pose.position);
      car.group.quaternion.copy(pose.quaternion);
      car.setPose(frame.roadWheelDeg*Math.PI/180,frame.steeringWheelDeg*Math.PI/180,
        frame.sM/car.wheelRadiusM,true,regripFor(lap,frame));
      for(const motion of [false,true]){
        car.suspension!.update(pose,lap,frame,surface,vehicle,motion);
        lcd.updateWorldMatrix(true,false);
        for(let i=0;i<4;i++)corners[i].set(((i&1) ? .5 : -.5)*panel.width,
          ((i&2) ? .5 : -.5)*panel.height,panel.z).applyMatrix4(lcd.matrixWorld);
        for(const view of views)for(let lens=42;lens<=73;lens++){
          const {camera}=view;
          view.aim(pose,car,frame,true,lens,motion,false,undefined,lap);
          camera.updateMatrixWorld(true);
          p.copy(pose.forward).multiplyScalar(100).add(camera.position).project(camera);
          view.aboveTangent=Math.min(view.aboveTangent,(1-p.y)*.5*view.scale);
          let edge=0;
          for(const corner of corners){
            p.copy(corner).project(camera);
            // Compare against the area above the controls, in clip space.
            const y=1-(1-p.y)*view.scale;
            edge=Math.max(edge,Math.abs(p.x),Math.abs(y),Math.abs(p.z)>1?Infinity:0);
          }
          if(!Number.isFinite(edge)||edge>1)view.clipped++;
          if(edge>view.edge){
            view.edge=edge;
            view.worst={vehicle:vehicle.id,track:track.id,direction,metres,lens,motion};
          }
          view.checked++;
        }
      }
    }
  }
  console.error(track.id,laps,stations);
  disposeGroup(venue);
}
for(const {car} of rigs)car.dispose();
const results=views.map(({aspect,controlsPx,checked,clipped,edge,worst,aboveTangent})=>({
  aspect,controlsPx,checked,clipped,worst,minimumMarginPct:+((1-edge)*50).toFixed(3),
  minimumAboveTangentPct:+(aboveTangent*100).toFixed(3),
}));
console.log(JSON.stringify({step,laps,stations,total:views.reduce((n,v)=>n+v.checked,0),results},null,2));
if(results.some(v=>!v.checked||v.clipped||!(v.minimumAboveTangentPct>0)))process.exitCode=1;
