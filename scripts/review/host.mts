// Only the host methods used by React and the WebGL scene.
import {gl,surface,width,height,pending,createCanvas} from './context.mts';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {act} from 'react';
import fs from 'node:fs';
import {Worker as NodeWorker} from 'node:worker_threads';
import {pathToFileURL} from 'node:url';

// Match the release renderer for prop inspection. React's development-only
// performance timeline recursively reads all enumerable getters when two
// lap props change, including the complete diagnostics on both. This
// isolated Node host has no DevTools timeline. Muting its optional marker
// before react-test-renderer loads lets us test actual view access.
Reflect.deleteProperty(console,'timeStamp');

const software=process.env.SOFTWARE==='1';
let rendering:Promise<void>|undefined;
if(software&&process.env.RASTER_WORKER){
  const workerData=pathToFileURL(process.env.RASTER_WORKER).href;
  Object.assign(globalThis,{Worker:class{
    thread=new NodeWorker(new URL('../../tests/worker-host.mjs',import.meta.url),{workerData});
    onmessage?:(e:{data:unknown})=>void;
    private complete?:()=>void;
    private fail?:(e:unknown)=>void;
    constructor(){
      this.thread.on('error',error=>{console.error(error);this.fail?.(error)});
      this.thread.on('message',data=>{this.onmessage?.({data});this.complete?.();rendering=undefined});
    }
    postMessage(data:unknown,transfer:ArrayBuffer[]=[]){
      if(!(data instanceof WebAssembly.Module)){
        assert.equal(rendering,undefined,'extra frame in flight');
        rendering=new Promise<void>((resolve,reject)=>{this.complete=resolve;this.fail=reject});
      }
      this.thread.postMessage(data,transfer);
    }
    terminate(){void this.thread.terminate()}
  }});
}
export const display=software?createCanvas(width,height):null;
const target=new EventTarget();
if(display)Object.assign(display,{
  remove(){},setAttribute:surface.setAttribute,getAttribute:surface.getAttribute,
  addEventListener:target.addEventListener.bind(target),removeEventListener:target.removeEventListener.bind(target)
});
if(software)surface.getContext=()=>null;
else {
  // This fixture specifically exercises WebGL, even on a CPU-only CI runner.
  // Model a browser without the optional renderer-name extension. Otherwise
  // Auto correctly redirects llvmpipe to the separate raster-worker path.
  const webgl=new Proxy(gl,{
    get(target,key){
      if(key==='getExtension')return (name:string)=>name==='WEBGL_debug_renderer_info'?null:target.getExtension(name);
      return Reflect.get(target,key);
    }
  });
  surface.getContext=()=>webgl;
}
const host=Object.assign(new EventTarget(),{
  style:{},clientWidth:width,clientHeight:height,closest(){return scene},
  appendChild(view:unknown){assert.equal(view,display??surface)},
  getBoundingClientRect:()=>({width,height}),focus(){},contains(){return false},
  setPointerCapture(){}
});
const queue=new Map<number,FrameRequestCallback>();
let serial=0,canvasCreated=false,displayCreated=false;
const storage=new Map();
const reads:string[]=[];
const doc=Object.assign(new EventTarget(),{
  body:{style:{overflow:''}},documentElement:{lang:'en'},querySelector(){return null},
  fullscreenElement:null as unknown,
  async exitFullscreen(){this.fullscreenElement=null;this.dispatchEvent(new Event('fullscreenchange'))},
  createElement(k:string){
    if(k==='canvas'&&!canvasCreated){canvasCreated=true;return surface}
    if(display&&!displayCreated&&k==='canvas'){displayCreated=true;return display}
    return createCanvas(1,1)
  },
  createElementNS(){return surface}
});
const scene={
  async requestFullscreen(){doc.fullscreenElement=scene;doc.dispatchEvent(new Event('fullscreenchange'))}
};
Object.assign(globalThis,{
  IS_REACT_ACT_ENVIRONMENT:true,document:doc,window:Object.assign(new EventTarget(),{location:new URL('https://local.invalid'),devicePixelRatio:1,matchMedia:()=>({matches:false})}),
  ResizeObserver:class{observe(){}disconnect(){}},
  requestAnimationFrame(fn:FrameRequestCallback){queue.set(++serial,fn);return serial},
  cancelAnimationFrame(i:number){queue.delete(i)},
  fetch:async (url:string|URL)=>{
    if(url instanceof URL){
      assert.ok(software);
      assert.equal(url.href,new URL('../../src/three/portable.wasm',import.meta.url).href);
      return new Response(fs.readFileSync(url));
    }
    reads.push(url);
    assert.ok(/^\/drive\/[a-zA-Z0-9._\/-]+$/.test(url)&&!url.includes('..'));
    return new Response(fs.readFileSync('public'+url))
  }
});
globalThis.self=globalThis as any;
window.fetch=globalThis.fetch;
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,val:string)=>storage.set(k,val)
},configurable:true});

function signature() {
  if(display){
    const {data}=display.getContext('2d').getImageData(0,0,display.width,display.height);
    // Canvas starts at the top-left, GL at the bottom-left. The top
    // strip of the GT driver camera contains almost entirely roof lining.
    // Sample the full field, including every quadrant and all channels.
    const codes=new Set<number>();
    for(let i=0;i<data.length;i+=17)codes.add(data[i]);
    assert.ok(codes.size>96,'software frame has insufficient contrast');
    return createHash('sha256').update(data).digest('hex').slice(0,16);
  }
  const pixels=new Uint8Array(width*height*4);
  gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  assert.equal(gl.getError(),0);
  assert.ok(new Set(pixels.subarray(0,Math.min(50000,pixels.length))).size>32);
  return createHash('sha256').update(pixels).digest('hex').slice(0,16);
}
async function flush(){
  await act(async()=>{
    await Promise.all(pending);
    do{
      const list=[...queue.values()];queue.clear();
      for(const draw of list)draw(performance.now()+100);
      if(rendering)await rendering;
    }while(software&&queue.size);
  });
}

export {gl,host,doc,scene,reads,queue,signature,flush,storage};
