/** Offline stereo capture of the shipped worklet. No speakers or network
 * required. See scripts/review/README.md for CLI examples. */
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {tracks} from '../../src/data/index.ts';
import {vehicleProfiles,sampleLapAtTime} from '../../src/model/index.ts';
import {optimizationRecordFor} from '../../src/lib/optimizedDefaults.ts';
import {replayPath,unpackReplay} from '../../src/lib/replayFile.ts';
import {defaultMix} from '../../src/audio/mix.ts';
import {Kernel} from '../../src/audio/kernel.ts';
import {Microphones,type ReplayInput} from '../../src/audio/signal.ts';
import {Surface} from '../../src/audio/surface.ts';

const [target,car,venue='indy-sport-historic',at='0',duration='12',view='driver']=process.argv.slice(2);
if(!target||!car)throw new Error('Specify output.wav and car id');
const track=tracks.find(t=>t.id===venue)!,vehicle=vehicleProfiles.find(v=>v.id===car)!;
const record=optimizationRecordFor(track,vehicle,process.env.REVERSE?'reverse':'forward')!;
const data=gunzipSync(readFileSync('public'+replayPath(record)));
const {lap}=unpackReplay(Uint8Array.from(data).buffer,track,vehicle,record);
const hz=Number(process.env.HZ||48000), start=Number(at),frames=Math.round(hz*Number(duration));
const rate=Number(process.env.RATE||1);
const q=128;
const bank=Uint8Array.from(readFileSync('public/drive/sound/paddock.srb')).buffer;
const surface=new Surface(Uint8Array.from(readFileSync('public/drive/acoustics/'+track.id+'.srf')).buffer,track.lengthM);
const module=new WebAssembly.Module(readFileSync('src/audio/engine.wasm'));
const program=new Kernel({bank,module},hz);
const mic=new Microphones(vehicle);
const left=new Float32Array(q),right=new Float32Array(q);
const file=Buffer.alloc(frames*4+44);
file.write('RIFF');file.writeUInt32LE(file.length-8,4);file.write('WAVEfmt ',8);
file.writeUInt32LE(16,16);file.writeUInt16LE(1,20);file.writeUInt16LE(2,22);
file.writeUInt32LE(hz,24);file.writeUInt32LE(hz*4,28);file.writeUInt16LE(4,32);
file.writeUInt16LE(16,34);file.write('data',36);file.writeUInt32LE(frames*4,40);
const mix={...defaultMix,...JSON.parse(process.env.MIX||'{}')};
let next=0,rms=0,peak=0,dsp=0,send=0,shifts=0,gear=0,step=0;
const frameRate=Number(process.env.FPS||60);
for(let i=0;i<frames;i+=q){
  const time=i/hz;
  if(i>=next){
    const frame=sampleLapAtTime(lap,start+time*rate);
    const baseline=process.env.LEAD?sampleLapAtTime(lap,start+time*rate+Number(process.env.LEAD)):frame;
    const before=performance.now();
    const packet=mic.sample({track,frame,baseline,vehicle,showBaseline:true,lap,rate,
      view:view as ReplayInput['view'],orbit:{azimuth:time*.5,elevation:.25,zoom:1}},mix,surface);
    program.update(packet);
    send+=performance.now()-before;
    if(gear!==packet.gear){if(gear>0)shifts++;gear=packet.gear}
    if(process.env.TRACE&&time>=step){
      console.log(time.toFixed(2),Math.round(frame.speedKph),gear,Math.round(packet.rpm),
        Math.round(100*packet.gas),Math.round(100*packet.brake),Math.round(100*packet.scrub));
      step+=.25;
    }
    next+=hz/frameRate;
  }
  const before=performance.now();
  program.process(left,right);
  dsp+=performance.now()-before;
  for(let j=0;j<Math.min(q,frames-i);j++){
    const gain=mix.muted?0:mix.master*.01*Math.min(1,(frames-i-j)/(hz*.05));
    const a=gain*left[j],b=gain*right[j];
    if(!Number.isFinite(a+b)||Math.abs(a)>1||Math.abs(b)>1)throw new Error('Invalid audio');
    rms+=a*a+b*b;peak=Math.max(peak,Math.abs(a),Math.abs(b));
    file.writeInt16LE(Math.round(32767*a),44+4*(i+j));
    file.writeInt16LE(Math.round(32767*b),46+4*(i+j));
  }
}
const db=(x:number)=>+(20*Math.log10(x)).toFixed(2);
console.log(JSON.stringify({track:track.id,car,view,hz,frames,seconds:frames/hz,shifts,
  peak:db(peak),rms:db(Math.sqrt(rms/(frames*2))),dspMs:+dsp.toFixed(2),signalsMs:+send.toFixed(2)}));
writeFileSync(target,file,{flag:'wx'});
