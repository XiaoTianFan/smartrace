import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {gunzipSync} from 'node:zlib';
import * as T from 'three';
import {tracks} from '../src/data';
import {vehicleProfiles,sampleLapAtProgress} from '../src/model';
import {optimizationRecordFor} from '../src/lib/optimizedDefaults';
import {replayPath,unpackReplay} from '../src/lib/replayFile';
import {exposureSeconds,exposureVector} from '../src/three/roadExposure';
import {poseAtFrame} from '../src/three/driveMath';
import {loadVehicle} from '../src/three/vehicleAsset';
import {createGhost} from '../src/three/ghost';
import {mountRimExposure} from '../src/three/rimExposure';

const track=tracks.find(t=>t.id==='cota-gp')!;

test('a fixed radiator sharing a spoke finish stays visible in motion',()=>{
  const body=new T.Group(),wheel=new T.Group(),mat=new T.MeshStandardMaterial();
  mat.name='Forged';
  const spoke=new T.Mesh(new T.BoxGeometry(),mat),radiator=spoke.clone();
  wheel.name='front-left-wheel';
  wheel.add(spoke);
  body.add(wheel,radiator);
  const expose=mountRimExposure(body,.34,.3525)!;
  for(const moving of [true,false,true]){
    expose(false,moving ? .2 : 0);
    assert.equal(spoke.visible,!moving);
    assert.ok(radiator.visible);
  }
  spoke.geometry.dispose();
  mat.dispose();
});

for(const profile of vehicleProfiles){
  test(profile.id+' exposure follows axle speed and disappears on pause, seek and camera changes',async()=>{
    const bytes=readFileSync('public/drive/models/'+profile.id+'.glb');
    const car=await loadVehicle(profile,Uint8Array.from(bytes).buffer);
    try{
      const record=optimizationRecordFor(track,profile,'forward')!;
      const raw=gunzipSync(readFileSync('public'+replayPath(record)));
      const {lap}=unpackReplay(Uint8Array.from(raw).buffer,track,profile,record);
      const f=sampleLapAtProgress(lap,680/track.lengthM);
      assert.ok(f.speedMps*exposureSeconds>.014);
      const pose=poseAtFrame(lap,f);
      const vector=new T.Vector3();
      for(const sign of [-1,1]){
        const curvature1pm=sign*.023;
        const {x,y,z}=exposureVector(vector,pose,{...f,curvature1pm},true);
        const movement=f.speedMps*exposureSeconds;
        assert.ok(Math.abs(x+pose.position.z*z-movement*pose.forward.x)<1e-12);
        assert.ok(Math.abs(y-pose.position.x*z-movement*pose.forward.z)<1e-12);
        assert.ok(Math.abs(z-curvature1pm*movement*Math.cos(f.gradeRad))<1e-10);
      }
      assert.equal(exposureVector(vector,pose,f,false).lengthSq(),0);
      const rims=profile.id!=='aeroFormula';
      const wheels=['front-left','front-right','rear-left','rear-right'].map((id,i)=>{
        const wheel=car.group.getObjectByName(id+'-wheel')!;
        const part=(name:string)=>wheel.children.find(o=>o instanceof T.Mesh&&o.material.name===name) as T.Mesh;
        const tyre=part('Tyre');
        const radius=i<2?car.wheelRadiusM:car.rearRadiusM??car.wheelRadiusM;
        const {sidewall:ink,tyreBand}=tyre.material as T.MeshStandardMaterial & {sidewall:T.Texture;tyreBand:T.Vector3};
        assert.deepEqual(tyreBand.toArray(),[radius,i,i%2?1:-1]);
        const solid=part('Forged'),lip=part('RimLip'),sweep=part('RimMotion');
        assert.equal(!!sweep,rims);
        if(rims){
          const rate=sweep.geometry.getAttribute('spokeScale');
          assert.ok(Math.abs(rate.getX(0)*radius*2*Math.PI-10)<1e-6);
          // A disabled Blender object can export in world coordinates.
          // Check the rotating face against all four local axle frames.
          assert.ok(Math.abs(sweep.position.y)+Math.abs(sweep.position.z)<1e-5);
          assert.ok(Math.abs(sweep.position.x)<.17);
          assert.equal(Math.sign(sweep.position.x),i%2?1:-1);
          assert.equal(Math.sign(sweep.scale.x),i%2?1:-1);
          const uv=sweep.geometry.getAttribute('uv');
          const qs=[],widths=[];
          for(let j=0;j<uv.count;j++){
            qs.push(uv.getX(j));widths.push(uv.getY(j));
            assert.ok(rate.getY(j)>0&&rate.getY(j)<.5);
          }
          const gt=profile.id==='touringRWD';
          assert.ok(Math.abs(Math.max(...qs)-(gt ? .17*5/Math.PI : 0))<.0001);
          assert.ok(Math.min(...widths)>.05&&Math.min(...widths)<.12);
          assert.ok(Math.max(...widths)>.45);
        }
        return {letter:part('Sidewall'),ink,solid,lip,sweep};
      });
      function verify(driver:boolean,spin:boolean,ink:boolean){
        for(const [i,part] of wheels.entries()){
          const exposed=!driver||i<2;
          assert.equal(part.letter.visible,exposed&&!ink);
          if(rims){
            assert.equal(part.solid.visible,exposed&&!spin);
            assert.equal(part.lip.visible,exposed&&!spin);
            assert.equal(part.sweep.visible,exposed&&spin);
          }
        }
      }
      verify(true,false,false);
      car.setPose(.18,.41,.01,false);
      car.updateInstruments!(f,true);
      verify(false,true,false);
      for(const {ink} of wheels)ink.image={width:1024,height:256};
      car.updateInstruments!(f,true);
      verify(false,true,true);
      car.setPose(.25,2,.2,true);
      verify(true,true,true);
      const ghost=createGhost(car);
      try{
        let fronts=0;
        ghost.group.traverse(o=>{
          assert.ok(!o.name.endsWith('-RimMotion'));
          if(o.name.endsWith('-Forged')||o.name.endsWith('-Sidewall')){
            fronts++;
            assert.ok(o.visible);
          }
        });
        assert.equal(fronts,rims?8:4);
      }finally{ghost.dispose()}
      car.setPose(0,0,0,false);
      verify(false,true,true);
      car.updateInstruments!(f,false);
      verify(false,false,false);
      car.updateInstruments!({...f,speedMps:1},true);
      verify(false,false,false);
      car.updateInstruments!(f,true);
      verify(false,true,true);
      car.updateInstruments!(f);
      verify(false,false,false);
    }finally{car.dispose()}
  });
}
