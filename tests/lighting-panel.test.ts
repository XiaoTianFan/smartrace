import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {tracks} from '../src/data';
import {vehicleProfiles} from '../src/model/vehicles';
import type {LapFrame} from '../src/model';
import {lightFor} from '../src/three/daylight';
import {groundLight} from '../src/three/groundLight';
import {mountDisplay} from '../src/three/wheel';
import {surfaceFabric,knit,weave} from '../src/three/detail';
import atlas from '../src/three/sunlight.json';

test('cockpit fabrics reuse the filtered colour sample for roughness',()=>{
  for(const texture of [knit(),weave(false),weave(true)]){
    const m=new T.MeshStandardMaterial();
    surfaceFabric(m,texture);
    const shader={...T.ShaderLib.standard};
    m.onBeforeCompile(shader as Parameters<typeof m.onBeforeCompile>[0],{} as T.WebGLRenderer);
    assert.equal(m.map,texture);
    assert.equal(m.roughnessMap,null);
    assert.match(shader.fragmentShader,/roughness \* sampledDiffuseColor\.g/);
    assert.doesNotMatch(shader.fragmentShader,/<roughnessmap_fragment>/);
    assert.equal(texture.colorSpace,T.NoColorSpace);
    texture.dispose();m.dispose();
  }
});

