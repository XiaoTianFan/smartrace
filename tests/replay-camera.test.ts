import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {PerspectiveCamera, Mesh, Vector3, Color, Matrix4} from 'three';
import {tracks} from '../src/data';
import {sampleLapAtProgress, sampleLapAtTime, vehicleProfiles} from '../src/model';
import {readReplayLink} from '../src/lib/replayLink';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {driveCamera,frameViewport} from '../src/three/camera';
import {poseAtFrame} from '../src/three/driveMath';
import {attachInspection,inspectionView,inspectionAngle,startingInspection} from '../src/three/inspection';
import {loadVehicle} from '../src/three/vehicleAsset';
import {patterns} from '../src/three/livery';

test('fullscreen extends the view below the controls and leaving restores the lens exactly',()=>{
  for(const [w,h,bar] of [[390,844,82],[844,390,69],[640,360,48],[1920,1080,48]]){
    for(const fov of [42,59,73,98]){
      const above=new PerspectiveCamera(fov,w/(h-bar),.084,1200);
      const full=new PerspectiveCamera(fov,w/h,.084,1200);
      const original=full.projectionMatrix.clone();
      frameViewport(full,w,h,bar);
      for(const x of [-1,0,1])for(const y of [-1,0,1]){
        const p=new Vector3(x,y,.5).unproject(above).project(full);
        assert.ok(Math.abs(p.x-x)<1e-9);
        assert.ok(Math.abs(h*(1-p.y)-(h-bar)*(1-y))<1e-9);
      }
      frameViewport(full,w,h,0);
      assert.deepEqual(full.projectionMatrix,original);
    }
  }
});

test('apex look-ahead is seekable, follows the bank and switches off with motion',async()=>{
  const v=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const bytes=readFileSync('public/drive/models/'+v.id+'.glb');
  const car=await loadVehicle(v,Uint8Array.from(bytes).buffer);
  const cam=new PerspectiveCamera(59,16/9,.084,1200);
  const move=driveCamera(cam);
  for(const id of ['spa-francorchamps-gp','indy-f1-2000']){
    const track=tracks.find(t=>t.id===id)!;
    for(const dir of ['forward','reverse'] as const){
      const rec=optimizationRecordFor(track,v,dir)!;
      const data=gunzipSync(readFileSync('public'+replayPath(rec)));
      const {lap}=unpackReplay(Uint8Array.from(data).buffer,track,v,rec);
      function at(p:number,motion:boolean,look:boolean){
        const f=sampleLapAtProgress(lap,p);
        const pose=poseAtFrame(lap,f);
        move(pose,car,f,true,59,motion,false,undefined,look?lap:undefined);
        return [...cam.position.toArray(),...cam.quaternion.toArray(),cam.fov];
      }
      const forward=(id==='indy-f1-2000'?3510:821)/track.lengthM;
      const p=dir==='forward'?forward:1-forward;
      const first=at(p,true,true);
      assert.ok(first.every(Number.isFinite));
      assert.notDeepEqual(first,at(p,true,false));
      assert.deepEqual(at(p,false,true),at(p,false,false));
      at(.77,true,true);
      assert.deepEqual(at(p,true,true),first);
      const a=at(1-1e-8,true,true),b=at(1e-8,true,true);
      assert.ok(a.every((x,i)=>Math.abs(x-b[i])<.001));
    }
  }
  car.dispose();
});

test('circuit links seek to a station in the selected direction and respect shared sessions',()=>{
  const query='?view=driver&track=cota-gp&car=touringRWD&at=680&dir=reverse';
  const link=readReplayLink(tracks,{search:query,hash:''})!;
  assert.equal(link.session.activeDirection,'reverse');
  assert.equal(link.session.vehicleId,'touringRWD');
  const track=tracks.find(t=>t.id===link.session.trackId)!;
  assert.equal(link.progress,680/track.lengthM);
  assert.equal(readReplayLink(tracks,{search:query,hash:'#shared'}),undefined);
  for(const bad of ['?track=alien','?track=cota-gp&car=none','?track=cota-gp&dir=none']){
    assert.equal(readReplayLink(tracks,{search:bad,hash:''}),undefined);
  }
  for(const bad of ['-1','1e70','NaN']){
    assert.equal(readReplayLink(tracks,{search:'?track=cota-gp&at='+bad,hash:''})?.progress,0);
  }
});

