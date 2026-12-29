import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {makeRasterizer,type Raster} from '../src/three/portableRenderer';
import {runFrame,type Packet,type Presented} from '../src/three/portableCommands';
import {frameViewport} from '../src/three/camera';

const file=readFileSync('src/three/portable.wasm');
const module=new WebAssembly.Module(Uint8Array.from(file));

function sample(worker?:Worker,wake?:()=>void){
  // The rasterizer only needs to present RGBA bytes through Canvas2D.
  // DataTexture fixtures keep the test independent of native GL and fonts.
  const size=64;
  let frame=new Uint8ClampedArray();
  const context={
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:(value:{data:Uint8ClampedArray<ArrayBuffer>})=>{frame=value.data},
  };
  const surface=()=>({getContext:()=>context} as unknown as HTMLCanvasElement);
  const saved=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{value:{createElement:surface},configurable:true});
  let renderer:ReturnType<typeof makeRasterizer>;
  try{renderer=makeRasterizer(surface(),new WebAssembly.Instance(module).exports,worker,wake)}
  finally{
    if(saved)Object.defineProperty(globalThis,'document',saved);
    else Reflect.deleteProperty(globalThis,'document');
  }
  renderer.setSize(size,size);
  const scene=new T.Scene();
  scene.fog=new T.FogExp2(0x000000,0);
  scene.add(new T.DirectionalLight(),new T.HemisphereLight());
  const camera=new T.PerspectiveCamera(90,1,.1,10);
  const pixel=(x=32,y=32)=>Array.from(frame.slice((size*y+x)*4,(size*y+x+1)*4));
  const draw=()=>renderer.render(scene,camera);
  const tri=(color:number,z=-1)=>{
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([-.8,-.8,z,.8,-.8,z,0,.8,z],3));
    g.setIndex([0,1,2]);
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({color,fog:false,side:T.DoubleSide}));
    mesh.frustumCulled=false;
    scene.add(mesh);
    return mesh;
  };
  return {renderer,scene,tri,draw,pixel,camera};
}

test('software rendering respects the fullscreen instrument clearance',()=>{
  const {camera,tri,draw,pixel}=sample();
  tri(0xff0000);
  draw();
  assert.ok(pixel(32,53)[0]>210);
  frameViewport(camera,64,64,16);
  draw();
  assert.deepEqual(pixel(32,53),[0,0,0,255]);
  assert.ok(pixel(32,39)[0]>210);
  frameViewport(camera,64,64);
  draw();
  assert.ok(pixel(32,53)[0]>210);
});

test('portable asset has a bounded layout and no host imports',()=>{
  assert.equal(WebAssembly.Module.imports(module).length,0);
  assert(file.byteLength<30*1024);
  const api=new WebAssembly.Instance(module).exports;
  assert.deepEqual(['vertexBytes','materialBytes','lightBytes'].map(k=>(api[k] as Function)()),[64,288,128]);
});

test('depth resists draw order and the near plane clips the visible part of a face',()=>{
  const {tri,pixel,draw}=sample();
  const red=tri(0xff0000),blue=tri(0x0000ff,-2);
  for(const order of [-1,1]){
    red.renderOrder=order;
    draw();
    assert(pixel()[0]>210&&pixel()[2]===0);
  }
  red.visible=false;
  draw();
  assert(pixel()[2]>210&&pixel()[0]===0);
  blue.visible=false;
  red.visible=true;
  const pos=red.geometry.attributes.position;
  pos.setZ(2,.2);pos.needsUpdate=true;
  draw();
  assert(pixel()[0]>210);
  pos.setZ(0,.2);pos.setZ(1,.2);pos.needsUpdate=true;
  draw();
  assert.deepEqual(pixel(),[0,0,0,255]);
  assert.equal(pixel()[3],255);
});

test('a dynamic texture keeps its row order, reacts to edits and ignores masked samples',()=>{
  const {tri,pixel,draw}=sample();
  const mesh=tri(0xffffff);
  const pixels=new Uint8Array([0,255,0,255,0,255,0,255,255,0,0,255,255,0,0,255]);
  const texture=new T.DataTexture(pixels,2,2);
  mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute([.1,.15,.1,.15,.1,.15],2));
  mesh.material.map=texture;
  mesh.material.alphaTest=.5;
  texture.needsUpdate=true;
  draw();
  assert(pixel()[1]>210&&pixel()[0]===0);
  texture.flipY=true;
  texture.needsUpdate=true;
  draw();
  assert(pixel()[0]>210&&pixel()[1]===0);
  pixels[11]=0;
  texture.needsUpdate=true;
  draw();
  assert.deepEqual(pixel(),[0,0,0,255]);
  texture.dispose();
});

test('edits can replace buffers, fail safely on bad indices and release their storage',()=>{
  const {scene,renderer,tri,draw,pixel}=sample();
  const warm=tri(0x00ff00);
  draw();
  const g=warm.geometry;
  g.setAttribute('position',new T.Float32BufferAttribute([0,0,.2,0,0,.3,0,0,.4,-.8,-.8,-1,.8,-.8,-1,0,.8,-1],3));
  g.setIndex([0,1,2,3,4,5]);
  draw();
  assert(pixel()[1]>210);
  g.index!.setX(5,10);g.index!.needsUpdate=true;
  assert.throws(draw,/Vertex outside/);
  scene.remove(warm);g.dispose();
  let ceiling=0;
  for(let i=0;i<16;i++){
    const mesh=tri(0x0000ff);
    const xyz=new Float32Array(3*8192);
    xyz.set(mesh.geometry.attributes.position.array);
    mesh.geometry.setAttribute('position',new T.BufferAttribute(xyz,3));
    draw();
    if(i===1)ceiling=renderer.memory();
    scene.remove(mesh);mesh.geometry.dispose();
  }
  assert.equal(renderer.memory(),ceiling);
  assert(pixel()[2]>210);
});

test('a busy worker coalesces seeks and keeps model data until it changes',()=>{
  const remote=new WebAssembly.Instance(module).exports as unknown as Raster;
  const queue:Packet[]=[];
  let wakes=0,stopped=false;
  const worker={
    postMessage:(job:Packet,transfer:ArrayBuffer[])=>queue.push(structuredClone(job,{transfer})),
    onmessage:null as null|((result:{data:Presented})=>void),
    terminate(){stopped=true},
  };
  const {tri,pixel,draw,renderer}=sample(worker as unknown as Worker,()=>wakes++);
  const model=tri(0xff0000);
  const points=new Float32Array(3*1024);
  points.set(model.geometry.attributes.position.array);
  model.geometry.setAttribute('position',new T.BufferAttribute(points,3));
  const index=Array.from({length:64*3},()=>[0,1,2]).flat();
  model.geometry.setIndex(index);
  draw();draw();draw();
  assert.equal(queue.length,1);
  assert(queue[0].uploads.some(u=>u.byteLength===1024*64));
  const present=()=>worker.onmessage!({data:runFrame(remote,queue.shift()!)});
  present();
  assert(pixel()[0]>210&&pixel()[2]===0);
  assert.equal(wakes,1);
  model.material.color.setHex(0x0000ff);
  draw();
  assert.equal(queue[0].uploads.length,0);
  present();
  assert(pixel()[2]>210&&pixel()[0]===0);
  assert.equal(wakes,1);
  renderer.dispose();
  assert(stopped);
  assert.equal(worker.onmessage,null);
});
