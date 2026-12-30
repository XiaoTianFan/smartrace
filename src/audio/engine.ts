/// <reference types="vite/client" />
import workletUrl from './mix.processor.ts?worker&url';
import engineUrl from './engine.wasm?url';
import {driveUrl} from '../lib/driveUrl';
import {Kernel,type Program} from './kernel';
import {monitorOutput,type LevelSink} from './meter';
import {Microphones,type ReplayInput,type SoundFrame} from './signal';
import {loadSurface,type Surface} from './surface';
import type {Mix} from './mix';

interface Sender {post:(state:SoundFrame)=>void;stop:()=>void}
async function bytes(url:string,signal:AbortSignal){
  const r=await fetch(url,{signal});
  if(!r.ok)throw new Error('Audio asset unavailable');
  return r.arrayBuffer();
}

/** No buffer queue. During a slow frame the live mixer remains on the
 * audio clock, and only the newest pending control packet is retained. */
function threaded(context:AudioContext,program:Program,gain:GainNode,fail:()=>void):Sender{
  const node=new AudioWorkletNode(context,'smartrace-mixer',{
    numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:program,
  });
  let busy=false,pending:SoundFrame|undefined,snap=false;
  function post(state:SoundFrame){
    if(busy){pending=state;snap||=state.snap;return}
    busy=true;
    node.port.postMessage(state);
  }
  node.port.onmessage=({data})=>{
    if(data!==1)return;
    busy=false;
    if(pending){
      pending.snap||=snap;
      post(pending);
      pending=undefined;snap=false;
    }
  };
  node.onprocessorerror=fail;
  node.connect(gain);
  return {post,stop(){
    node.onprocessorerror=null;
    node.port.onmessage=null;
    node.port.postMessage(null);
    node.port.close();
    node.disconnect();
  }};
}

/** Some WebViews expose Web Audio without AudioWorklet, or cannot clone
 * a compiled module into it. Keep the same mixer with a coarser block. */
function compatibility(context:AudioContext,program:Program,gain:GainNode):Sender{
  const mixer=new Kernel(program,context.sampleRate);
  let node:ScriptProcessorNode;
  try{node=context.createScriptProcessor(1024,0,2)}
  catch{
    // Some implementations require a nonzero input channel count even
    // for an output-only synthesizer. Leave that input disconnected.
    node=context.createScriptProcessor(1024,1,2);
  }
  node.onaudioprocess=({outputBuffer})=>{
    mixer.process(outputBuffer.getChannelData(0),outputBuffer.getChannelData(1));
  };
  node.connect(gain);
  return {post:state=>mixer.update(state),stop(){
    node.onaudioprocess=null;
    node.disconnect();
  }};
}

export async function createSoundEngine(context:AudioContext,signal:AbortSignal,failed:()=>void){
  const [module,bank,supported]=await Promise.all([
    bytes(engineUrl,signal).then(bytes=>WebAssembly.compile(bytes)),
    bytes(driveUrl('/drive/sound/paddock.srb'),signal),
    context.audioWorklet&&typeof AudioWorkletNode!=='undefined'
      ?context.audioWorklet.addModule(workletUrl).then(()=>true,()=>false):false,
  ]);
  signal.throwIfAborted?.();
  const program={bank,module};
  const gain=context.createGain();
  gain.gain.value=0;
  gain.connect(context.destination);
  let sender:Sender,disposed=false;
  let frame:SoundFrame|undefined;
  function recover(){
    if(disposed)return;
    sender?.stop();
    try{
      sender=compatibility(context,program,gain);
      if(frame)sender.post({...frame,snap:true});
    }catch{failed()}
  }
  if(supported){
    try{sender=threaded(context,program,gain,recover)}
    catch{sender=compatibility(context,program,gain)}
  }else sender=compatibility(context,program,gain);

  let vehicle:ReplayInput['vehicle']|undefined;
  let microphones:Microphones;
  let map:Surface|undefined,trackId='';
  let last=-1,master=-1,snap=true;
  function volume(level:number){
    if(level===master)return;
    const now=context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(level*.01,now,.009);
    master=level;
  }
  return {
    watchLevels(sink:LevelSink){return monitorOutput(context,gain,sink)},
    update(input:ReplayInput,settings:Mix){
      if(vehicle!==input.vehicle){
        vehicle=input.vehicle;microphones=new Microphones(vehicle);
        snap=true;
      }
      if(input.track.id!==trackId){
        const key=trackId=input.track.id;
        map=undefined;
        loadSurface(input.track).then(value=>{
          if(!disposed&&key===trackId)map=value;
        },()=>{/* The other sound layers continue if a map is unavailable. */});
        snap=true;
      }
      volume(settings.master);
      const now=context.currentTime;
      if(!snap&&frame?.mix===settings&&now-last<.014)return;
      last=now;
      frame=microphones.sample(input,settings,map,snap);
      snap=false;
      sender.post(frame);
    },
    pause(){
      volume(0);snap=true;
    },
    dispose(){
      disposed=true;
      sender.stop();
      gain.disconnect();
    }
  };
}
export type SoundEngine=Awaited<ReturnType<typeof createSoundEngine>>;