test('inspection links use only named, vehicle-relative views and ignore unrelated camera parameters',()=>{
  for(const key of ['quarter','side','front','top','rear']){
    assert.equal(inspectionAngle(inspectionView(key)),key);
    assert.equal(inspectionView(key).zoom,1);
  }
  assert.deepEqual(inspectionView('constructor'),inspectionView());
  assert.deepEqual(inspectionView('other'),inspectionView());
  const old=Object.getOwnPropertyDescriptor(globalThis,'window');
  try{
    const location={search:'?view=orbit&angle=top'};
    Object.defineProperty(globalThis,'window',{value:{location},configurable:true});
    assert.equal(inspectionAngle(startingInspection()),'top');
    location.search='?view=driver&angle=side';
    assert.equal(inspectionAngle(startingInspection()),'quarter');
  }finally{
    if(old)Object.defineProperty(globalThis,'window',old);
    else Reflect.deleteProperty(globalThis,'window');
  }
});

test('drag, pinch, keyboard and reset update only a mounted orbit camera',()=>{
  const host=Object.assign(new EventTarget(),{setPointerCapture(){},focus(){}});
  const orbit=inspectionView();
  let draws=0;
  const release=attachInspection(host as unknown as HTMLElement,orbit,()=>{draws++});
  const pointer=(type:string,pointerId:number,x:number,y:number)=>{
    host.dispatchEvent(Object.assign(new Event(type),{button:0,pointerId,clientX:x,clientY:y}));
  };
  const key=(key:string)=>host.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key}));
  pointer('pointerdown',1,100,100);pointer('pointermove',1,175,143);
  assert.notEqual(orbit.azimuth,inspectionView().azimuth);
  assert.ok(orbit.elevation>inspectionView().elevation);
  pointer('pointerdown',2,140,143);pointer('pointermove',2,100,143);
  assert.ok(orbit.zoom>1.9);
  pointer('lostpointercapture',2,100,143);pointer('lostpointercapture',1,175,143);
  pointer('pointermove',1,500,100);
  assert.equal(draws,2);
  assert.equal(key('ArrowLeft'),false);
  for(let i=0;i<20;i++){key('ArrowDown');key('-')}
  assert.equal(orbit.zoom,.8);assert.equal(orbit.elevation,.055);
  for(let i=0;i<20;i++){key('ArrowUp');key('=')}
  assert.equal(orbit.zoom,2.28);assert.equal(orbit.elevation,1.535);
  key('Home');
  assert.deepEqual(orbit,inspectionView());
  assert.equal(key('Enter'),true);
  release();key('ArrowRight');
  assert.deepEqual(orbit,inspectionView());
});

test('orbit preserves the full vehicle at default zoom and paint positions span primitive seams',async()=>{
  const track=tracks.find(t=>t.id==='cota-gp')!;
  for(const vehicle of vehicleProfiles){
    const record=optimizationRecordFor(track,vehicle,'forward')!;
    const raw=gunzipSync(readFileSync('public'+replayPath(record)));
    const {lap}=unpackReplay(Uint8Array.from(raw).buffer,track,vehicle,record);
    const station=680/track.lengthM;
    const f=sampleLapAtTime(lap,sampleLapAtProgress(lap,station).timeS);
    assert.ok(Math.abs(f.progress-station)<1e-6);
    const pose=poseAtFrame(lap,f);
    const bytes=readFileSync('public/drive/models/'+vehicle.id+'.glb');
    const car=await loadVehicle(vehicle,Uint8Array.from(bytes).buffer);
    // Body stripes, wheel fairings and the coloured steering rim all carry
    // the same paint-space attribute. The last two turn about different
    // axes and origins. Keep each full bind transform for comparison.
    car.setPose(0,0,0,false);
    car.group.updateMatrixWorld(true);
    const inv=car.group.getObjectByName('Frame')!.matrixWorld.clone().invert();
    const bind=new Map<Mesh, Matrix4>();
    car.group.traverse(o=>{
      if(o instanceof Mesh&&o.geometry.hasAttribute('paintPosition'))
        bind.set(o,inv.clone().multiply(o.matrixWorld));
    });
    car.setPose(.12,-.47,10,false);
    car.group.position.copy(pose.position);
    car.group.quaternion.copy(pose.quaternion);
    car.group.updateMatrixWorld(true);
    for(const paint of patterns)car.setPaint!(['#111111','#122232','#414141'],paint);
    assert.equal(car.group.getObjectByName('RimOutside')?.rotation.z,-.47);
    const world: Vector3[]=[];
    car.group.traverseVisible(o=>{
      if(!(o instanceof Mesh))return;
      const pos=o.geometry.getAttribute('position');
      const paint=o.geometry.getAttribute('paintPosition');
      if(['Lacquer','Flash','Pin','Window'].includes(o.material.name))assert.equal(paint.count,pos.count);
      const toWorld=paint&&o.matrixWorld.clone().multiply(bind.get(o)!.clone().invert());
      for(let i=0;i<pos.count;i+=53) {
        const point=new Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
        if(paint){
          const m=new Vector3().fromBufferAttribute(paint,i).multiplyScalar(3.2767);m.z*=-1;
          const error=point.distanceTo(m.applyMatrix4(toWorld));
          assert.ok(error<.000096,o.name+' '+o.parent?.name+' '+error);
        }
        world.push(point);
      }
    });
    const camera=new PerspectiveCamera(59,1,.075,1200);
    const adjust=driveCamera(camera);
    const clip=new Vector3();
    for (const aspect of [16/9,.558,1]) {
      camera.aspect=aspect;
      for (const elevation of [.055,.268,.65,1.535]) {
        for(let i=0;i<12;i++){
          adjust(pose,car,f,false,59,true,false,{azimuth:i*Math.PI/6,elevation,zoom:1});
          camera.updateMatrixWorld(true);
          for(const p of world){
            clip.copy(p).project(camera);
            if(Math.max(Math.abs(clip.x),Math.abs(clip.y),Math.abs(clip.z))>1)
              assert.fail([vehicle.id,aspect,i,elevation,clip.toArray()].join(' '));
          }
        }
      }
    }
    car.dispose();
  }
});

