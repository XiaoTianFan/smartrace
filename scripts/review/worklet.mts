/** Validate the final Vite worklet in its own audio thread and compare
 * the output with the offline renderer. No microphone or speakers. */
import {OfflineAudioContext,AudioWorkletNode} from 'node-web-audio-api';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {defaultMix} from '../../src/audio/mix.ts';
import {Kernel} from '../../src/audio/kernel.ts';
import {Microphones} from '../../src/audio/signal.ts';
import {Surface} from '../../src/audio/surface.ts';
import {tracks} from '../../src/data/index.ts';
import {sampleLapAtTime,vehicleProfiles} from '../../src/model/index.ts';
import {replayPath,unpackReplay} from '../../src/lib/replayFile.ts';
import {optimizationRecordFor} from '../../src/lib/optimizedDefaults.ts';
import {gunzipSync} from 'node:zlib';

const dir=resolve(process.argv[2]??'dist','assets');
function asset(re:RegExp){
  const files=readdirSync(dir).filter(p=>re.test(p));
  assert.equal(files.length,1,'Missing or duplicate '+re);
  return resolve(dir,files[0]);
}
const module=await WebAssembly.compile(readFileSync(asset(/^engine-[\w-]+\.wasm$/)));
const bank=Uint8Array.from(readFileSync('public/drive/sound/paddock.srb')).buffer;
const processor=pathToFileURL(asset(/^mix\.processor-[\w-]+\.js$/)).href;
const track=tracks.find(t=>t.id==='indy-sport-historic')!;
const surface=new Surface(Uint8Array.from(readFileSync('public/drive/acoustics/'+track.id+'.srf')).buffer,track.lengthM);

for(const vehicle of vehicleProfiles){
  const record=optimizationRecordFor(track,vehicle,'forward')!;
  const data=gunzipSync(readFileSync('public'+replayPath(record)));
  const {lap}=unpackReplay(Uint8Array.from(data).buffer,track,vehicle,record);
  const mic=new Microphones(vehicle);
  const frame=sampleLapAtTime(lap,4.48),baseline=sampleLapAtTime(lap,4.65);
  const packet=mic.sample({track,vehicle,lap,frame,baseline,showBaseline:true,view:'driver',rate:1},defaultMix,surface);
  for(const hz of [44100,48000]){
    const samples=128*86;
    const context=new OfflineAudioContext(2,samples,hz);
    await context.audioWorklet.addModule(processor);
    const node=new AudioWorkletNode(context,'smartrace-mixer',{
      numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{module,bank},
    });
    node.connect(context.destination);
    await new Promise<void>((done,fail)=>{
      const timer=setTimeout(()=>fail(new Error('Mixer did not acknowledge the control packet')),8500);
      node.onprocessorerror=()=>{clearTimeout(timer);fail(new Error('Worklet failed'))};
      node.port.onmessage=({data})=>{
        if(data===0)node.port.postMessage(packet);
        if(data===1){clearTimeout(timer);done()}
      };
    });
    const buffer=await context.startRendering();
    const actual=[buffer.getChannelData(0),buffer.getChannelData(1)];
    const kernel=new Kernel({module,bank},hz);
    kernel.update(packet);
    const expected=[new Float32Array(samples),new Float32Array(samples)];
    kernel.process(expected[0],expected[1]);
    let peak=0,diff=0;
    for(let c=0;c<2;c++)for(let i=0;i<samples;i++){
      peak=Math.max(peak,Math.abs(actual[c][i]));
      diff=Math.max(diff,Math.abs(actual[c][i]-expected[c][i]));
    }
    console.log(JSON.stringify({car:vehicle.id,hz,channels:actual.length,samples,peak,diff}));
    assert.ok(peak>.1&&peak<1&&diff<1e-6);
    node.port.close();node.disconnect();
  }
}
