import {wingStatus} from './wingStatus';
import {RevCounter} from '../audio/powertrain';
import {lineSamples,type LineSample} from '../model/lineSeries';
import type {LapResult,VehicleProfile} from '../model/schema';

export type Channel='speed'|'throttle'|'braking'|'turning'|'gear'|'wing';
export type QualifyingBand=Record<Exclude<Channel,'turning'|'wing'>,number[][]>&{
  wing?:number[][];
  /** Mean leave-one-out errors for each plotted bin. See envelopes.py. */
  peerGap?:Partial<Record<Channel,number[]>>;
  count:number;turning?:number[][];turningCount?:number;
};

/** Geometric road-wheel equivalent for both traces. The data provider has
 * no steering channel. Match its approximate bandwidth (15 m Gaussian),
 * remove tyre slip and use a common 3.6 m wheelbase convention. */
function geometricTurn(line:readonly LineSample[], length:number){
  const n=line.length,sigma=15*n/length,reach=Math.ceil(sigma*4);
  const kernel=Float64Array.from({length:reach+1},(_,i)=>Math.exp(-.5*(i/sigma)**2));
  const total=2*kernel.reduce((a,b)=>a+b,0)-1;
  const x=new Float64Array(n),y=new Float64Array(n);
  for(let i=0;i<n;i++){
    let sx=line[i].x, sy=line[i].y;
    for(let j=1;j<=reach;j++){
      const a=line[(i+n-j)%n],b=line[(i+j)%n];
      sx+=(a.x+b.x)*kernel[j];
      sy+=(a.y+b.y)*kernel[j];
    }
    x[i]=sx/total;
    y[i]=sy/total;
  }
  return x.map((_,i)=>{
    const a=(i+n-1)%n,b=(i+1)%n;
    const dx=(x[b]-x[a])/2,dy=(y[b]-y[a])/2;
    const k=(dx*(y[b]+y[a]-2*y[i])-dy*(x[b]+x[a]-2*x[i]))/
      Math.max(.55*length/n,Math.hypot(dx,dy))**3;
    return Math.atan(k*3.6)*(180/Math.PI);
  });
}

/** Use the same 20 equally spaced midpoints per centreline bin as the
 * qualifying feeds and lap reports. The first window spans the lap seam.
 * The chart supplies its bin count, independent of the replay resolution. */
export function paceProfile(lap:LapResult,car:VehicleProfile,length:number,key:Channel|'wheel',count:number):number[]{
  const line=lineSamples(lap),n=line.length;
  const counter=key==='gear'?new RevCounter(car):undefined;
  const values=key==='turning'?geometricTurn(line,length):new Float64Array(n);
  // Convert the switches to occupancy before interpolation. Interpolating
  // brake pressure and thresholding afterwards would move each transition.
  if(key!=='turning')for(let i=0;i<n;i++){
    const p=line[i];
    values[i]=key==='speed'?p.speedKph:key==='throttle'?p.throttlePct:
      key==='braking'?(p.brakePct>1?100:0):key==='wheel'?p.steeringWheelDeg:
      key==='wing'?(wingStatus(lap,car,p.progress*length,length)>.5?100:0):counter!.sample(p).gear;
  }
  const gears=counter?new Float64Array(20):undefined;
  return Array.from({length:count},(_,i)=>{
    let sum=0;
    for(let j=0;j<20;j++){
      const u=(20*i+j-9.5)*n/(20*count);
      const low=Math.floor(u),a=(low+n)%n,b=(a+1)%n;
      const value=values[a]+(values[b]-values[a])*(u-low);
      if(gears)gears[j]=value;
      else sum+=value;
    }
    if(!gears)return sum/20;
    gears.sort();
    return Math.round((gears[9]+gears[10])/2);
  });
}

/** Treat the repeated start marker on a whole lap as the same point. Keep
 * section endpoints, and never turn a masked observation into a zero. */
export function profileErrors(candidate:readonly number[],source:readonly (number|null)[],
    start:number,span:number,channel:Channel,peerGap?:readonly number[]){
  const n=candidate.length;
  const scale=channel==='turning'||channel==='gear'?100:10;
  let total=0,peer=0,count=0,maximum=-1,where=start;
  for(let i=start;i<start+Math.min(n,span+1);i++){
    const j=(i%n+n)%n,observed=source[j];
    if(observed==null)continue;
    const delta=Math.abs(candidate[j]-observed);
    if(delta>maximum){maximum=delta;where=i;}
    count++;
    total+=delta;
    if(peerGap)peer+=peerGap[j]/scale;
  }
  if(!count)return;
  return {count,mean:total/count,peer:peerGap?peer/count:undefined,maximum,where};
}
