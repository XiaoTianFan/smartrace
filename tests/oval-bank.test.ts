import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {DoubleSide,Mesh,Raycaster,Vector3} from 'three';
import {tracks} from '../src/data';
import {buildTrackGeometry,sampleLapAtProgress,vehicleProfiles} from '../src/model';
import {viewGeometry} from '../src/lib/viewGeometry';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {loadModel,disposeGroup} from '../src/three/assets';
import {createCarModel} from '../src/three/carModel';
import {createGhost} from '../src/three/ghost';
import {poseAtFrame} from '../src/three/driveMath';

test('the two historic GP routes carry the car and ghost across the shipped oval surface in either direction',async()=>{
  const vehicle=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const car=createCarModel(vehicle);
  const ghost=createGhost(car);
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0),.5,1.5);
  for(const id of ['indy-f1-2000','indy-gp-historic']){
    const track=tracks.find(t=>t.id===id)!;
    const root=await loadModel(Uint8Array.from(readFileSync('public/drive/circuits/'+id+'.glb')).buffer);
    root.updateMatrixWorld(true);
    const road=root.getObjectByName('Drive') as Mesh;
    assert.ok(!Array.isArray(road.material));
    road.material.side=DoubleSide;
    for(const dir of ['forward','reverse'] as const){
      const sign=dir==='forward'?-1:1;
      const record=optimizationRecordFor(track,vehicle,dir)!;
      const bytes=gunzipSync(readFileSync('public'+replayPath(record)));
      const {lap}=unpackReplay(Uint8Array.from(bytes).buffer,track,vehicle,record);
      const view=viewGeometry(track,dir);
      const middle=view.samples.find(p=>Math.abs(p.canonicalSM-3550)<1)!;
      const angle=middle.bankRad;
      assert.ok(Math.abs(angle-sign*9.2*Math.PI/180)<1e-8);
      assert.equal(buildTrackGeometry(track,dir).samples[middle.index].bankRad,angle);
      for(const station of [2780,3260,3330,3362,3401,3451,3500,3550,3620,3715,3760,3810,4100]){
        const progress=dir==='forward'?station/track.lengthM:1-station/track.lengthM;
        const f=sampleLapAtProgress(lap,progress);
        const start=id==='indy-f1-2000'?3345:3380;
        const u=Math.max(0,Math.min(1,(station-start+74)/130,(start+405+74-station)/130));
        const slope=sign*Math.tan(9.2*Math.PI/180)*u**3*(10+u*(-15+6*u));
        assert.ok(Math.abs(f.bankRad-Math.atan(slope))<.0004);
        const pose=poseAtFrame(lap,f);
        assert.ok(Math.abs(pose.right.y-Math.sin(Math.atan(slope)))<.003);
        ray.ray.origin.copy(pose.position);
        ray.ray.origin.y++;
        const [hit]=ray.intersectObject(road,false);
        const label=[id,dir,station].join(' ');
        assert.ok(hit,label);
        assert.ok(Math.abs(hit.distance-1)<.015,label+' clearance '+(hit.distance-1));
        car.group.position.copy(pose.position).addScaledVector(pose.forward,10);
        ghost.update(lap,f,true);
        assert.ok(ghost.group.visible);
        assert.ok(ghost.group.position.distanceTo(pose.position)<1e-9);
        assert.ok(ghost.group.quaternion.angleTo(pose.quaternion)<1e-6);
      }
    }
    disposeGroup(root);
  }
  car.dispose();
  ghost.dispose();
});

test('the Indianapolis bypass routes stay level',()=>{
  for(const id of ['indy-sport-historic','indy-scca-runoffs']){
    const track=tracks.find(t=>t.id===id)!;
    for(const dir of ['forward','reverse'] as const){
      assert.ok(viewGeometry(track,dir).samples.every(s=>!s.bankRad));
    }
  }
});
