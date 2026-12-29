import type { PeriodicPath } from './periodicCurve';

const valueAt=(coefficients:readonly number[],t:number)=>coefficients.reduceRight((value,coefficient)=>value*t+coefficient,0);
const derivative=(coefficients:readonly number[])=>coefficients.slice(1).map((value,index)=>value*(index+1));
const multiply=(a:readonly number[],b:readonly number[])=>{
  const result=Array(a.length+b.length-1).fill(0) as number[];
  for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)result[i+j]+=a[i]*b[j];
  return result;
};

/** Isolate every real root in a bounded interval by the derivative's roots.
 * Between successive derivative roots the polynomial is monotone, so bisection
 * cannot skip an extremum. Repeated roots are checked at the interval boundaries.
 */
function rootsInUnitInterval(input:readonly number[]):number[]{
  const scale=Math.max(...input.map(Math.abs));
  if(scale<1e-24)return [];
  const coefficients=input.map(value=>value/scale);
  while(coefficients.length>1&&Math.abs(coefficients[coefficients.length-1])<1e-12)coefficients.pop();
  if(coefficients.length===1)return [];
  if(coefficients.length===2){const root=-coefficients[0]/coefficients[1];return root>0&&root<1?[root]:[];}
  const boundaries=[0,...rootsInUnitInterval(derivative(coefficients)),1],roots:number[]=[];
  for(let i=0;i<boundaries.length;i++){
    const x=boundaries[i],fx=valueAt(coefficients,x);
    if(x>0&&x<1&&Math.abs(fx)<1e-10)roots.push(x);
    if(i===0)continue;
    let low=boundaries[i-1],high=x,fLow=valueAt(coefficients,low);
    if(fLow*fx>=0)continue;
    for(let iteration=0;iteration<36;iteration++){
      const mid=(low+high)/2,fMid=valueAt(coefficients,mid);
      if(fLow*fMid<=0)high=mid;else{low=mid;fLow=fMid;}
    }
    roots.push((low+high)/2);
  }
  return roots.sort((a,b)=>a-b).filter((value,index,array)=>index===0||value-array[index-1]>1e-8);
}

export function trajectoryCurvatureAt(path:PeriodicPath,index:number,t:number):number{
  const p=path.segment(index,t),speedSquared=p.x.first*p.x.first+p.y.first*p.y.first;
  return speedSquared>1e-16?(p.x.first*p.y.second-p.y.first*p.x.second)/speedSquared**1.5:0;
}

/** Exact signed curvature bounds of a planar cubic, up to the bounded root tolerance.
 * Curvature extrema solve 2 N' D - 3 N D' = 0, where N=x'y''-y'x''
 * and D=x'^2+y'^2. Local-t derivatives avoid ill-scaled lap-station coefficients.
 */
export function trajectoryCurvatureBounds(path:PeriodicPath,index:number):{minimum:number;maximum:number;envelope:number}{
  const start=path.segment(index,0),end=path.segment(index,1),h=path.x.segmentSpan(index);
  const x=[h*start.x.first,h*h*start.x.second,.5*h*h*(end.x.second-start.x.second)];
  const y=[h*start.y.first,h*h*start.y.second,.5*h*h*(end.y.second-start.y.second)];
  const numerator=[x[0]*y[1]-y[0]*x[1],2*(x[0]*y[2]-y[0]*x[2]),x[1]*y[2]-y[1]*x[2]];
  const denominator=multiply(x,x),yy=multiply(y,y);
  for(let i=0;i<denominator.length;i++)denominator[i]+=yy[i];
  const a=multiply(derivative(numerator),denominator),b=multiply(numerator,derivative(denominator));
  const critical=Array.from({length:Math.max(a.length,b.length)},(_,i)=>2*(a[i]??0)-3*(b[i]??0));
  const points=[0,1,...rootsInUnitInterval(critical)];
  let minimum=Infinity,maximum=-Infinity;
  for(const t of points){const curvature=trajectoryCurvatureAt(path,index,t);minimum=Math.min(minimum,curvature);maximum=Math.max(maximum,curvature);}
  return {minimum,maximum,envelope:Math.abs(minimum)>Math.abs(maximum)?minimum:maximum};
}

export function trajectoryGradeAt(path:PeriodicPath,index:number,t:number):number{
  const p=path.segment(index,t);
  return Math.atan2(p.z.first,Math.hypot(p.x.first,p.y.first));
}

/** Exact tangent-grade extrema of a spatial cubic. With Z=z' and
 * D=x'^2+y'^2, extrema of atan(Z/sqrt(D)) solve 2 Z' D - Z D'=0.
 * An average rise/run conserves gravitational work, but is not a force bound:
 * an axle can exhaust its combined grip at a steeper point inside the segment.
 */
export function trajectoryGradeBounds(path:PeriodicPath,index:number):{minimum:number;maximum:number}{
  const start=path.segment(index,0),end=path.segment(index,1),h=path.x.segmentSpan(index);
  const x=[h*start.x.first,h*h*start.x.second,.5*h*h*(end.x.second-start.x.second)];
  const y=[h*start.y.first,h*h*start.y.second,.5*h*h*(end.y.second-start.y.second)];
  const z=[h*start.z.first,h*h*start.z.second,.5*h*h*(end.z.second-start.z.second)];
  if(z.every(value=>value===0))return {minimum:0,maximum:0};
  const denominator=multiply(x,x),yy=multiply(y,y);
  for(let i=0;i<denominator.length;i++)denominator[i]+=yy[i];
  const a=multiply(derivative(z),denominator),b=multiply(z,derivative(denominator));
  const critical=Array.from({length:Math.max(a.length,b.length)},(_,i)=>2*(a[i]??0)-(b[i]??0));
  let minimum=Infinity,maximum=-Infinity;
  for(const t of [0,1,...rootsInUnitInterval(critical)]){
    const grade=trajectoryGradeAt(path,index,t);minimum=Math.min(minimum,grade);maximum=Math.max(maximum,grade);
  }
  return {minimum,maximum};
}

/** C2 saturation over a physical offset band. A fine-grid hard clamp introduces
 * derivative kinks even when its input is C2; this transition keeps the final path
 * inside the same corridor while allowing curvature to converge under refinement.
 */
export function smoothCorridorLimit(value:number,low:number,high:number,bandM=.4):number{
  const band=Math.min(bandM,Math.max(0,(high-low)/4));
  if(band<1e-9)return Math.max(low,Math.min(high,value));
  const upper=(x:number,limit:number)=>{
    if(x<=limit-band)return x;
    if(x>=limit+band)return limit;
    const t=(x-limit+band)/(2*band);
    return limit-band+2*band*(t-t**3+.5*t**4);
  };
  return -upper(-upper(value,high),-low);
}
