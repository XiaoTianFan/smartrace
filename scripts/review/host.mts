// Only the host methods used by React and the WebGL scene.
import {gl,surface,width,height,pending,createCanvas} from './context.mts';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {act} from 'react';
import fs from 'node:fs';

// Match the release renderer for prop inspection. React's development-only
// performance timeline recursively reads all enumerable getters when two
// lap props change, including the complete diagnostics on both. This
// isolated Node host has no DevTools timeline. Muting its optional marker
// before react-test-renderer loads lets us test actual view access.
Reflect.deleteProperty(console,'timeStamp');

const host=Object.assign(new EventTarget(),{
  style:{},clientWidth:width,clientHeight:height,closest(){return scene},
  appendChild(view:unknown){assert.equal(view,surface)},
  getBoundingClientRect:()=>({width,height}),focus(){},contains(){return false},
  setPointerCapture(){}
});
const queue=new Map<number,FrameRequestCallback>();
let serial=0,canvasCreated=false;
const storage=new Map();
const reads:string[]=[];
const doc=Object.assign(new EventTarget(),{
  body:{style:{overflow:''}},documentElement:{lang:'en'},querySelector(){return null},
  fullscreenElement:null as unknown,
  async exitFullscreen(){this.fullscreenElement=null;this.dispatchEvent(new Event('fullscreenchange'))},
  createElement(k:string){
    if(k==='canvas'&&!canvasCreated){canvasCreated=true;return surface}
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
  fetch:async (url:string)=>{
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
  const pixels=new Uint8Array(width*height*4);
  gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  assert.equal(gl.getError(),0);
  assert.ok(new Set(pixels.subarray(0,Math.min(50000,pixels.length))).size>32);
  return createHash('sha256').update(pixels).digest('hex').slice(0,16);
}
async function flush(){
  await act(async()=>{
    await Promise.all(pending);
    const list=[...queue.values()];queue.clear();
    for(const draw of list)draw(performance.now()+100);
  });
}

export {gl,host,doc,scene,reads,queue,signature,flush,storage};
