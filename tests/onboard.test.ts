import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {vehicleProfiles,type LapFrame} from '../src/model';
import {driveCamera,frameViewport} from '../src/three/camera';
import {loadVehicle} from '../src/three/vehicleAsset';
import {onboardMount} from '../src/three/onboard';
import {inspectionView,setInspectionPitch} from '../src/three/inspection';
import {createCarModel} from '../src/three/carModel';

const neutral={
  position:new T.Vector3(),quaternion:new T.Quaternion(),forward:new T.Vector3(0,0,-1),
  right:new T.Vector3(1,0,0),up:new T.Vector3(0,1,0),headingRad:Math.PI/2,
};
const sample={speedKph:80,steeringWheelDeg:0,brakePct:0,throttlePct:0,
  lateralAccelMps2:0,longitudinalAccelMps2:0} as LapFrame;

function bounds(mesh:T.Mesh,cam:T.Camera,side=0){
  const box=new T.Box2(),p=new T.Vector3(),pixel=new T.Vector2();
  for(let i=0;i<mesh.geometry.attributes.position.count;i++){
    mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
    if(side*p.x<0)continue;
    p.project(cam);
    box.expandByPoint(pixel.set(320+320*p.x,180-180*p.y));
  }
  return box;
}

test('bad mount records cannot yield a non-finite projection',()=>{
  for(const data of [undefined,[],[0,1,0,NaN,2,3,.07],[0,1,0,170,2,3,.3],[0,1,0,51,2,3,-.003]]){
    assert.throws(()=>onboardMount(data),/onboard/);
  }
});

