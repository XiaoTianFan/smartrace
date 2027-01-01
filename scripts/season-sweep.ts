/** Offline sensitivity test on a locked line. No measured speeds or lap
 * times are inputs to this simulation grid. Compare it to Q3 in fit.py. */
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {tracks} from '../src/data';
import {inConditions} from '../src/model/conditions';
import {simulateLap} from '../src/model/engine';
import {trackOptimizationFingerprint,vehicleOptimizationFingerprint,type OptimizationCatalog} from '../src/model/optimizationCatalog';
import {vehicleProfiles} from '../src/model/vehicles';
import air from '../docs/pace/season26/air.json';

const verify=process.argv.includes('--verify');
const dst=resolve(process.argv[2]??'qa/pace/conditions');
const pilot='docs/pace/season26/pilot.json';
const source:OptimizationCatalog=JSON.parse(readFileSync(process.env.PACE_CATALOG??pilot,'utf8'));
if(process.argv.includes('--capture')){
  if(!process.env.PACE_CATALOG)throw new Error('Select the uncalibrated PACE_CATALOG first.');
  const records=Object.keys(air).map(id=>{
    const r=source.records.find(v=>v.id===id+'/aeroFormula/forward')!;
    return {id:r.id,setup:r.setup,trackFingerprint:r.trackFingerprint,vehicleFingerprint:r.vehicleFingerprint,
      optimizedTimeS:r.optimizedTimeS,validationTimeS:r.validation.optimizedTimeS,
      minClearanceM:r.validation.continuous.minimumClearanceM};
  });
  writeFileSync(pilot,'{"records":[\n'+records.map(r=>JSON.stringify(r)).join(',\n')+'\n]}\n');
  console.log('Captured',records.length,'unconditioned Formula lines.');
  process.exit(0);
}
const formula=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
mkdirSync(dst,{recursive:true});
for(const [id,rho] of Object.entries(air)){
  const selected=process.argv.slice(3).filter(arg=>!arg.startsWith('--'));
  if(selected.length&&!selected.includes(id))continue;
  const path=resolve(dst,id+'.json');
  const rec=source.records.find(r=>r.id===id+'/aeroFormula/forward');
  if(!rec)throw new Error('Missing pilot line for '+id);
  const track={...tracks.find(t=>t.id===id)!,conditions:undefined};
  if(trackOptimizationFingerprint(track)!==rec.trackFingerprint||vehicleOptimizationFingerprint(formula)!==rec.vehicleFingerprint)
    throw new Error('Pilot input changed at '+id);
  const count=Math.round(track.lengthM/20);
  const run=(g:number,w:number,airDensityKgM3=rho)=>{
    const car=inConditions(formula,{airDensityKgM3,formulaGrip:g,formulaAero:w});
    const lap=simulateLap(track,car,rec.setup);
    const array=lap.samples,n=array.length;
    // Same 20 m grid centres, including the timing seam.
    const speed=Array.from({length:count},(_,i)=>{
      let sum=0;
      for(let j=0;j<20;j++){
        const u=n*(1+(i+(j-9.5)/20)/count);
        const low=Math.floor(u),a=array[low%n].speedKph,b=array[(low+1)%n].speedKph;
        sum+=a+(b-a)*(u-low);
      }
      return Math.round(sum*5)/100;
    });
    return {g,w,rho:airDensityKgM3,peak:lap.maxSpeedKph,time:lap.lapTimeS,speed};
  };
  const initial=run(1,1,1.225);
  if(Math.abs(initial.time-rec.optimizedTimeS)>1e-7)throw new Error('Pilot time mismatch at '+id);
  if(verify||process.env.REUSE){
    const data=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null;
    const matches=data?.id===id&&JSON.stringify(initial)===JSON.stringify(data.initial)
      &&Array.isArray(data.trials)&&data.trials.length===81&&data.trials.every((t:ReturnType<typeof run>,i:number)=>
        t.rho===rho&&t.g===(84+Math.floor(i/9)*2)/100&&t.w===(88+(i%9)*3)/100
        &&t.speed.length===count&&t.speed.every(v=>Number.isFinite(v)&&v>0)
        &&Number.isFinite(t.peak)&&t.peak>0&&Number.isFinite(t.time)&&t.time>0);
    if(matches){
      // Resume checks the line and the shape of every trial. Release verification
      // also replays the entire grid, so a stale speed array of the correct size
      // or a solver change at non-standard conditions cannot pass unnoticed.
      if(verify){
        for(const t of data.trials as ReturnType<typeof run>[]){
          const actual=run(t.g,t.w);
          if(Math.abs(t.peak-actual.peak)>1e-7||Math.abs(t.time-actual.time)>1e-7||
              t.speed.some((v,j)=>v!==actual.speed[j])){
            throw new Error(`Calibration mismatch at ${id} with grip ${t.g}, wing ${t.w}`);
          }
        }
      }
      console.log(verify?'Verified pilot and all 81 trials':'Reused matching grid for',id,initial.time.toFixed(3));
      continue;
    }
    if(verify)throw new Error('Calibration line or trial grid changed at '+id);
  }
  const trials=[];
  for(let g=84;g<=100;g+=2)for(let w=88;w<=112;w+=3)trials.push(run(g/100,w/100));
  writeFileSync(path,JSON.stringify({id,initial,trials})+'\n');
  console.log(id,initial.time.toFixed(3),trials[40].time.toFixed(3),trials[76].time.toFixed(3),rho);
}
