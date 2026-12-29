import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {vehicleProfiles} from '../src/model';
import {loadVehicle} from '../src/three/vehicleAsset';
import {regripFor} from '../src/three/driverHands';

test('normal bends keep a fixed grip and long locks transfer through either lap seam',()=>{
  function transfer(values:number[],i:number){
    return regripFor({samples:values.map(steeringWheelDeg=>({steeringWheelDeg}))},
      {progress:i/values.length,steeringWheelDeg:values[i]});
  }
  assert.equal(transfer([20,74,104,120,97,60,170],2),false);
  assert.equal(transfer([85,123,186,120,65,45,70],6),true);
  assert.equal(transfer([-105,-45,-24,-159,-120],0),true);
  assert.equal(transfer([-143,-130,-78,-51,-111,180],1),false);
  assert.equal(transfer([190,273,313,294,199],1),false);
  assert.equal(transfer([190,273,334,294,199],1),true);
});

test('hands regrip the wheel continuously while the driver sees the complete steering angle',async()=>{
  for(const vehicle of vehicleProfiles){
    const data=readFileSync('public/drive/models/'+vehicle.id+'.glb');
    const car=await loadVehicle(vehicle,Uint8Array.from(data).buffer);
    const child=(name:string)=>car.group.getObjectByName(name)!;
    const wheel=child('Steering'),frame=child('Frame');
    const hands=[child('HandL'),child('HandR')];
    const sleeves=[child('SleeveL'),child('SleeveR')];
    const upper=[child('UpperArmL'),child('UpperArmR')];
    const lastElbow=[new T.Vector3(),new T.Vector3()];
    const last=[new T.Vector3(),new T.Vector3()];
    const previous=[new T.Quaternion(),new T.Quaternion()];
    const left=child('HandL-Knit') as T.Mesh;
    const right=child('HandR-Knit') as T.Mesh;
    assert.equal(left.geometry,right.geometry);
    assert.notEqual(left.morphTargetInfluences,right.morphTargetInfluences);
    assert.equal((child('front-left-wheel-Tyre') as T.Mesh).geometry,
      (child('front-right-wheel-Tyre') as T.Mesh).geometry);
    const colors=['#236018','#ee4110','#e3ffa8'] as const;
    car.setPaint?.(colors);
    for(const [i,suffix] of ['Cuff','Piping'].entries()){
      const panel=child('HandL-'+suffix) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
      assert.equal(panel.material.map!.name,'glove twill');
      assert.equal(panel.material.color.getHexString(),colors[i+1].slice(1));
      assert.equal(panel.material.metalness,0);
    }
    const eye=frame.userData.eye;
    const [width,drop,back,upperLength,foreLength]=frame.userData.arm;
    assert.ok(upperLength>=.29&&upperLength<.34&&foreLength>=.27&&foreLength<.31);
    const first=-450,lastAngle=450;
    // This range covers both locks of every stock configuration and spans
    // five changes of grip. No integration between frames is necessary.
    for(let degree=first;degree<=lastAngle;degree++){
      const radians=T.MathUtils.degToRad(degree);
      car.setPose(.17,radians,0,true);
      assert.equal(wheel.rotation.z,radians);
      assert.ok(hands.some(hand=>Math.abs(hand.position.z)<1e-6),'one glove stays on the rim');
      for(let i=0;i<2;i++){
        const arm=sleeves[i],hand=hands[i];
        const fingers=child(i?'HandR-Knit':'HandL-Knit') as T.Mesh;
        const opening=fingers.morphTargetInfluences![fingers.morphTargetDictionary!.Release];
        assert.ok(Number.isFinite(opening)&&Math.abs(opening-hand.position.z/.045)<1e-6);
        const wrist=new T.Vector3().fromArray(arm.userData.wrist)
          .applyMatrix4(hand.matrix).applyMatrix4(wheel.matrix).applyMatrix4(child('Column').matrix);
        assert.ok(wrist.distanceTo(arm.position)<1e-7);
        const elbow=new T.Vector3(0,0,-arm.userData.length*arm.scale.z)
          .applyQuaternion(arm.quaternion).add(arm.position);
        const proximal=upper[i];
        assert.ok(elbow.distanceTo(proximal.position)<1e-6,'the sleeve seam stays closed');
        const shoulder=new T.Vector3(0,0,-proximal.userData.length*proximal.scale.z)
          .applyQuaternion(proximal.quaternion).add(elbow);
        const rest=new T.Vector3(eye[0]+(i?1:-1)*width,eye[1]+drop,eye[2]+back);
        assert.ok(shoulder.distanceTo(rest)<.080,'shoulder inside harness');
        assert.ok(Math.abs(elbow.distanceTo(wrist)-foreLength)<1e-6);
        assert.ok(Math.abs(elbow.distanceTo(shoulder)-upperLength)<1e-6);
        assert.ok((elbow.x-eye[0])*(i?1:-1)>.058,'elbows stay on their own side');
        if(degree>first){
          assert.ok(elbow.distanceTo(lastElbow[i])<.024,'elbow continuity at '+degree);
          assert.ok(wrist.distanceTo(last[i])<.023,'continuous glove motion for '+vehicle.id+' at '+degree);
          assert.ok(arm.quaternion.angleTo(previous[i])<.13,'continuous sleeve twist at '+degree);
        }
        last[i].copy(wrist);
        lastElbow[i].copy(elbow);
        previous[i].copy(arm.quaternion);
      }
      assert.ok(last[0].distanceTo(last[1])>.084,'separated cuffs at '+degree);
      assert.ok(lastElbow[0].distanceTo(lastElbow[1])>.144,'elbows stay separate at '+degree);
    }
    car.setPose(.18,Math.PI/2,0,true,false);
    assert.ok(hands.every(hand=>hand.rotation.z===0&&hand.position.length()===0));
    car.setPose(.18,Math.PI/2,0,true,true);
    assert.ok(hands[0].position.z>.044);
    assert.ok(left.morphTargetInfluences![0]>.99&&right.morphTargetInfluences![0]===0);
    // The car-fixed camera looks down at the track. Keep that line of
    // sight clear while the upper hand moves across, even at a full lock.
    const ray=new T.Raycaster(car.driverEye,new T.Vector3(0,-3.36,-18).normalize());
    const visible=[...hands,...sleeves,...upper];
    for(const transfer of [true,false]){
      for(let deg=-178;deg<=178;deg+=4){
        if(!transfer&&Math.abs(deg)>=144)continue;
        car.setPose(0,T.MathUtils.degToRad(deg),0,true,transfer);
        car.group.updateMatrixWorld(true);
        const hits=ray.intersectObjects(visible,true);
        assert.equal(hits.length,0,[vehicle.id,deg,transfer,hits[0]?.object.name].join(' '));
      }
    }
    car.setPose(.17,T.MathUtils.degToRad(-413),0,true);
    const poses=sleeves.map(s=>[...s.position.toArray(),...s.quaternion.toArray()]);
    car.setPose(.17,T.MathUtils.degToRad(355),10,false);
    car.setPose(.17,T.MathUtils.degToRad(-413),0,true);
    assert.deepEqual(sleeves.map(s=>[...s.position.toArray(),...s.quaternion.toArray()]),poses);
    car.dispose();
  }
});

