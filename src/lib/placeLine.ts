import type {LineSetup} from '../model/schema';
import {packGuide,unpackGuide} from '../model/racingSpline';

type CrossSection={left:number;right:number;offset:number};
type Road={length:number;at:(progress:number)=>CrossSection};

/** Keep some additional clearance for interpolation and the finite length
 * of a car. The full engine still applies its geometric and force limits. */
export function placementLimits(section:CrossSection,carWidth:number){
  const reserve=.38+carWidth/2;
  return {left:Math.max(0,section.left-reserve),right:Math.max(0,section.right-reserve)};
}

export function suggestedReach(speedMps:number){
  return Math.max(60,Math.min(220,Math.round(speedMps*.2)*10));
}

/** Bend just the requested interval of the periodic guide. The edit is in
 * physical metres about the candidate's *current* position, even if other
 * controls are active. No hand-drawn trajectory or pedal samples are saved.
 * A full solve determines how close to the request the car actually gets. */
export function placeLine(setup:LineSetup,road:Road,carWidth:number,progress:number,
    targetM:number,reachM:number):LineSetup {
  const {spline}=setup;
  if(!spline||![progress,targetM,reachM,carWidth,road.length].every(Number.isFinite)||
      carWidth<=0||reachM<50||reachM>320||2*reachM>=road.length)throw new Error('Invalid placement.');
  const u=progress-Math.floor(progress),point=road.at(u);
  const limits=placementLimits(point,carWidth);
  const move=Math.max(-limits.right,Math.min(limits.left,targetM))-point.offset;
  if(Math.abs(move)<.005)return setup;
  const z=unpackGuide(spline,road.length),n=z.length,step=road.length/n;
  const centre=u*n,first=Math.floor(centre-reachM/step)-1,last=Math.ceil(centre+reachM/step)+1;
  const m=last-first+1;
  const lo=new Float64Array(m),hi=new Float64Array(m),aim=new Float64Array(m);
  const work=new Float64Array(m),d=new Float64Array(m),second=new Float64Array(m);
  const index=(j:number)=>(j+first+n)%n;
  for(let j=2;j<m-2;j++){
    const k=index(j),section=road.at(k/n);
    const {left,right}=placementLimits(section,carWidth);
    // Already close to an edge? Only allow a change toward the inside.
    lo[j]=Math.max(-13-z[k],Math.min(0,-right-section.offset));
    hi[j]=Math.min(13-z[k],Math.max(0,left-section.offset));
    const x=(j+first-centre)*step/reachM;
    aim[j]=move*Math.max(0,1-x*x)**3;
  }
  // Projected least squares with a second-difference penalty. Smooth the
  // displacement, leaving the original curvature outside the edit intact.
  // Two stationary controls at both ends isolate the region at the lap seam.
  const bend=Math.min(60,(8/step)**4),alpha=1/(1+16*bend);
  for(let pass=0;pass<110;pass++){
    for(let j=1;j<m-1;j++)second[j]=work[j-1]-2*work[j]+work[j+1];
    const momentum=pass/(pass+3);
    for(let j=2;j<m-2;j++){
      const gradient=work[j]-aim[j]+bend*(second[j-1]-2*second[j]+second[j+1]);
      const next=Math.max(lo[j],Math.min(hi[j],work[j]-alpha*gradient));
      work[j]=next+momentum*(next-d[j]);
      d[j]=next;
    }
  }
  for(let j=2;j<m-2;j++)z[index(j)]+=d[j];
  const guide=packGuide(spline.trackId,spline.direction,z);
  return guide.knots===spline.knots?setup:{...setup,spline:guide};
}
