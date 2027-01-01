import {studyData} from './studyData';
import type {LapResult} from '../model/schema';

export type VisibleWheel={
  driver:string;
  year:number;
  /** Median apparent rotation in degrees and source time in tenths of a
   * second. A partially obscured or absent observation stays empty. */
  values: Array<number[]|null>;
};

const clips=studyData.readings as Record<string,VisibleWheel[]>;
export function wheelChoices(lap:Pick<LapResult,'trackId'|'direction'|'vehicleId'>,nextEra=false) {
  if(lap.direction!=='forward'||lap.vehicleId!=='aeroFormula')return [];
  return (clips[lap.trackId]??[]).filter(f=>(f.year===2026)===nextEra);
}

/** Use independent line segments. In particular, a masked hairpin is not
 * a straight or a linear path between visible steering observations. */
export function visiblePath(values:VisibleWheel['values'],start:number,span:number,
    x:(i:number)=>number,y:(degrees:number)=>number) {
  let path='',draw=false;
  for(let i=0;i<=span;i++){
    const j=(((start+i)%values.length)+values.length)%values.length;
    const point=values[j];
    if(point)path+=(draw?'L':'M')+x(i).toFixed(2)+' '+y(point[0]).toFixed(2)+(draw?'':'l0 0');
    draw=!!point;
  }
  return path;
}
