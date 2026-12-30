/** CPU time on one native thread. Build the control packets from real lap
 * samples ahead of time, then feed the game mixer in 128-frame render quanta.
 * Takes zero or more wasm files, interleaved to compare equivalent builds. */
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {tracks} from '../../src/data/index.ts';
import {vehicleProfiles,sampleLapAtTime} from '../../src/model/index.ts';
import {optimizationRecordFor} from '../../src/lib/optimizedDefaults.ts';
import {replayPath,unpackReplay} from '../../src/lib/replayFile.ts';
import {defaultMix} from '../../src/audio/mix.ts';
import {Kernel} from '../../src/audio/kernel.ts';
import {Microphones,type SoundFrame} from '../../src/audio/signal.ts';
import {Surface} from '../../src/audio/surface.ts';

const paths=process.argv.slice(2);
if(!paths.length)paths.push('src/audio/engine.wasm');
const bytes=(path:string)=>Uint8Array.from(readFileSync(path)).buffer;
const bank=bytes('public/drive/sound/paddock.srb');
const engines=paths.map(path=>({bank,module:new WebAssembly.Module(bytes(path))}));
const sr=48000,size=128,seconds=18,rounds=5;
const l=new Float32Array(size),r=new Float32Array(size);
function run(engine:Kernel,controls:SoundFrame[]){
  let index=-1,peak=0,energy=0;
  const start=process.threadCpuUsage();
  for(let t=0;t<sr*seconds;t+=size){
    const newIndex=Math.floor(t*60/sr);
    if(newIndex!==index)engine.update(controls[index=newIndex]);
    engine.process(l,r);
    peak=Math.max(peak,Math.abs(l[8]),Math.abs(r[8]));
    energy+=l[112]*l[112]+r[112]*r[112];
  }
  const cost=process.threadCpuUsage(start);
  if(!(energy>0&&peak>0&&peak<1))throw new Error('Invalid output');
  return (cost.user+cost.system)/1000/seconds;
}
for(const vehicle of vehicleProfiles){
  const track=tracks.find(t=>t.id==='indy-sport-historic')!;
  const record=optimizationRecordFor(track,vehicle,'forward')!;
  const series=gunzipSync(bytes('public'+replayPath(record)));
  const {lap}=unpackReplay(Uint8Array.from(series).buffer,track,vehicle,record);
  const surface=new Surface(bytes('public/drive/acoustics/'+track.id+'.srf'),track.lengthM);
  const mic=new Microphones(vehicle);
  const controls=Array.from({length:60*seconds},(_,i)=>{
    const t=i/60,frame=sampleLapAtTime(lap,t),baseline=sampleLapAtTime(lap,t+.16);
    return {...mic.sample({track,vehicle,lap,frame,baseline,view:'onboard',showBaseline:true,rate:1},
      defaultMix,surface)};
  });
  const samples=engines.map(()=>[] as number[]);
  const workers=engines.map(program=>new Kernel(program,sr));
  if(process.env.COMPARE&&workers.length===2){
    const candidateL=new Float32Array(size),candidateR=new Float32Array(size);
    let index=-1,peakDifference=0,pcmChanges=0;
    for(let t=0;t<sr*seconds;t+=size){
      const slot=Math.floor(t*60/sr);
      if(index!==slot)for(const voice of workers)voice.update(controls[index=slot]);
      workers[0].process(l,r);
      workers[1].process(candidateL,candidateR);
      for(let i=0;i<size;i++){
        peakDifference=Math.max(peakDifference,Math.abs(l[i]-candidateL[i]),Math.abs(r[i]-candidateR[i]));
        if(Math.round(l[i]*32767)!==Math.round(candidateL[i]*32767))pcmChanges++;
        if(Math.round(r[i]*32767)!==Math.round(candidateR[i]*32767))pcmChanges++;
      }
    }
    console.log(JSON.stringify({vehicle:vehicle.id,peakDifference,pcmChanges,samples:sr*seconds*2}));
  }
  for(let j=-1;j<rounds;j++)for(let i=0;i<engines.length;i++){
    const k=j%2===0?i:engines.length-i-1;
    const value=run(workers[k],controls);
    if(j>=0)samples[k].push(value);
  }
  for(const [index,times] of samples.entries()){
    const median=times.sort((a,b)=>a-b)[Math.floor(times.length/2)];
    console.log(JSON.stringify({vehicle:vehicle.id,module:paths[index],sr,seconds,rounds,
      msPerSecond:+median.toFixed(3),microsecondsPerBlock:+(median*1000*size/sr).toFixed(2),
      times:times.map(n=>+n.toFixed(3))}));
  }
}