test('opposing thumbs and fingers stay on separate sides of a plane during the transfer',async()=>{
  const p=new T.Vector3(),axis=new T.Vector3();
  function support(hand:T.Object3D,sign:number){
    let far=-Infinity;
    hand.traverse(mesh=>{
      if(!(mesh instanceof T.Mesh))return;
      for(let i=0;i<mesh.geometry.attributes.position.count;i++){
        mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);
        far=Math.max(far,sign*p.dot(axis));
      }
    });
    return far;
  }
  for(const profile of vehicleProfiles){
    const asset=readFileSync('public/drive/models/'+profile.id+'.glb');
    const car=await loadVehicle(profile,Uint8Array.from(asset).buffer);
    try{
      const left=car.group.getObjectByName('HandL')!,right=car.group.getObjectByName('HandR')!;
      let closest=Infinity;
      // The axis joins the centres of the grips. Testing every projected
      // vertex also bounds the faces between them, including morph targets.
      for(const sign of [-1,1])for(let angle=82;angle<=151;angle++){
        car.setPose(0,sign*angle*Math.PI/180,0,true,true);
        car.group.updateMatrixWorld(true);
        axis.set(.163,0,.025).applyMatrix4(right.matrixWorld);
        axis.sub(p.set(-.163,0,.025).applyMatrix4(left.matrixWorld)).normalize();
        const separation=-support(right,-1)-support(left,1);
        assert.ok(separation>.006,profile.id+' hands at '+sign*angle+' degrees');
        closest=Math.min(closest,separation);
      }
      console.log('Minimum opposing hand gap (mm)',profile.id,(closest*1000).toFixed(1));
    }finally{car.dispose()}
  }
});
