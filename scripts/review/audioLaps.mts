/** Render the playable catalogue into a pair of reused buffers. Validate
 * every channel sample, including both directions of the lap seam. */
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {tracks} from '../../src/data/index.ts';
import {sampleLapAtTime,vehicleProfiles} from '../../src/model/index.ts';
import {optimizationRecordFor} from '../../src/lib/optimizedDefaults.ts';
import {unpackReplay,replayPath} from '../../src/lib/replayFile.ts';
import {Kernel} from '../../src/audio/kernel.ts';
import {Microphones} from '../../src/audio/signal.ts';
import {Surface} from '../../src/audio/surface.ts';
import {defaultMix} from '../../src/audio/mix.ts';

const hz=48000,block=128,frames=60;
const bytes=(path:string)=>Uint8Array.from(readFileSync(path)).buffer;
const module=new WebAssembly.Module(bytes('src/audio/engine.wasm'));
const bank=bytes('public/drive/sound/paddock.srb');
const left=new Float32Array(block),right=new Float32Array(block);
const modes=['driver','onboard','chase','orbit','map'] as const;
const orbit={azimuth:0,elevation:.23,zoom:1};
const db=(amp:number)=>+(20*Math.log10(amp)).toFixed(2);
let laps=0,channels=0,peak=0,seconds=0,shifts=0,quiet=1;
const subset=process.argv.slice(2);
for(const track of tracks.filter(t=>!subset.length||subset.includes(t.id))){
  const surface=new Surface(bytes('public/drive/acoustics/'+track.id+'.srf'),track.lengthM);
  for(const vehicle of vehicleProfiles)for(const direction of ['forward','reverse'] as const){
    const record=optimizationRecordFor(track,vehicle,direction)!;
    const {lap}=unpackReplay(Uint8Array.from(gunzipSync(bytes('public'+replayPath(record)))).buffer,
      track,vehicle,record);
    const mic=new Microphones(vehicle),kernel=new Kernel({module,bank},hz);
    const blocks=Math.ceil((lap.lapTimeS+.5)*hz/block);
    let index=-1,gear=0,n=0,top=0,level=0,energyL=0,energyR=0,side=0,minWindow=Infinity;
    for(let i=0;i<blocks;i++){
      const t=i*block/hz;
      if(Math.floor(t*frames)!==index){
        index=Math.floor(t*frames);
        orbit.azimuth=t*.45;
        const frame=sampleLapAtTime(lap,t);
        const baseline=sampleLapAtTime(lap,t+.15*Math.sin(t*.55));
        const view=modes[Math.floor(t/12)%modes.length];
        const packet=mic.sample({track,vehicle,lap,frame,baseline,showBaseline:true,view,
          orbit,rate:1},defaultMix,surface);
        if(gear&&gear!==packet.gear)n++;
        gear=packet.gear;
        kernel.update(packet);
      }
      kernel.process(left,right);
      for(let j=0;j<block;j++){
        const a=left[j],b=right[j];
        top=Math.max(top,Math.abs(a),Math.abs(b));
        energyL+=a*a;energyR+=b*b;level+=a*a+b*b;side+=(a-b)*(a-b);
      }
      if(i%75===74){minWindow=Math.min(minWindow,Math.sqrt(level/(block*150)));level=0}
    }
    const samples=blocks*block;
    assert.ok(Number.isFinite(top)&&top<.967&&top>.1);
    assert.ok(minWindow>.002&&side/samples>.000001);
    console.log(JSON.stringify({track:track.id,car:vehicle.id,direction,seconds:lap.lapTimeS,
      shifts:n,peak:db(top),l:db(Math.sqrt(energyL/samples)),r:db(Math.sqrt(energyR/samples)),floor:db(minWindow)}));
    peak=Math.max(peak,top);quiet=Math.min(quiet,minWindow);
    shifts+=n;channels+=2*samples;seconds+=samples/hz;laps++;
  }
}
assert.equal(laps,6*(subset.length||tracks.length));
console.log('Catalogue',JSON.stringify({laps,hz,channels,seconds,peak:db(peak),min200ms:db(quiet),shifts}));
