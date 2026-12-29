import {runFrame,type Job} from './portableCommands';
import type {Raster} from './portableRenderer';

let api:Raster;
self.onmessage=({data}:MessageEvent<Job>)=>{
  if(data instanceof WebAssembly.Module){
    api=new WebAssembly.Instance(data).exports as unknown as Raster;
    return;
  }
  const frame=runFrame(api,data);
  self.postMessage(frame,{transfer:[frame.pixels.buffer]});
};
