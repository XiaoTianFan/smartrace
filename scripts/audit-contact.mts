/** npm run audit:contact [-- red-bull-ring-gp ...]
 * Audits the four nominal tyre centres on the loaded render mesh at
 * every stock station. Set STEP=10 for a quick local sample.
 * SUBSTEPS=4 also checks three interpolated frames between stations. */
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {tracks} from '../src/data/index.ts';
import {vehicleProfiles,sampleLapAtProgress} from '../src/model/index.ts';
import {loadCircuit} from '../src/three/venues.ts';
import {loadVehicle} from '../src/three/vehicleAsset.ts';
import type {CarModel} from '../src/three/carModel.ts';
import {disposeGroup} from '../src/three/assets.ts';
import {roadHeight} from '../src/three/roadHeight.ts';
import {poseAtFrame} from '../src/three/driveMath.ts';
import {replayPath,unpackReplay} from '../src/lib/replayFile.ts';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults.ts';

const ids=process.argv.slice(2);
const step=Number(process.env.STEP??1),substeps=Number(process.env.SUBSTEPS??1);
if(!Number.isSafeInteger(substeps)||substeps<1||substeps>32)throw new Error('Expected 1–32 substeps');
if(!(step>0&&Number.isSafeInteger(step)))throw new Error('Expected a positive integer stride');
if(ids.some(id=>!tracks.some(t=>t.id===id)))throw new Error('Unknown circuit');
const bytes=(path:string)=>Uint8Array.from(readFileSync('public/drive/'+path+'.glb')).buffer;
const wheels=['front-left','front-right','rear-left','rear-right'];
const mm=(x:number)=>+(x*1000).toFixed(4);

// Sample two families of critical underbody vertices on the sprung
// assembly. The first finds low points along the centreline and edges,
// and the second prioritises the outside of the car under lateral load.
// This checks clearances at those points, not continuous collision.
function lowPoints(car:CarModel){
  const floor=new Map<number,T.Vector3>();
  const point=new T.Vector3();
  car.setPose(0,0,0,false);
  car.group.updateMatrixWorld(true);
  car.suspension!.body.traverseVisible(o=>{
    if(!(o instanceof T.Mesh)||o.layers.isEnabled(1))return;
    const p=o.geometry.getAttribute('position');
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
      if(point.y>.12)continue;
      const zone=point.z<-.67?0:point.z>.67?2:1;
      for(const id of [Math.floor(point.z/.93)*2+Number(point.x>0),24+zone*2+Number(point.x>0)]){
        const old=floor.get(id);
        const k=id<20?0:.04;
        if(!old||point.y-k*Math.abs(point.x)<old.y-k*Math.abs(old.x))floor.set(id,point.clone());
      }
    }
  });
  if(!floor.size)throw new Error('No underbody probes found');
  return [...floor.values()];
}

const targets=[];
for(const vehicle of vehicleProfiles){
  const car=await loadVehicle(vehicle,bytes('models/'+vehicle.id));
  const hubs=wheels.map(name=>car.group.getObjectByName(name+'-steering')!);
  const rest=hubs.map(h=>h.position.clone());
  targets.push({vehicle,car,hubs,rest,floor:lowPoints(car)});
}
const point=new T.Vector3(),up=new T.Vector3(0,1,0);
const results=[];
for(const track of tracks.filter(t=>!ids.length||ids.includes(t.id))){
  const venue=await loadCircuit(track,()=>{},bytes('circuits/'+track.id));
  const sample=roadHeight(venue)!;
  for(const {vehicle,car,hubs,rest,floor} of targets){
    const rig=car.suspension!;
    let lost=0,peak=0,after=0,count=0,min=Infinity,travel=0,roll=0,pitch=0;
    let witness={direction:'',stationM:0,tyre:''};
    for(const direction of ['forward','reverse'] as const){
      const record=optimizationRecordFor(track,vehicle,direction)!;
      const data=Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer;
      const {lap}=unpackReplay(data,track,vehicle,record);
      for(let i=0;i<lap.samples.length*substeps;i+=step){
        const f=sampleLapAtProgress(lap,i/(lap.samples.length*substeps));
        const pose=poseAtFrame(lap,f);
        rig.update(pose,lap,f,sample,vehicle,true);
        const b=rig.body;
        roll=Math.max(roll,Math.abs(b.rotation.z));
        pitch=Math.max(pitch,Math.abs(b.rotation.x));
        for(const v of floor){
          point.copy(v).applyQuaternion(b.quaternion).add(b.position).applyQuaternion(pose.quaternion).add(pose.position);
          const h=sample(point.x,point.z,point.y);
          if(h!=null)min=Math.min(min,point.y-h);
        }
        for(let j=0;j<4;j++){
          const v=rest[j],actual=hubs[j].position;
          point.copy(v).addScaledVector(up,-v.y).applyQuaternion(pose.quaternion).add(pose.position);
          const h=sample(point.x,point.z,point.y);
          if(h==null){lost++;continue}
          count++;
          if(Math.abs(point.y-h)>peak){
            peak=Math.abs(point.y-h);
            witness={direction,stationM:Math.round(f.canonicalSM),tyre:wheels[j]};
          }
          point.copy(actual).addScaledVector(up,-v.y).applyQuaternion(pose.quaternion).add(pose.position);
          const h2=sample(point.x,point.z,point.y);
          if(h2==null){lost++;continue}
          after=Math.max(after,Math.abs(point.y-h2));
          travel=Math.max(travel,Math.abs(actual.y-point.copy(v).applyQuaternion(b.quaternion).add(b.position).y));
        }
      }
    }
    const result={track:track.id,car:vehicle.id,count,lost,peakBeforeMm:mm(peak),peakAfterMm:mm(after),
      peakLocation:peak>1e-8?witness:null,minFloorMm:mm(min),maxTravelMm:mm(travel),
      maxRollDeg:+T.MathUtils.radToDeg(roll).toFixed(4),maxPitchDeg:+T.MathUtils.radToDeg(pitch).toFixed(4)};
    if(!count||lost||!Number.isFinite(min)||min<=0||!(after<1e-6))throw new Error(JSON.stringify(result));
    results.push(result);
    console.error(track.id,vehicle.id,count);
  }
  disposeGroup(venue);
}
for(const {car} of targets)car.dispose();
console.log(JSON.stringify({
  stride:step/substeps,tyreCentres:results.reduce((s,r)=>s+r.count,0),
  misses:results.reduce((s,r)=>s+r.lost,0),
  peakBeforeMm:Math.max(...results.map(r=>r.peakBeforeMm)),
  peakAfterMm:Math.max(...results.map(r=>r.peakAfterMm)),
  minimumSampledFloorMm:Math.min(...results.map(r=>r.minFloorMm)),
  results,
},null,2));