for(const profile of vehicleProfiles)test(profile.id+' keeps its onboard sight lines and follows the sprung body',async()=>{
  const asset=readFileSync('public/drive/models/'+profile.id+'.glb');
  const car=await loadVehicle(profile,Uint8Array.from(asset).buffer);
  const cam=new T.PerspectiveCamera(59,16/9,.08,1200);
  const move=driveCamera(cam);
  const get=(name:string)=>car.group.getObjectByName(name)!;
  const projected=(name:string,side=0)=>bounds(get(name) as T.Mesh,cam,side);
  const helmet=get('Helmet'),seat=get('Seat');
  const mount=car.onboard!,body=car.suspension!.body;
  try{
    car.setPose(0,0,0,true,true,true);
    car.group.updateMatrixWorld(true);
    move(neutral,car,sample,true,76,false,false,undefined,undefined,true);
    cam.updateMatrixWorld(true);
    assert.ok(helmet.visible&&seat.visible&&get('Steering').visible&&get('Column').visible);
    assert.equal(cam.fov,mount.fov);
    assert.equal(cam.near,mount.near);
    const authored=get('Frame').userData.onboard;
    assert.equal(authored[0],0);
    assert.equal(authored[5],0);
    const centered=()=>{
      assert.equal(cam.position.x,0);
      assert.ok(Math.abs(cam.getWorldDirection(new T.Vector3()).x)<1e-8);
      for(const d of [3,15,1200]){
        const vanishing=new T.Vector3(0,0,-d).project(cam);
        assert.ok(Math.abs(vanishing.x)<1e-8);
      }
    };
    centered();
    const frame=new T.Box2(new T.Vector2(),new T.Vector2(640,360));
    const screen=projected('LCD-Void');
    assert.ok(frame.containsBox(screen)&&screen.max.x-screen.min.x>34);
    for(const hand of ['HandL-Knit','HandR-Knit'])assert.ok(frame.intersectsBox(projected(hand)));
    const open=profile.id==='aeroFormula';
    const near=(actual:number,target:number,tolerance:number)=>
      assert.ok(Math.abs(actual-target)<=tolerance,actual+" vs "+target+" +/- "+tolerance);
    if(open){
      // Hand-marked 640×360 Bahrain FP3 reference, independent of the
      // mesh coordinates. Use the tyre, not the higher arch over it.
      const front=[projected('front-left-wheel-Tyre'),projected('front-right-wheel-Tyre')];
      for(const [i,ref] of [[89,136,204,280],[430,133,546,273]].entries()){
        const actual=[...front[i].min.toArray(),...front[i].max.toArray()];
        actual.forEach((p,k)=>near(p,ref[k],9));
      }
      // With a centred camera the helmet must sit below the live screen,
      // rather than overlapping the brake and throttle readout.
      near(projected('HaloPost-Carbon').min.y,166,6);
      const start=projected('Helmet-Lacquer').min.y;
      assert.ok(start>screen.max.y&&start<360);
      near(front[0].min.x+front[1].max.x,640,.1);
      for(const side of [-1,1]){
        const glass=projected('Coachwork-Mirror',side).getCenter(new T.Vector2());
        near(glass.x,side<0?73:586,17);
        near(glass.y,247,5);
      }
    }else{
      const mirror=projected('Interior-Mirror');
      assert.ok(frame.containsBox(mirror)&&mirror.max.y<screen.min.y);
      // The new optical centre intersects the *depth* range of the
      // helmet. Pre-divide screen coordinates for it are unbounded.
      // Test actual visibility from the eye below instead.
    }
    const ray=new T.Raycaster(),visible:T.Mesh[]=[];
    car.group.traverseVisible(o=>{if(o instanceof T.Mesh&&o.layers.test(cam.layers))visible.push(o)});
    const cast=(x:number,y:number)=>{
      ray.setFromCamera(new T.Vector2(x,y),cam);
      ray.near=cam.near;ray.far=3.8;
      return ray.intersectObjects(visible,false).filter(o=>o.object.name!=='Windscreen')[0]?.object.name;
    };
    for(const x of [-.45,-.20,0,.20,.45]){
      // On a 640×360 frame the crown of the tyre deflector starts near
      // row 122. Sample to row 115 across the width, then nearer the
      // car only down the centre of the road.
      for(const y of open?[.6,.48,.36]:[.36,.23])assert.equal(cast(x,y),undefined);
      if(open&&Math.abs(x)<=.2)assert.equal(cast(x,.23),undefined);
    }
    const centre=screen.getCenter(new T.Vector2());
    assert.equal(cast(centre.x/320-1,1-centre.y/180),'LCD-Void');
    if(profile.id==='touringRWD'){
      // The white external door number once showed through the right sill.
      for(const [x,y] of [[376,202],[373,213],[381,211],[360,171]]){
        assert.match(cast(x/197-1,1-y/111)??'',/^Interior-(Alcantara|Carbon)$/);
      }
    }
    const prior=cam.matrixWorld.clone(),projection=cam.projectionMatrix.clone();
    for(const [w,h,bar] of [[844,390,69],[568,320,48],[640,360,48],[390,844,82],[471,799,52],[1920,1080,48]]){
      frameViewport(cam,w,h,bar,true);
      move(neutral,car,sample,true,59,false,false,undefined,undefined,true);
      cam.updateMatrixWorld(true);
      centered();
      const panelBottom=projected('LCD-Void').max.y*h/360;
      assert.ok(panelBottom<h-bar,`${w}×${h} panel at ${panelBottom}, bar at ${h-bar}`);
      const horizon=new T.Vector3(0,0,-1000).project(cam);
      assert.ok((1-horizon.y)*h*.5>43);
    }
    frameViewport(cam,640,360);
    move(neutral,car,sample,true,59,false,false,undefined,undefined,true);
    cam.updateMatrixWorld(true);
    assert.ok(projection.equals(cam.projectionMatrix));
    move(neutral,car,sample,true,59,true,false,undefined,undefined,true,true);
    cam.updateMatrixWorld(true);
    centered();
    assert.equal(cam.fov,mount.track.fov);
    assert.ok(cam.fov<mount.fov&&cam.position.distanceTo(mount.position)<1e-6);
    if(open){
      const l=projected('front-left-wheel-Tyre'),r=projected('front-right-wheel-Tyre');
      // Compare the original T19 wheel span but centre the crop.
      near(r.max.x-l.min.x,599-14,18);
      near(l.min.x+r.max.x,640,.1);
      near(l.min.y,205,11);near(r.min.y,202,11);
      near(projected('HaloPost-Carbon').min.y,249,6);
    }
    for(const x of [-.3,0,.3])assert.equal(cast(x,.15),undefined);
    move(neutral,car,sample,true,59,true,false,undefined,undefined,true);
    cam.updateMatrixWorld(true);
    assert.ok(prior.equals(cam.matrixWorld)&&projection.equals(cam.projectionMatrix));
    const steering={...sample,steeringWheelDeg:104,lateralAccelMps2:19,longitudinalAccelMps2:-9};
    car.updateInstruments!(steering,false,true);
    const turned=helmet.quaternion.clone();
    assert.ok(turned.y>0&&turned.angleTo(new T.Quaternion())<.19);
    car.updateInstruments!(steering,false,false);
    assert.ok(helmet.quaternion.equals(new T.Quaternion()));
    car.updateInstruments!(steering,false,true);
    assert.ok(helmet.quaternion.equals(turned));
    const pose={...neutral,position:new T.Vector3(39,81,-2),
      quaternion:new T.Quaternion().setFromEuler(new T.Euler(.13,-1.6,.4))};
    body.position.set(0,.012,0);
    body.rotation.set(-.017,.008,.023);
    car.group.position.copy(pose.position);
    car.group.quaternion.copy(pose.quaternion);
    car.group.updateMatrixWorld(true);
    cam.aspect=9/16;
    move(pose,car,steering,true,40,true,false,undefined,undefined,true);
    assert.ok(cam.position.distanceTo(body.localToWorld(mount.position.clone()))<1e-6);
    assert.ok(cam.quaternion.angleTo(body.getWorldQuaternion(new T.Quaternion()).multiply(mount.rotation))<1e-6);
    assert.ok(cam.fov>=mount.fov&&cam.fov<=96&&cam.projectionMatrix.elements.every(Number.isFinite));
    car.setPose(0,0,0,true);
    assert.ok(!helmet.visible&&!seat.visible&&get('Column').visible);
    car.setPose(0,0,0,false);
    assert.ok(helmet.visible&&seat.visible&&!get('Column').visible);
    car.setPose(0,0,0,true,true,true);
    assert.ok(helmet.visible&&seat.visible&&get('Column').visible);
  }finally{car.dispose()}
});

