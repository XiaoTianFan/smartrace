import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {tracks} from '../src/data';
import {daylight} from '../src/three/daylight';
import {reflectedTrack} from '../src/three/reflections';

test('every track has one correctly sized band of horizon reflections with alpha',()=>{
  const scene=new T.Scene();
  const light=new T.DirectionalLight();
  const rig=daylight(scene,light,()=>{});
  let released=0;
  for(const [i,track] of tracks.entries()){
    rig.setTrack(track.id);
    const image=rig.band!;
    assert.equal(released,i);
    image.addEventListener('dispose',()=>released++);
    assert.equal(image.name,'radiance/'+track.id);
    assert.equal(image.flipY,false);
    assert.equal(image.generateMipmaps,false);
    assert.equal(image.minFilter,T.LinearFilter);
    assert.equal(image.colorSpace,T.SRGBColorSpace);
    rig.setTrack(track.id);
    assert.equal(rig.band,image);
    const data=readFileSync('public/drive/'+image.name+'.webp');
    assert.equal(data.toString('ascii',12,16),'VP8X');
    assert.equal(data[20]&16,16,'missing opacity');
    assert.equal(data.readUIntLE(24,3)+1,24*68,track.id);
    assert.equal(data.readUIntLE(27,3)+1,20*Math.ceil(track.lengthM/(8*24)),track.id);
  }
  rig.dispose();
  assert.equal(released,tracks.length);
  assert.equal(rig.band,undefined);
});

test('paint and glass retain prior shaders and sample the same world lighting across lap seams',()=>{
  const paint=new T.MeshPhysicalMaterial(),glass=new T.MeshStandardMaterial();
  paint.onBeforeCompile=program=>{program.uniforms.livery={value:23}};
  const set=reflectedTrack([paint,undefined,glass]);
  const compile=(m:T.MeshStandardMaterial)=>{
    const shader={fragmentShader:T.ShaderLib.physical.fragmentShader,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
    m.onBeforeCompile(shader,{} as T.WebGLRenderer);
    assert.match(shader.fragmentShader,/trackOrigins/);
    assert.match(shader.fragmentShader,/uniform sampler2D trackBand/);
    assert.match(shader.fragmentShader,/clearcoatRadiance \+=/);
    return shader.uniforms;
  };
  const a=compile(paint),b=compile(glass);
  assert.equal(a.livery.value,23);
  assert.equal(a.trackBand,b.trackBand);
  assert.equal(a.trackOrigins,b.trackOrigins);
  assert.equal(a.trackState,b.trackState);
  const texture=new T.Texture();
  set(texture,.2);
  assert.equal(a.trackState.value.z,0);
  assert.equal(a.trackBand.value,null);
  texture.image={width:1632,height:40};
  set(texture,1);
  assert.equal(a.trackBand.value,texture);
  assert.deepEqual(a.trackOrigins.value.toArray(),[0,0,68,0]);
  assert.deepEqual(a.trackState.value.toArray(),[0,1/40,1]);
  set(texture,23.5/48);
  assert.deepEqual(a.trackOrigins.value.toArray(),[23*68,0,0,20]);
  for(const q of [-.5/48,47.5/48,95.5/48]){
    set(texture,q);
    assert.deepEqual(a.trackOrigins.value.toArray(),[23*68,20,0,0]);
    assert.ok(Math.abs(a.trackState.value.x-.5)<1e-10);
  }
  set(texture,NaN);
  assert.equal(a.trackState.value.z,0);
  texture.image={width:1,height:1};set(texture,.2);
  assert.equal(b.trackBand.value,null);
  set(undefined,.9);
  assert.equal(b.trackState.value.z,0);
  paint.dispose();glass.dispose();texture.dispose();
});
