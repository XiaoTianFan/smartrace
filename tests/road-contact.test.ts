import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {tracks} from '../src/data';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {vehicleProfiles,sampleLapAtProgress} from '../src/model';
import {buildTrackGeometry} from '../src/model/engine';
import {surfaceHeight} from '../src/model/crossfall';
import {applyElevationProfile} from '../src/model/elevation';
import {loadCircuit} from '../src/three/venues';
import {disposeGroup} from '../src/three/assets';
import {loadVehicle} from '../src/three/vehicleAsset';
import {poseAtFrame} from '../src/three/driveMath';
import {createGhost} from '../src/three/ghost';
import {roadHeight} from '../src/three/roadHeight';

const bytes=(path:string)=>Uint8Array.from(readFileSync('public/drive/'+path+'.glb')).buffer;

test('road sampler uses the closest vertical level and paint only where the road ends',()=>{
  const scene=new T.Group();
  function add(name:string,levels:number[]){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(
      levels.flatMap(h=>[0,h,0, 1,h+.2,0, 0,h,1]),3));
    geometry.setIndex(levels.flatMap((_,j)=>[j*3,j*3+1,j*3+2]));
    const obj=new T.Mesh(geometry);
    obj.name=name;
    obj.userData.ranges=[0,levels.length*3,0,-5,0,1,5,1];
    scene.add(obj);
    // Deliberately exclude all geometry from the current draw.
    geometry.setDrawRange(0,0);
  }
  assert.equal(roadHeight(scene),undefined);
  add('road',[1,1.25]);
  add('Paint',[3,1.10]);
  const surface=roadHeight(scene)!;
  assert.ok(Math.abs(surface(.5,.3,1.20)!-1.10)<1e-6);
  assert.ok(Math.abs(surface(.5,.3,1.34)!-1.35)<1e-6);
  assert.ok(Math.abs(surface(.5,.3,3.00)!-3.1)<1e-6);
  assert.equal(surface(.5,.3,0),undefined);
  assert.equal(surface(.5,.6,1),undefined);
  disposeGroup(scene);
});

test('an imported rise at Suzuka moves the upper deck independently of the underpass',async()=>{
  const track=tracks.find(t=>t.id==='suzuka-gp')!;
  const profile=structuredClone(track.elevationProfile!);
  for(const p of profile.samples){
    const d=(p.u*track.lengthM-4932)/45;
    p.elevationM+=.8*Math.exp(-.5*d*d);
  }
  const raised=applyElevationProfile(track,profile);
  const road=buildTrackGeometry(raised,'forward').samples;
  const scene=await loadCircuit(raised,()=>{},bytes('circuits/'+track.id));
  try{
    const sample=roadHeight(scene)!;
    for(const centre of [2559,4932])for(let i=centre-30;i<=centre+30;i++){
      const p=road[i];
      for(const f of [-1,-.5,0,.5,1]){
        const d=f*((f>0?p.widthLeftM:p.widthRightM)-.24);
        const h=surfaceHeight(p,d);
        const actual=sample(p.x+d*p.normalX,-p.y-d*p.normalY,h);
        assert.ok(actual!==undefined&&Math.abs(actual-h)<.005,'Suzuka station '+i+' at '+f);
      }
    }
  }finally{disposeGroup(scene)}
});