test('software mounts also differ from the seat camera',()=>{
  for(const profile of vehicleProfiles){
    const car=createCarModel(profile);
    try{
      const cam=new T.PerspectiveCamera(59,16/9,.08,1200);
      driveCamera(cam)(neutral,car,sample,true,59,false,true,undefined,undefined,true);
      assert.ok(cam.position.distanceTo(car.driverEye)>.2);
      assert.ok(cam.position.equals(car.onboard!.position));
    }finally{car.dispose()}
  }
});

test('pitch is a local lens rotation on three travelling cameras and a target-preserving elevation in Orbit',async()=>{
  const profile=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const raw=readFileSync('public/drive/models/aeroFormula.glb');
  const car=await loadVehicle(profile,Uint8Array.from(raw).buffer);
  const cam=new T.PerspectiveCamera(59,390/844,.08,1200),move=driveCamera(cam);
  try{
    const pose={...neutral,quaternion:new T.Quaternion().setFromEuler(new T.Euler(.056,-.8,-.19))};
    pose.up=neutral.up.clone().applyQuaternion(pose.quaternion);
    for(const mode of ['driver','onboard','chase'] as const){
      const set=(degrees:number)=>move(pose,car,sample,mode!=='chase',59,false,false,
        undefined,undefined,mode==='onboard',false,degrees);
      set(0);
      const position=cam.position.clone(),base=cam.quaternion.clone();
      for(const value of [-20,-7,12,20,33,NaN,0]){
        set(value);
        const angle=Number.isFinite(value)?T.MathUtils.clamp(value,-20,20):0;
        const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),T.MathUtils.degToRad(angle));
        assert.ok(cam.position.distanceTo(position)<1e-7);
        assert.ok(cam.quaternion.angleTo(base.clone().multiply(turn))<1e-6);
      }
    }
    const view=inspectionView('front');
    for(const value of [-3,-37,-88]){
      setInspectionPitch(view,value);
      move(neutral,car,sample,false,59,false,false,view);
      const forward=cam.getWorldDirection(new T.Vector3());
      assert.ok(Math.abs(T.MathUtils.radToDeg(Math.asin(forward.y))-value)<.2);
      const focal=cam.position.clone().addScaledVector(forward,cam.focus);
      assert.ok(Math.abs(focal.x)<1e-6&&focal.y>0&&focal.y<1);
    }
    car.setPose(0,0,0,true);
    cam.aspect=390/844;
    move(neutral,car,sample,true,59,false);
    assert.equal(car.mirrors!.inFrame(cam),false);
    cam.aspect=2;
    cam.updateProjectionMatrix();
    move(neutral,car,sample,true,59,false);
    assert.equal(car.mirrors!.inFrame(cam),true);
    car.setHalo!(false);
    for(const name of ['HaloArch','HaloPost'])assert.equal(car.group.getObjectByName(name)!.visible,false);
    car.setPose(0,0,0,false);
    for(const name of ['HaloArch','HaloPost'])assert.equal(car.group.getObjectByName(name)!.visible,true);
  }finally{car.dispose()}
});
