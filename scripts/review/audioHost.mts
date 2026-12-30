/** Optional audio device for the mounted React replay. Bind the two Vite
 * asset imports to the actual production files. The Web Audio graph and
 * control messages are the app's, including the user-gesture entry point. */
import {AudioContext,AudioWorkletNode} from 'node-web-audio-api';
import {registerHooks} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

export function attachAudio(dist:string){
  const legacy=process.env.AUDIO_LEGACY==='1';
  const folder=resolve(dist,'assets');
  function asset(re:RegExp){
    const name=readdirSync(folder).find(n=>re.test(n));
    assert.ok(name,'Build the application before running the audio check');
    return resolve(folder,name);
  }
  const file=asset(/^engine-[\w-]+\.wasm$/);
  const processor=pathToFileURL(asset(/^mix\.processor-[\w-]+\.js$/)).href;
  const hooks=registerHooks({
    resolve(specifier,context,next){
      const route=specifier.endsWith('mix.processor.ts?worker&url')?processor:
        specifier.endsWith('engine.wasm?url')?file:'';
      return route?{url:'data:text/javascript,export default '+encodeURIComponent(JSON.stringify(route)),shortCircuit:true}:next(specifier,context);
    },
  });
  const original=globalThis.fetch;
  let dspLoads=0,nodes=0;
  globalThis.fetch=async(input,init)=>{
    if(input===file){dspLoads++;return new Response(readFileSync(file))}
    return original(input,init);
  };
  let ctx:AudioContext|undefined,analyser:AnalyserNode|undefined;
  Object.assign(window,{AudioContext:class extends AudioContext{
    constructor(){
      super({sinkId:{type:'none'},sampleRate:48000});
      ctx=this;
      analyser=this.createAnalyser();
      analyser.fftSize=8192;
    }
    createGain(){
      const g=super.createGain();
      g.connect(analyser!);
      return g;
    }
    createScriptProcessor(size:number,inputs:number,outputs:number){
      assert.ok(legacy,'Unexpected fallback from AudioWorklet');
      const node=super.createScriptProcessor(size,inputs,outputs);
      nodes++;
      return node;
    }
  }});
  Object.assign(globalThis,{AudioWorkletNode:legacy?undefined:class extends AudioWorkletNode{
    constructor(...args:ConstructorParameters<typeof AudioWorkletNode>){
      super(...args);nodes++;
    }
  }});
  function level(){
    if(!analyser)return 0;
    const values=new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(values);
    return Math.max(...values.map(Math.abs));
  }
  return {
    get context(){return ctx},
    get modules(){return dspLoads},
    get nodes(){return nodes},
    level,
    close(){hooks.deregister();globalThis.fetch=original},
  };
}
