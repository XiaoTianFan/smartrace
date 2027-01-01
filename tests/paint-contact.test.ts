import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {vehicleProfiles} from '../src/model';
import {loadVehicle,stockPaint} from '../src/three/vehicleAsset';
import {attachContact,roadContact} from '../src/three/roadContact';
import {surfaceFinish} from '../src/three/surfaceFinish';
import {daylight} from '../src/three/daylight';
import {reflectedTrack} from '../src/three/reflections';
import {livery} from '../src/three/livery';

function compile(m:T.MeshStandardMaterial){
  const shader={...T.ShaderLib.physical,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
  m.onBeforeCompile(shader,{} as T.WebGLRenderer);
  return shader;
}

test('light from multiple floodlight banks respects the same underfloor coverage',()=>{
  const day=new T.MeshStandardMaterial(),night=day.clone();
  attachContact(new T.Group())(day);
  attachContact(new T.Group(),true)(night);
  const lit=compile(night),sun=compile(day);
  assert.notEqual(day.customProgramCacheKey(),night.customProgramCacheKey());
  assert.doesNotMatch(sun.fragmentShader,/seal \*=/);
  assert.match(lit.fragmentShader,/seal \*= 1\.-\.92\*cover/);
  assert.equal(lit.fragmentShader.match(/textureLod\(underbodyField/g)?.length,2);
  assert.deepEqual(Object.keys(lit.uniforms),Object.keys(sun.uniforms));
  day.dispose();night.dispose();
});

test('the road receiver shares one car frame through elevation, banking and steering',()=>{
  const group=new T.Group(),material=new T.MeshStandardMaterial(),kerb=material.clone();
  const contact=attachContact(group),set=roadContact(group)!;
  material.onBeforeCompile=shader=>{shader.uniforms.weather={value:7}};
  contact(material);contact(kerb);
  const a=compile(material),b=compile(kerb),u=a.uniforms;
  assert.equal(u.weather.value,7);
  assert.equal(u.underbodyField,b.uniforms.underbodyField);
  assert.equal(u.contactPivots.value,b.uniforms.contactPivots.value);
  assert.equal(u.worldToCar.value,b.uniforms.worldToCar.value);
  assert.match(a.fragmentShader,/reflectedLight.indirectDiffuse \*=/);
  assert.match(a.vertexShader,/worldToCar \* \(modelMatrix/);
  const field=new T.Texture(),halfTrack=.79,halfBase=1.32;
  const position=new T.Vector3(173,93,-118);
  const up=new T.Vector3(0,1,0),right=new T.Vector3(1,0,0),forward=new T.Vector3(0,0,-1);
  for(const headingRad of [0,.81,-2,Math.PI]){
    const quaternion=new T.Quaternion().setFromEuler(new T.Euler(.14,headingRad,.12,'YXZ'));
    const pose={position,quaternion,right,up,forward,headingRad};
    for(const turn of [-.47,0,.28]){
      set(pose,{field,halfTrack,halfBase},turn);
      assert.equal(u.underbodyField.value,field);
      const [x,z,c,s]=u.contactPivots.value.toArray();
      for(const sign of [-1,1]){
        const offset=new T.Vector3(.07,.01,-.19),pivot=new T.Vector3(sign*halfTrack,0,-halfBase);
        const p=offset.clone().applyAxisAngle(up,turn).add(pivot).applyQuaternion(quaternion).add(position)
          .applyMatrix4(u.worldToCar.value);
        // Inverse of the shader's rotating hub transform, in metres.
        const dx=p.x-sign*x,dz=p.z+z;
        assert.ok(Math.abs(c*dx-s*dz-offset.x)<1e-10);
        assert.ok(Math.abs(s*dx+c*dz-offset.z)<1e-10);
        assert.ok(Math.abs(p.y-offset.y)<1e-10);
      }
    }
    set(pose,undefined,0);
    assert.equal(u.underbodyField.value,null);
    assert.equal(u.contactPivots.value.x,0);
  }
});

test('sky, road, base tint and finish controls compose without rebinding a material',()=>{
  const scene=new T.Scene(),rig=daylight(scene,new T.DirectionalLight(),()=>{});
  const body=new T.MeshPhysicalMaterial(),glass=new T.MeshPhysicalMaterial();
  body.name='Lacquer';glass.name='Window';
  const tint=livery(body,false),mask=new T.Texture();
  const coat=surfaceFinish([body,glass],mask),reflect=reflectedTrack([body,glass]);
  const program=compile(body),window=compile(glass);
  assert.equal(program.uniforms.paintSurface,window.uniforms.paintSurface);
  assert.equal(program.uniforms.paintSurface.value,mask);
  assert.equal(program.uniforms.paintState,window.uniforms.paintState);
  assert.equal(program.uniforms.trackSky,window.uniforms.trackSky);
  assert.equal((program.vertexShader.match(/attribute vec3 paintPosition/g)||[]).length,1);
  assert.equal((window.vertexShader.match(/attribute vec3 paintPosition/g)||[]).length,1);
  const key=body.customProgramCacheKey();
  tint(stockPaint.touringRWD,'Twin stripes');
  coat('Satin');
  assert.equal(program.uniforms.paintLayout.value,1);
  assert.deepEqual(window.uniforms.paintState.value.toArray(),[1,0]);
  coat('Race-worn');
  assert.deepEqual(program.uniforms.paintState.value.toArray(),[0,1]);
  coat();
  assert.deepEqual(program.uniforms.paintState.value.toArray(),[0,0]);
  assert.equal(body.customProgramCacheKey(),key);
  for(const track of ['cota-gp','yas-marina-gp','brands-hatch-gp']){
    rig.setTrack(track);
    const sky=rig.reflection.sky!;
    sky.image={width:3072,height:1536};
    reflect(rig.band,.12,rig.reflection);
    assert.equal(window.uniforms.trackSky.value,sky);
    assert.equal(program.uniforms.trackDome.value.w<0,track==='yas-marina-gp');
    assert.ok(program.uniforms.skySun.value.distanceTo(rig.reflection.sun)<1e-10);
  }
  rig.dispose();
  reflect(undefined,.1,rig.reflection);
  assert.equal(program.uniforms.trackSky.value,null);
  assert.equal(program.uniforms.trackDome.value.z,0);
});

test('production car finishes use object-locked projections and release both owned textures',async()=>{
  for(const v of vehicleProfiles){
    const src=readFileSync('public/drive/models/'+v.id+'.glb');
    const car=await loadVehicle(v,src.buffer.slice(src.byteOffset,src.byteOffset+src.length) as ArrayBuffer);
    car.setPaint!(stockPaint[v.id],'Two-tone','Satin');
    const field=car.underside!.field;
    assert.equal(field.name,'contact/'+v.id);
    assert.equal(field.colorSpace,T.NoColorSpace);
    assert.equal(field.flipY,false);
    const channels=new Set<string>(),masks=new Set<T.Texture>();
    car.group.traverse(o=>{
      if(!(o instanceof T.Mesh)||o.layers.isEnabled(1))return;
      const mat=o.material as T.MeshStandardMaterial;
      if(!['Lacquer','Window','Pin','Flash'].includes(mat.name))return;
      const pos=o.geometry.getAttribute('paintPosition');
      assert.equal(pos.count,o.geometry.getAttribute('position').count);
      assert.equal(pos.normalized,true);
      channels.add(mat.name);
      const shader=compile(mat);
      masks.add(shader.uniforms.paintSurface.value);
      assert.deepEqual(shader.uniforms.paintState.value.toArray(),[1,0]);
    });
    assert.equal(channels.size,v.id==='aeroFormula'?3:4);
    assert.equal(masks.size,1);
    const [mask]=masks;
    assert.equal(mask.colorSpace,T.NoColorSpace);
    assert.equal(mask.wrapS,T.RepeatWrapping);
    let released=0;
    for(const t of [field,mask])t.addEventListener('dispose',()=>released++);
    car.dispose();
    assert.equal(released,2);
  }
});
