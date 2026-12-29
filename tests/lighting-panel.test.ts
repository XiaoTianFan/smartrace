import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {tracks} from '../src/data';
import type {LapFrame} from '../src/model';
import {lightFor} from '../src/three/daylight';
import {groundLight} from '../src/three/groundLight';
import {mountDisplay} from '../src/three/wheel';
import atlas from '../src/three/sunlight.json';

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
    const shader={fragmentShader:'#include <lights_fragment_begin>',vertexShader:'#include <begin_vertex>',uniforms:{}};
    material.onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms,{} as T.WebGLRenderer);
    assert.match(shader.fragmentShader,/texture2D\(groundLight,fieldUV\)/);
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
  const show=mountDisplay(panel,wheel,dash);
  const mesh=panel.getObjectByName('lap-display') as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>;
  const map=mesh.material.map!;
  const shader={fragmentShader:T.ShaderLib.basic.fragmentShader,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  assert.deepEqual(labels,[...'0123456789°','KM/H','LEFT','RIGHT','CTR','BRK','THR']);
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
  assert.equal(labels.length,17);
});
