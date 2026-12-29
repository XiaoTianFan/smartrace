// Run in the checkout with npm dependencies present. Compare the same warmed,
// already-solved laps against the original v9 implementation from Git history.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
const baseline='9bb6343d9a10014a9b8dabc85eb747e9d33bfc67';
const tmp=mkdtempSync('./.replay-benchmark-');
try{
  for(const [file,alias] of [['trackScene','before'],['carModel','car']]){
    const src=execFileSync('git',['show',baseline+':src/three/'+file+'.ts'],{encoding:'utf8'});
    writeFileSync(tmp+'/'+alias+'.ts',src.replaceAll("'../model'","'../src/model'").replaceAll("'../lib/","'../src/lib/").replaceAll("'./driveMath'","'../src/three/driveMath'"));
  }
  writeFileSync(tmp+'/bench.ts',`
import {tracks} from '../src/data';
import {defaultLineSetup,simulateLap,vehicleProfiles} from '../src/model';
import {computeRacingApexes} from '../src/lib/racingApex';
import {createTrackScene as old} from './before';
import {createCarModel} from './car';
import {createTrackScene} from '../src/three/trackScene';
import {performance} from 'node:perf_hooks';
for(const t of [tracks[0],tracks[14],tracks[16]]){
 const v=vehicleProfiles[2];
 const setup=defaultLineSetup('forward');
 const a=simulateLap(t,v,setup),b=simulateLap(t,v,{...setup,global:{...setup.global,apexShift:0.16}});
 for(const lap of [a,b])computeRacingApexes(t,lap);
 const cached=createTrackScene(t,a,()=>{});
 const previous:number[]=[],now:number[]=[];
 for(let i=0;i<12;i++){
  const lap=i%2?b:a;
  const start=performance.now();
  const road=old(t,lap),car=createCarModel(v);
  road.dispose();car.dispose();
  const mid=performance.now();
  cached.updateLap(lap);
  const end=performance.now();
  if(i>=3){previous.push(mid-start);now.push(end-mid)}
 }
 const median=(x:number[])=>x.sort((a,b)=>a-b)[4];
 console.log(t.id,median(previous),median(now),median(previous)/median(now));
 cached.dispose();
}
`);
  console.log('track  v9-ms  retained-ms  factor');
  execFileSync(process.execPath,['--import','tsx',tmp+'/bench.ts'],{stdio:'inherit'});
}finally{rmSync(tmp,{recursive:true,force:true})}
