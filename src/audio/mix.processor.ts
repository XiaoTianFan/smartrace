import {Kernel,type Program} from './kernel';
import type {SoundFrame} from './signal';

// AudioWorkletGlobalScope is distinct from Window and DedicatedWorker.
declare const sampleRate:number;
declare abstract class AudioWorkletProcessor {
  constructor();
  readonly port:MessagePort;
}
declare function registerProcessor(name:string,ctor:new (opts:{processorOptions:Program})=>AudioWorkletProcessor):void;

class ReplayMixer extends AudioWorkletProcessor {
  private kernel:Kernel;
  private alive=true;
  constructor({processorOptions}:{processorOptions:Program}){
    super();
    this.kernel=new Kernel(processorOptions,sampleRate);
    this.port.onmessage=({data}:MessageEvent<SoundFrame|null>)=>{
      if(!data){this.alive=false;this.port.close();return}
      this.kernel.update(data);
      // At most one ordinary telemetry snapshot is in transit.
      this.port.postMessage(1);
    };
    this.port.postMessage(0);
  }
  process(_input:Float32Array[][],output:Float32Array[][]){
    if(!this.alive)return false;
    const bus=output[0];
    if(bus?.length===2)this.kernel.process(bus[0],bus[1]);
    return true;
  }
}

registerProcessor('smartrace-mixer',ReplayMixer);