test('recurring seeks keep tyre, steering, sleeve and pedal-light poses on the sampled frame',async()=>{
  const track=tracks.find(t=>t.id==='spa-francorchamps-gp')!;
  for (const vehicle of vehicleProfiles) {
    const record=optimizationRecordFor(track,vehicle,'forward')!;
    const raw=gunzipSync(readFileSync('public'+replayPath(record)));
    const {lap}=unpackReplay(Uint8Array.from(raw).buffer,track,vehicle,record);
    const bytes=readFileSync('public/drive/models/'+vehicle.id+'.glb');
    const car=await loadVehicle(vehicle,Uint8Array.from(bytes).buffer);
    const wheel=car.group.getObjectByName('Steering')!;
    const lights=car.group.getObjectByName('pedal-feedback') as import('three').InstancedMesh;
    const dash=car.group.getObjectByName('console-feedback') as import('three').InstancedMesh|undefined;
    assert.equal(!!dash,vehicle.id!=='aeroFormula');
    const led=new Color();
    let braked=false, full=false;
    const pivot=car.group.getObjectByName('front-right-steering')!;
    const tyre=car.group.getObjectByName('front-right-wheel')!;
    // A prime stride across the timeline exercises large jumps as well as
    // local pose changes. End on both sides of the lap seam.
    for(let i=0;i<513;i++){
      const f=sampleLapAtTime(lap,i===512?lap.lapTimeS:((i*37)%511)/511*lap.lapTimeS);
      car.setPose(f.roadWheelDeg*Math.PI/180,f.steeringWheelDeg*Math.PI/180,f.sM/car.wheelRadiusM,true);
      car.updateInstruments!(f);
      assert.equal(pivot.rotation.y,f.roadWheelDeg*Math.PI/180);
      assert.equal(tyre.rotation.x,-f.sM/car.wheelRadiusM);
      assert.equal(wheel.rotation.z,f.steeringWheelDeg*Math.PI/180);
      for(const name of ['SleeveL','SleeveR']){
        const arm=car.group.getObjectByName(name)!;
        assert.ok(arm.scale.z>.35 && arm.scale.z<2.5);
        assert.ok(Math.abs(arm.quaternion.length()-1)<.0001);
      }
      if(dash)assert.equal(dash.instanceColor,lights.instanceColor);
      let used=0;
      const brake=Math.round(f.brakePct);
      for(let j=0;j<15;j++){
        lights.getColorAt(j,led);
        if(led.getHex()===0x203136)continue;
        assert.equal(led.getHex(),brake>0?0xff5022:j>11?0xebff91:0x56ffb9);
        used++;
      }
      assert.equal(used,Math.round((brake||Math.round(f.throttlePct))*.15));
      braked ||= used>0&&brake>0;
      full ||= used===15&&!brake;
    }
    assert.ok(braked&&full,vehicle.id);
    car.dispose();
  }
});
