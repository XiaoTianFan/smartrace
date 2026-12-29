import type {LapSample,OrientedTrackGeometry,TravelDirection} from '../model/schema';

/** Metres along the physical forward centreline. Both historical routes use
 * the full southwest oval bend in reverse oval direction. The two chicane
 * routes bypass it. Transition lengths are interpolated from heading changes.
 * Reference angle 9°12′ at the crown of the turn. See docs/reference/americas.md.
 * The study's archived force model assumes flat banking. This correction is
 * shared by Blender and the replay only. Never feed it into the time solver.
 */
export function ovalSlope(id:string,canonicalM:number,direction:TravelDirection){
  if(id!=='indy-f1-2000'&&id!=='indy-gp-historic')return 0;
  const start=id==='indy-f1-2000'?3345:3380;
  const u=Math.max(0,Math.min(1,(canonicalM-start+74)/130,(start+405+74-canonicalM)/130));
  const fade=u*u*u*(10+u*(-15+6*u));
  return (direction==='forward'?-1:1)*Math.tan(9.2*Math.PI/180)*fade;
}

export function ovalLift(id:string,p:Pick<LapSample,'bankRad'|'lineOffsetM'|'canonicalSM'>,direction:TravelDirection){
  return p.bankRad?0:-p.lineOffsetM*ovalSlope(id,p.canonicalSM,direction);
}

/** Apply only to a fresh display grid. Existing source banking prevails. */
export function shapeDisplayGrid(id:string,grid:OrientedTrackGeometry){
  if(id==='indy-f1-2000'||id==='indy-gp-historic'){
    for(const p of grid.samples)if(!p.bankRad){
      const slope=ovalSlope(id,p.canonicalSM,grid.direction);
      if(slope)p.bankRad=Math.asin(slope);
    }
  }
  return grid;
}
