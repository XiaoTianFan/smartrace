// Exercise the mounted view, real Three.js asset loader and WebGL shaders with a
// native drawing surface. Deliberately supply only the host interfaces in use.
import {gl,surface,width,height,pending,createCanvas} from './context.mts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {act,createElement} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {DriveViewport} from '../../src/components/DriveViewport.tsx';
import {tracks} from '../../src/data/index.ts';
import {vehicleProfiles,sampleLapAtProgress} from '../../src/model/index.ts';
import {optimizationRecordFor} from '../../src/lib/optimizedDefaults.ts';
import {getStockLap} from '../../src/lib/replayLaps.ts';

const host=Object.assign(new EventTarget(),{
  appendChild(view:unknown){assert.equal(view,surface)},
  getBoundingClientRect:()=>({width,height}),focus(){},contains(){return false},
  setPointerCapture(){}
});
const queue=new Map<number,FrameRequestCallback>();
let serial=0,canvasCreated=false;
const storage=new Map();
const reads:string[]=[];
const doc=Object.assign(new EventTarget(),{
  createElement(k:string){
    if(k==='canvas'&&!canvasCreated){canvasCreated=true;return surface}
    return createCanvas(1,1)
  },
  createElementNS(){return surface}
});
Object.assign(globalThis,{
  IS_REACT_ACT_ENVIRONMENT:true,document:doc,window:{devicePixelRatio:1,matchMedia:()=>({matches:false})},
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

test('mounted WebGL view loads, seeks, changes camera, repaints and replaces the car and circuit',async()=>{
  let component:ReactTestRenderer|undefined;
  const view=()=>component!.root.findByProps({className:'drive-viewport'});
  async function draw(id:string,car:string,station:number,cameraMode:'driver'|'chase'|'orbit',playing=false){
    const track=tracks.find(t=>t.id===id)!,vehicle=vehicleProfiles.find(v=>v.id===car)!;
    const record=optimizationRecordFor(track,vehicle,'forward')!;
    if(!laps.has(record))laps.set(record,await getStockLap(track,vehicle,record));
    const lap=laps.get(record);assert.ok(lap);
    const frame=sampleLapAtProgress(lap,station/track.lengthM);
    const element=createElement(DriveViewport,{track,vehicle,lap,frame,cameraMode,playing,
      baseline:lap,baselineFrame:frame,showBaseline:true,onBaselineVisibility(){}});
    await act(async()=>{
      if(component)component.update(element);
      else component=create(element,{createNodeMock:()=>host});
    });
    for(let i=0;i<60&&view().props['data-render-status']==='loading';i++)
      await act(async()=>{await new Promise(resolve=>setImmediate(resolve))});
    await flush();
    assert.equal(view().props['data-renderer'],'webgl');
    assert.equal(view().props['data-render-status'],'ready');
    assert.equal(view().props['data-camera'],cameraMode);
    assert.equal(view().props['data-progress'],frame.progress.toFixed(6));
    const meters=component!.root.findAllByProps({role:'meter'});
    assert.deepEqual(meters.map(m=>m.props['aria-valuenow']),[Math.round(frame.brakePct),Math.round(frame.throttlePct)]);
    const pixelHash=signature();
    console.log(id,car,station,cameraMode,pixelHash);
    return pixelHash;
  }
  const laps=new Map();
  try{
    const a=await draw('cota-gp','aeroFormula',680,'driver');
    const b=await draw('cota-gp','aeroFormula',817,'driver',true);
    const c=await draw('cota-gp','aeroFormula',817,'chase');
    const d=await draw('cota-gp','aeroFormula',817,'orbit');
    assert.equal(new Set([a,b,c,d]).size,4);
    await act(async()=>{host.dispatchEvent(Object.assign(new Event('keydown'),{key:'ArrowLeft'}))});
    await flush();assert.notEqual(signature(),d);
    const button=async(label:string)=>act(async()=>{component!.root.findByProps({'aria-label':label}).props.onClick()});
    await button('Reset orbit camera');await flush();assert.equal(signature(),d);
    await button('View and livery');await button('Palette 4');
    await act(async()=>{component!.root.findByProps({children:'Twin stripes'}).props.onClick()});
    await flush();assert.notEqual(signature(),d);
    assert.equal(reads.filter(path=>path.endsWith('.glb')).length,2);
    await draw('cota-gp','touringRWD',681,'driver');
    assert.equal(reads.filter(path=>path.endsWith('.glb')).length,3);
    await draw('yas-marina-gp','touringRWD',4415,'driver');
    assert.equal(reads.filter(path=>path.endsWith('.glb')).length,4);
    await draw('yas-marina-gp','momentumFWD',4415,'orbit');
    assert.equal(reads.filter(path=>path.endsWith('.glb')).length,5);
  }finally{
    if(component)await act(async()=>component!.unmount());
    gl.destroy();
  }
});