test('baked sunlight matches the dimensions and light direction on every installed layout',()=>{
  assert.deepEqual(Object.keys(atlas).sort(),tracks.map(x=>x.id).sort());
  for(const {id} of tracks){
    const entry=atlas[id as keyof typeof atlas];
    const style=lightFor(id);
    assert.equal(entry.azimuth,style.azimuth);
    assert.equal(entry.elevation,style.elevation);
    const map=new T.Texture();
    const apply=groundLight(id,(path,linear)=>{
      assert.equal(path,'light/'+id+'.webp');
      assert.equal(linear,true);
      const file=readFileSync('public/drive/'+path);
      assert.equal(file.toString('ascii',12,16),'VP8 ');
      assert.equal(file.readUInt16LE(26)&0x3fff,entry.width);
      assert.equal(file.readUInt16LE(28)&0x3fff,entry.height);
      return map;
    });
    assert.ok(apply);
    assert.equal(map.flipY,false);
    assert.equal(map.wrapS,T.ClampToEdgeWrapping);
    assert.equal(map.wrapT,T.ClampToEdgeWrapping);
    const material=new T.MeshStandardMaterial();
    apply(material);
    const shader={fragmentShader:'#include <lights_fragment_begin>\n#include <lights_fragment_end>',vertexShader:'#include <begin_vertex>',uniforms:{}};
    material.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
    assert.equal(shader.fragmentShader.match(/texture(?:2D|Grad)\(groundLight,/g)?.length,1);
    if(id==='suzuka-gp'){
      assert.ok('underpass' in entry);
      assert.match(shader.vertexShader,/fieldHeight = position.y/);
      assert.match(shader.fragmentShader,/textureGrad\(groundLight,receiverUV,dFdx\(fieldUV\),dFdy\(fieldUV\)\)/);
      const u=shader.uniforms as Record<string,T.IUniform>;
      const box=u.deckBox.value as T.Vector4,offset=u.deckOffset.value as T.Vector4;
      assert.match(shader.fragmentShader,/min\(fieldUV.y,deckOffset.w\)/);
      assert.equal(offset.w,(entry.underpass.height-.5)/entry.height);
      assert.ok(box.y+box.w<offset.w&&box.y+offset.y-box.w>offset.w);
      assert.ok(Math.abs(offset.x)>box.z*2||Math.abs(offset.y)>box.w*2);
      const track=tracks.find(t=>t.id===id)!;
      for(const [station,lower] of [[2559,true],[4932,false]] as const){
        const near=track.centerline.reduce((a,b)=>
          Math.abs(a.u*track.lengthM-station)<Math.abs(b.u*track.lengthM-station)?a:b);
        const x=(near.x-entry.origin[0])/(entry.width*entry.step);
        const y=(near.y-entry.origin[1])/(entry.height*entry.step);
        assert.ok(Math.abs(x-box.x)<box.z&&Math.abs(y-box.y)<box.w);
        assert.ok(near.elevationM!==undefined);
        assert.equal(near.elevationM<offset.z,lower);
        assert.ok(x+offset.x>0&&x+offset.x<1&&y+offset.y>0&&y+offset.y<1);
      }
    }else{
      assert.match(shader.fragmentShader,/texture2D\(groundLight,fieldUV\)/);
      assert.doesNotMatch(shader.vertexShader,/fieldHeight/);
    }
    assert.match(shader.fragmentShader,/\.gb;/);
    assert.equal(shader.fragmentShader.includes('mix(.91,fieldSample.r,fieldSample.a)'), 'floodlights' in entry);
    assert.match(shader.fragmentShader,/localVisibility\.x\*directionalLightShadow\.shadowIntensity/);
    assert.match(shader.fragmentShader,/indirectDiffuse \*= .*shelter/);
    assert.match(shader.fragmentShader,/indirectSpecular \*= .*shelter/);
    assert.match(shader.vertexShader,/position.x,-position.z/);
    assert.equal((shader.uniforms as Record<string,T.IUniform>).groundLight.value,map);
    material.dispose();map.dispose();
  }
});

test('the LCD keeps a single texture across seeks, full lock, brake and throttle updates',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'document');
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,'document',old);
    else Reflect.deleteProperty(globalThis,'document');
  });
  const labels:string[]=[];
  const ctx={fillRect(){},fillText:(s:string)=>labels.push(s)};
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement:()=>({width:0,height:0,getContext:()=>ctx}),
  }});
  const panel=new T.Group(),wheel=new T.Group(),dash=new T.Group();
  const show=mountDisplay(panel,wheel,dash,vehicleProfiles.find(v=>v.id==='aeroFormula')!);
  const mesh=panel.getObjectByName('lap-display') as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
  const map=mesh.material.map!;
  const shader={fragmentShader:T.ShaderLib.basic.fragmentShader,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  assert.deepEqual(labels,[...'0123456789°','KM/H','LEFT','RIGHT','CTR','BRK','THR','DRS']);
  assert.ok(!shader.fragmentShader.includes('#include <map_fragment>'));
  const start=map.version;
  const vector=shader.uniforms.display.value;
  for(let i=0;i<=1000;i++){
    const speedKph=i%318,steeringWheelDeg=i-500;
    const brakePct=i%2?i%101:0,throttlePct=i%2?0:100-i%101;
    show({speedKph,steeringWheelDeg,brakePct,throttlePct} as LapFrame);
    assert.equal(shader.uniforms.display.value,vector);
    assert.deepEqual(vector.toArray(),[speedKph,steeringWheelDeg,brakePct,throttlePct]);
    assert.equal(mesh.material.map,map);
    assert.equal(map.version,start);
  }
  assert.equal(labels.length,18);
  const shift=shader.uniforms.shiftReading.value;
  show({speedKph:259.9,steeringWheelDeg:0,brakePct:0,throttlePct:100} as LapFrame);
  // Shift selection and gear ratio are distinct. On the calibrated
  // six-to-seven shift the driver upshifts shy of the rev limiter.
  assert.equal(shift.x,6);assert.ok(Math.abs(shift.y-259.9/267)<1e-5);
  show({speedKph:260.1,steeringWheelDeg:0,brakePct:0,throttlePct:100} as LapFrame);
  assert.equal(shift.x,7);assert.ok(Math.abs(shift.y-260.1/303)<1e-5);
  assert.equal(shift.z,0);
  // Hold the other channels fixed across a paused seek.
  const point={speedKph:260.1,steeringWheelDeg:0,brakePct:0,throttlePct:100} as LapFrame;
  for(const u of [.1,.55,1,.6,0]){
    show(point,u);
    assert.equal(shift.z,u);
    assert.equal(shift.x,7);
  }
  assert.equal(mesh.userData.shift,shift);
  assert.equal(map.version,start);
});
