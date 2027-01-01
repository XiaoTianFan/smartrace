import {straightAfter} from '../model/engine';
import {tracks} from '../data';
import {studyData} from './studyData';
import {lineSamples} from '../model/lineSeries';
import type {LapResult} from '../model/schema';

export type RoadPreference = {kind:'inferred'|'observed';laps:number;zones:number[][]};
const hints=studyData.schedule as Record<string,RoadPreference>;
export type OnboardLap={
  year:number; driver:string; role:'guide'|'check'|'newRules'; url:string;
  /** Study metres, broad lane and time in tenths of a second in the official clip. */
  points:number[][];
};
const films=studyData.onboards as Record<string,OnboardLap[]>;
export const availableOnboards=(lap:Pick<LapResult,'trackId'|'direction'>)=>
  lap.direction==='forward'?films[lap.trackId]??[]:[];

/** Short windows make a sample visible at whole-lap scale. Gaps and
 * conflicting lane changes have no continuous interpolated trace. */
function filmZones(clip:OnboardLap,length:number) {
  const points=clip.points,n=points.length;
  const bands:number[][]=[];
  const push=(a:number,b:number,lane:number,time:number)=>{
    if(b>a)bands.push([a,b,lane,time]);
  };
  for(let i=0;i<n;i++){
    const [s,lane,time]=points[i];
    const before=points[(i+n-1)%n][0]-(i===0?length:0);
    const after=points[(i+1)%n][0]+(i+1===n?length:0);
    const a=Math.max((before+s)/2,s-18);
    const b=Math.min((s+after)/2,s+18);
    if(a<0)push(a+length,length,lane,time);
    if(b>length)push(0,b-length,lane,time);
    push(Math.max(0,a),Math.min(length,b),lane,time);
  }
  return {kind:'observed' as const,laps:1,zones:bands.sort((a,b)=>a[0]-b[0])};
}

export function clipStamp(tenths:number) {
  return Math.floor(tenths/600)+':'+(tenths%600/10).toFixed(1).padStart(4,'0');
}


/** Sample the authored widths at the same stations as the line. This only
 * needs the two widths. Avoid a second solve or allocating a new road. */
export function roadPosition(lap:LapResult,year?:number){
  const layout=tracks.find(t=>t.id===lap.trackId);
  if(!layout)return;
  const {centerline:road,lengthM:L}=layout;
  const line=lineSamples(lap),n=line.length;
  const reverse=lap.direction==='reverse';
  const left=new Float64Array(n),right=new Float64Array(n);
  const clip=availableOnboards(lap).find(item=>item.year===year);
  const preference=clip?filmZones(clip,L):hints[lap.trackId+'/'+lap.direction];
  let j=0;
  for(let k=0;k<n;k++){
    const u=k/n;
    while(j+1<road.length && road[j+1].u<=u)j++;
    const a=road[j], b=road[(j+1)%road.length];
    const t=(u-a.u)/(b.u+(j+1===road.length?1:0)-a.u);
    const l=a.widthLeftM+(b.widthLeftM-a.widthLeftM)*t;
    const r=a.widthRightM+(b.widthRightM-a.widthRightM)*t;
    const i=reverse?(n-k)%n:k;
    left[i]=reverse?r:l;
    right[i]=reverse?l:r;
  }
  const at=(progress:number)=>{
    const u=progress-Math.floor(progress);
    const i=Math.round(n*u)%n;
    const zone=preference?.zones.find(([a,b])=>a<=L*u && b>L*u);
    return {left:left[i],right:right[i],offset:line[i].lineOffsetM,
      side:zone?.[2],timestamp:zone?.[3]};
  };
  // Use the line's 1 m grid for edge usage. A section straddling the
  // start line has just one continuous interval in the unwrapped frame.
  function usage(start:number,span:number,count:number,carWidth:number){
    const first=Math.ceil(n*start/count),end=Math.ceil(n*(start+span)/count);
    let near=0,hits=0,observations=0;
    for(let k=first;k<end;k++){
      const j=(k%n+n)%n,d=line[j].lineOffsetM;
      if(Math.min(left[j]-d,right[j]+d)-carWidth/2<1)near++;
    }
    if(lap.vehicleId==='aeroFormula'&&clip){
      for(const [s,lane] of clip.points){
        const u=s/L;
        if((u-start/count+2)%1>=span/count)continue;
        const x=n*u,i=Math.floor(x)%n,j=(i+1)%n;
        const depth=(k:number)=>{
          const offset=line[k].lineOffsetM;
          return offset/((offset>=0?left[k]:right[k])-carWidth/2);
        };
        const fraction=depth(i)+(x-Math.floor(x))*(depth(j)-depth(i));
        const minimum=Math.abs(lane)===2?.6:.18;
        if(lane?fraction*Math.sign(lane)>=minimum:Math.abs(fraction)<=.45)hits++;
        observations++;
      }
    }
    return {nearPct:100*near/Math.max(1,end-first),hits,observations};
  }
  return {length:L,n,preference,clip,at,usage};
}

/** The zoomed plot can extend past station zero. Keep the cursor on the
 * equivalent lap so both the SVG marker and the slider share an index. */
export function studyWindow(lap:LapResult,length:number,count:number,id?:string){
  const index=lap.corners.findIndex(c=>c.id===id);
  const after=lap.corners.findIndex(c=>'after-'+c.id===id);
  const gap=after>=0?straightAfter(lap.corners,after,length):0;
  const at=(s:number)=>Math.round(s*count/length);
  if(gap){
    const exit=lap.corners[after],next=lap.corners[(after+1)%lap.corners.length];
    const start=at(exit.endM),span=Math.max(1,at(exit.endM+gap)-start);
    return {start,span,centre:start+Math.round(span/2),exit,next,gap};
  }
  if(index>=0){
    const centre=at(lap.corners[index].apexM),half=at(250);
    return {start:centre-half,span:half*2,centre};
  }
  return {start:0,span:count,centre:0};
}

export function initialCursor(lap:LapResult,length:number,count:number,progress:number,section?:string){
  const point=Math.round(count*progress);
  if(!section)return point;
  const {start,span,centre}=studyWindow(lap,length,count,section);
  if(span===count)return point;
  const next=point+Math.round((centre-point)/count)*count;
  return next>=start&&next<=start+span?next:centre;
}

/** Samples wrap at the timing line. The distance label and replay clock
 * should distinguish starting there from reaching it inside the window. */
export function chartStation(cursor:number,start:number,count:number){
  const bin=(cursor%count+count)%count;
  return bin===0&&cursor>start?count:bin;
}

export function chartSeek(cursor:number,start:number,count:number){
  return Math.min(.999999,chartStation(cursor,start,count)/count);
}
