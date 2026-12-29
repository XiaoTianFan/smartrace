import type {LapFrame,LapResult} from '../model';
const wrap=(value:number)=>((value%1)+1)%1;

/** Follow continuous oriented intervals, not the discretely sampled corner tag.
 * On a connector, prepare the next corner in travel order. Endpoints are half-open. */
export function focusedCornerId(lap:LapResult,frame:Pick<LapFrame,'progress'>,trackLengthM:number):string{
  const progress=wrap(frame.progress);
  const occupied=lap.corners.find(corner=>{
    const start=corner.startM/trackLengthM,span=wrap((corner.endM-corner.startM)/trackLengthM);
    const raw=progress-start,distance=Math.abs(raw)<1e-9?0:wrap(raw);
    return distance<span-1e-9;
  });
  if(occupied)return occupied.physicalId;
  return lap.corners.reduce<{id:string;distance:number}>((best,corner)=>{
    const distance=wrap(corner.startM/trackLengthM-progress);
    return distance<best.distance?{id:corner.physicalId,distance}:best;
  },{id:lap.corners[0]?.physicalId||'T1',distance:Infinity}).id;
}
