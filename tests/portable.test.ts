import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {graphicsMode,slowWebGLPlayback,softwareWebGL} from '../src/three/graphicsMode';
import {makeRasterizer,rasterScale,type Raster} from '../src/three/portableRenderer';
import {runFrame,type Packet,type Presented} from '../src/three/portableCommands';
import {frameViewport} from '../src/three/camera';

const file=readFileSync('src/three/portable.wasm');
const module=new WebAssembly.Module(Uint8Array.from(file));

test('Auto reacts to sustained WebGL stalls between advances, ignoring duplicate texture draws',()=>{
  const slow=slowWebGLPlayback();
  assert.equal(slow(0,.95,true),false);
  for(const [i,p] of [.96,.97,.98,.01].entries()){
    assert.equal(slow((i+1)*600,p,true),i===3);
    assert.equal(slow((i+1)*600+25,p,true),false);
  }
  assert.equal(slow(3200,.02,true),false);
});

test('two severe stalls switch before another slow draw, without counting duplicate or isolated frames',()=>{
  const slow=slowWebGLPlayback();
  for(const [ms,progress] of [[0,.0],[1600,.1],[2900,.1],[2910,.2]]){
    assert.equal(slow(ms,progress,true),progress===.2);
  }
  // One change per streak, even if the next call would meet the other threshold.
  assert.equal(slow(4500,.3,true),false);
  assert.equal(slow(6000,.4,true),false);
  assert.equal(slow(6001,.4,false),false);
  for(const [ms,progress] of [[6100,.5],[8600,.6],[9800,.7],[12100,.8]]){
    assert.equal(slow(ms,progress,true),false);
  }
  assert.equal(slow(12200,.85,true),false);
  assert.equal(slow(15000,.9,true),false);
  assert.equal(slow(19000,.95,true),true);
});

test('a pause, manual graphics, hidden pages and isolated shader stalls never build up a switch',()=>{
  const slow=slowWebGLPlayback();
  let ms=0;
  for(let i=0;i<50;i++){
    assert.equal(slow(ms+=1100,i,true),false);
    assert.equal(slow(ms+=16,i+.2,true),false);
    assert.equal(slow(ms+=800,i+.3,true),false);
    assert.equal(slow(ms+=900,i+.4,false),false);
    assert.equal(slow(ms+=1200,i+.5,true),false);
  }
  for(let i=0;i<12;i++)assert.equal(slow(ms+=2000,i,false),false);
});

test('only explicit software drivers opt out of WebGL on initial load in automatic mode',()=>{
  const probe=(name:unknown)=>({
    getExtension:()=>({UNMASKED_RENDERER_WEBGL:123}),
    getParameter:(key:number)=>{assert.equal(key,123);return name},
  } as unknown as WebGL2RenderingContext);
  for(const engine of ['ANGLE (Google, Vulkan, SwiftShader driver)','Mesa llvmpipe (LLVM)','softpipe','Microsoft Basic Render Driver']){
    assert.ok(softwareWebGL(probe(engine)),engine);
  }
  for(const gpu of ['Apple GPU','ANGLE (Intel, Intel UHD Graphics)','GeForce RTX','Adreno','',undefined,123]){
    assert.equal(softwareWebGL(probe(gpu)),false);
  }
  for(const getExtension of [()=>null,()=>{throw new Error('unavailable')}]){
    assert.equal(softwareWebGL({getExtension} as unknown as WebGL2RenderingContext),false);
  }
  assert.deepEqual(['webgl','cpu','auto','WebGL',{cpu:true},null].map(graphicsMode),
    ['webgl','cpu','auto','auto','auto','auto']);
});

test('software stills smooth small canvases without enlarging playback',()=>{
  assert.equal(rasterScale(390*340,false,true),2);
  assert.equal(rasterScale(390*340,true,true),1);
  assert.equal(rasterScale(390*340,false,false),1);
  for(const size of [230_400,480_000,900_000,2_073_600,8_294_400]){
    const paused=rasterScale(size,false,true);
    const moving=rasterScale(size,true,true);
    assert.ok(size*paused*paused<=1_440_001);
    assert.ok(size*moving*moving<=315_001);
    assert.ok(paused>=moving&&moving<=1);
    if(paused>1)assert.ok(size*paused*paused<=576_001);
  }
});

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
  const displayed:string[]=[];
  renderer.onNextFrame(()=>displayed.push('red'));
  draw();
  renderer.onNextFrame(()=>displayed.push('blue'));
  draw();draw();
  assert.deepEqual(displayed,[]);
  assert.equal(queue.length,1);
  assert(queue[0].uploads.some(u=>u.byteLength===1024*64));
  const present=()=>worker.onmessage!({data:runFrame(remote,queue.shift()!)});
  present();
  assert(pixel()[0]>210&&pixel()[2]===0);
  assert.deepEqual(displayed,['red']);
  assert.equal(wakes,1);
  model.material.color.setHex(0x0000ff);
  draw();
  assert.equal(queue[0].uploads.length,0);
  present();
  assert(pixel()[2]>210&&pixel()[0]===0);
  assert.deepEqual(displayed,['red','blue']);
  assert.equal(wakes,1);
  renderer.dispose();
  assert(stopped);
  assert.equal(worker.onmessage,null);
});

test('a failed presentation wakes the paused view for fallback and never claims a ready frame',()=>{
  for(const fault of ['decode','present']){
    const host={
      onmessage:null as null|((event:{data:Presented})=>void),
      onerror:null as null|(()=>void),
      onmessageerror:null as null|(()=>void),
      postMessage(){},terminate(){},
    };
    let wakes=0,ready=false;
    const {draw,renderer}=sample(host as unknown as Worker,()=>wakes++);
    renderer.onNextFrame(()=>{ready=true});
    draw();
    if(fault==='decode')host.onmessageerror!();
    // An invalid buffer exercises the same path as a failed putImageData.
    else host.onmessage!({data:{width:1,height:1,pixels:new Uint8ClampedArray(64)}});
    host.onerror!();
    assert.equal(wakes,1);
    assert.equal(ready,false);
    assert.equal(renderer.pending(),false);
    assert.throws(draw,/worker failed/);
    renderer.dispose();
    assert.equal(host.onmessageerror,null);
    assert.equal(host.onerror,null);
    assert.equal(host.onmessage,null);
  }
});