test('tyre patches follow the Red Bull Ring crest after a seek, with independent suspension on the ghost',async()=>{
  const track=tracks.find(t=>t.id==='red-bull-ring-gp')!;
  const vehicle=vehicleProfiles.find(v=>v.id==='touringRWD')!;
  const venue=await loadCircuit(track,()=>{},bytes('circuits/'+track.id));
  const car=await loadVehicle(vehicle,bytes('models/'+vehicle.id));
  const sample=roadHeight(venue)!;
  const rig=car.suspension!;
  const hubs=(o:T.Object3D)=>['front-left','front-right','rear-left','rear-right']
    .map(name=>o.getObjectByName(name+'-steering')!);
  const rest=hubs(car.group).map(h=>h.position.clone());
  try{
    for(const direction of ['forward','reverse'] as const){
      const record=optimizationRecordFor(track,vehicle,direction)!;
      const data=Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer;
      const {lap}=unpackReplay(data,track,vehicle,record);
      const n=lap.samples.length;
      const i=lap.samples.findIndex(s=>Math.abs(s.canonicalSM-1270)<.55);
      assert.ok(i>=0);
      const f=sampleLapAtProgress(lap,i/n);
      const pose=poseAtFrame(lap,f);
      const check=(wheels:T.Object3D[])=>{
        for(const [j,hub] of wheels.entries()){
          const v=hub.position.clone();
          v.y-=rest[j].y;
          v.applyQuaternion(pose.quaternion).add(pose.position);
          assert.ok(Math.abs(v.y-sample(v.x,v.z,v.y)!)<.000001);
        }
      };
      rig.update(pose,lap,f,sample,vehicle,true);
      const axles=hubs(car.group);
      if(direction==='forward')assert.ok(axles.some((h,j)=>h.position.distanceTo(rest[j])>.045));
      check(axles);
      const state=()=>[...rig.body.position,...rig.body.quaternion,...axles.flatMap(h=>h.position.toArray())];
      const driven=state();
      const ghost=createGhost(car);
      try{
        car.group.position.copy(pose.position).addScaledVector(pose.forward,12);
        ghost.update(lap,f,true,undefined,sample,vehicle,true);
        assert.equal(ghost.group.visible,true);
        check(hubs(ghost.group));
        const ghostBody=ghost.group.getObjectByName('Sprung-mass')!;
        assert.notEqual(ghostBody,rig.body);
        assert.deepEqual(ghostBody.quaternion.toArray(),rig.body.quaternion.toArray());
        rig.update(pose,lap,f,sample,vehicle,false);
        check(axles);
        assert.notDeepEqual(state(),driven);
        assert.notDeepEqual(ghostBody.quaternion.toArray(),rig.body.quaternion.toArray());
        const other=sampleLapAtProgress(lap,.914);
        rig.update(poseAtFrame(lap,other),lap,other,sample,vehicle,true);
        rig.update(pose,lap,f,sample,vehicle,true);
        assert.deepEqual(state(),driven);
      }finally{ghost.dispose()}
      // A constant deceleration loads the nose. Positive curvature
      // denotes a left turn so the sprung frame leans to the right.
      const flat=(x:number,z:number,y:number)=>y;
      const turn={...lap,samples:lap.samples.map(s=>({...s,longitudinalAccelMps2:-10,lateralAccelMps2:12}))};
      rig.update(pose,turn,{...f,speedMps:10},flat,vehicle,true);
      assert.ok(rig.body.rotation.x<-.001&&rig.body.rotation.z<-.001);
      assert.ok(axles.every((h,j)=>h.position.equals(rest[j])));
    }
  }finally{car.dispose();disposeGroup(venue)}
});

test('the Formula skid block, floor and GT splitter clear the crest between replay stations',async()=>{
  const track=tracks.find(t=>t.id==='red-bull-ring-gp')!;
  const venue=await loadCircuit(track,()=>{},bytes('circuits/'+track.id));
  const sample=roadHeight(venue)!;
  const point=new T.Vector3();
  try{
    for(const vehicle of vehicleProfiles.filter(v=>v.id!=='momentumFWD')){
      const car=await loadVehicle(vehicle,bytes('models/'+vehicle.id));
      const rig=car.suspension!,body=rig.body;
      // Measured points on the exported mesh. Include the splitter tip
      // and floor shoulder where an axle-plane fit alone cuts the crest.
      const probes=vehicle.id==='aeroFormula'?[
        [.106,.02155,-1.244],[-.106,.02155,1.666],[.13575,.03079,.63128],[-.79715,.04652,.89731],
      ]:[[.1935,.04717,-2.2422],[-.339,.04717,-2.231],[.988,.043,.838]];
      try{
        for(const direction of ['forward','reverse'] as const){
          const record=optimizationRecordFor(track,vehicle,direction)!;
          const data=Uint8Array.from(gunzipSync(readFileSync('public'+replayPath(record)))).buffer;
          const {lap}=unpackReplay(data,track,vehicle,record);
          for(let station=1263;station<1283;station+=.125){
            const p=station/track.lengthM;
            const frame=sampleLapAtProgress(lap,direction==='forward'?p:1-p);
            const pose=poseAtFrame(lap,frame);
            for(const motion of [false,true]){
              rig.update(pose,lap,frame,sample,vehicle,motion);
              for(const v of probes){
                point.fromArray(v).applyQuaternion(body.quaternion).add(body.position)
                  .applyQuaternion(pose.quaternion).add(pose.position);
                const deck=sample(point.x,point.z,point.y);
                assert.ok(deck!==undefined&&point.y-deck>.001,[vehicle.id,direction,station,motion,v].join(' '));
              }
            }
          }
        }
      }finally{car.dispose()}
    }
  }finally{disposeGroup(venue)}
});
