import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {gunzipSync} from 'node:zlib';
import {Mesh,PerspectiveCamera,Vector3} from 'three';
import {tracks} from '../src/data';
import {sampleLapAtProgress,vehicleProfiles} from '../src/model';
import {straightWindows} from '../src/model/straightMode';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {wingStatus} from '../src/lib/wingStatus';
import {createCarModel} from '../src/three/carModel';
import {loadVehicle} from '../src/three/vehicleAsset';
import {createGhost} from '../src/three/ghost';

const profile=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
const file=(id:string)=>Uint8Array.from(readFileSync('public/drive/models/'+id+'.glb')).buffer;
const track=tracks.find(t=>t.id==='monza-gp')!;
function recording(){
  const record=optimizationRecordFor(track,profile,'forward')!;
  const data=gunzipSync(readFileSync('public'+replayPath(record)));
  return unpackReplay(Uint8Array.from(data).buffer,track,profile,record).lap;
}

for(const kind of ['Blender','vector'])test(kind+' wing follows the Monza lap including seeks and a fixed-wing setup',async()=>{
  const car=kind==='Blender'?await loadVehicle(profile,file(profile.id)):createCarModel(profile);
  const lap=recording();
  const length=track.lengthM;
  const [[start,end]]=straightWindows(track.id,'forward');
  const closed={...profile,straightDragReduction:0,straightDownforceReduction:0};
  try{
    const pivot=car.group.getObjectByName('RearFlap')!;
    const travel=pivot.userData.travelRad;
    assert.ok(travel>.15&&travel<1);
    const hinge=pivot.position.clone();
    const leading=new Vector3(0,-.07,-.14);
    let maxLift=0;
    for(const [at,angle] of [[start-1,0],[start+7.5,.5],[start+16,1],[end-10,.5],[end,0],[length-.2,0],[.2,0],[start+16,1]]){
      const s=(at+length)%length;
      const f=sampleLapAtProgress(lap,s/length);
      const opening=wingStatus(lap,profile,f.trackSM,length);
      assert.ok(Math.abs(opening-angle)<1e-4);
      car.updateInstruments!(f,false,false,opening);
      assert.ok(Math.abs(pivot.rotation.x-opening*travel)<1e-6);
      assert.ok(pivot.position.equals(hinge));
      maxLift=Math.max(maxLift,leading.clone().applyQuaternion(pivot.quaternion).y-leading.y);
      car.updateInstruments!(f,true,true,opening);
      assert.ok(Math.abs(pivot.rotation.x-opening*travel)<1e-6);
      car.updateInstruments!(f,false,false,wingStatus(lap,closed,f.trackSM,length));
      assert.equal(Math.abs(pivot.rotation.x),0);
    }
    assert.ok(maxLift>.02);
  }finally{car.dispose()}
});

test('the baseline, shadow hull and full-detail wing keep their own hinge angle after a camera change',async()=>{
  const car=await loadVehicle(profile,file(profile.id));
  const lap=recording(),f=sampleLapAtProgress(lap,.21);
  const camera=new PerspectiveCamera(59,16/9,.075,1200);
  car.setPose(0,0,0,true);
  car.group.position.set(f.x,f.elevationM,55-f.y);
  car.updateInstruments!(f,true,true,1);
  const ghost=createGhost(car);
  try{
    const a=car.group.getObjectByName('RearFlap')!;
    const b=ghost.group.getObjectByName('RearFlap')!;
    const skins=a.children.filter(o=>o instanceof Mesh&&!o.layers.isEnabled(1));
    const shadow=a.children.find(o=>o.layers.isEnabled(1));
    assert.ok(shadow?.castShadow&&shadow.visible&&a.visible);
    assert.ok(skins.length&&skins.every(o=>!o.visible));
    const coarse=b.getObjectByName('Distant-RearFlap')!;
    for(const [distance,opening] of [[15,0],[55,.25],[15,.5]]){
      camera.position.set(f.x,f.elevationM,distance-f.y);
      ghost.update(lap,f,true,camera,undefined,profile,true,opening);
      assert.ok(ghost.group.visible);
      assert.equal(coarse.visible,distance===55);
      assert.equal(b.children.filter(o=>o.visible).length,distance===55?1:skins.length);
      assert.ok(Math.abs(b.rotation.x-opening*a.userData.travelRad)<1e-6);
      assert.ok(Math.abs(a.rotation.x-a.userData.travelRad)<1e-6);
    }
    car.setPose(0,0,0,false);
    assert.ok(skins.every(o=>o.visible));
    assert.ok(Math.abs(a.rotation.x-a.userData.travelRad)<1e-6);
  }finally{ghost.dispose();car.dispose()}
});

test('GT3 and Cup keep fixed aerodynamic parts',async()=>{
  for(const v of vehicleProfiles.filter(v=>v.id!==profile.id)){
    const car=await loadVehicle(v,file(v.id));
    try{assert.equal(car.group.getObjectByName('RearFlap'),undefined)}
    finally{car.dispose()}
  }
});
