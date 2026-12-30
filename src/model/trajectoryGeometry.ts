import type { PeriodicPath } from './periodicCurve';

function valueAt(coefficients:readonly number[], t:number){
  let value=0;
  for(let i=coefficients.length-1;i>=0;i--)value=value*t+coefficients[i];
  return value;
}
const derivative=(coefficients:readonly number[])=>coefficients.slice(1).map((value,index)=>value*(index+1));


/** Isolate every real root in a bounded interval by the derivative's roots.
 * Between successive derivative roots the polynomial is monotone, so bisection
 * cannot skip an extremum. Repeated roots are checked at the interval boundaries.
 */
function rootsInUnitInterval(input:readonly number[]):number[]{
  // On [0,1], every t^i lies between zero and one. Certify segments
  // where the constant has strictly larger magnitude than the entire
  // opposite-sign tail. Leave a guard for the repeated-root tolerance.
  const a0=input[0];
  let scale=Math.abs(a0),opposing=0;
  for(let j=1;j<input.length;j++){
    scale=Math.max(scale,Math.abs(input[j]));
    if((input[j]>0)!==(a0>0))opposing+=Math.abs(input[j]);
  }
  if(scale<1e-24||Math.abs(a0)>opposing+1e-8*scale)return [];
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

type Derivatives=ReturnType<PeriodicPath['segment']>;

function atCurvature(p:Derivatives) {
  const norm=p.x.first*p.x.first+p.y.first*p.y.first;
  return norm>1e-16 ? (p.x.first*p.y.second-p.y.first*p.x.second)/norm**1.5 : 0;
}
function atGrade(p:Derivatives) {
  return Math.atan2(p.z.first,Math.hypot(p.x.first,p.y.first));
}

export function trajectoryCurvatureAt(path:PeriodicPath,index:number,t:number):number{
  return atCurvature(path.segment(index,t));
}
export function trajectoryGradeAt(path:PeriodicPath,index:number,t:number):number{
  return atGrade(path.segment(index,t));
}

/** Both extrema have the form 2 N' D - order N D' = 0, where N is
 * quadratic and D is the squared horizontal tangent length. Write the
 * short convolution explicitly. These six coefficients are computed twice
 * on every segment of every lap in a search. */
function criticalPoints(order:number,n0:number,n1:number,n2:number,
  d0:number,d1:number,d2:number,d3:number,d4:number) {
  const c=2*n2,b=2*d2,g=3*d3,k=4*d4;
  return rootsInUnitInterval([
    2*(n1*d0)       -order*(n0*d1),
    2*(n1*d1+c*d0)  -order*(n0*b+n1*d1),
    2*(n1*d2+c*d1)  -order*(n0*g+n1*b+n2*d1),
    2*(n1*d3+c*d2)  -order*(n0*k+n1*g+n2*b),
    2*(n1*d4+c*d3)  -order*(n1*k+n2*g),
    2*(c*d4)        -order*(n2*k)
  ]);
}

/** Exact signed curvature and grade extrema of the same spatial cubic,
 * subject to the root tolerance. Share both endpoint evaluations and the
 * horizontal denominator. A segment-average grade conserves gravitational
 * work, but an axle can exhaust its grip inside a steeper interval. */
export function trajectoryBounds(path:PeriodicPath,index:number,start=path.segment(index,0),grade=true) {
  const end=path.segment(index,1),h=path.x.segmentSpan(index);
  const x=h*start.x.first,dx=h*h*start.x.second,ddx=.5*h*h*(end.x.second-start.x.second);
  const y=h*start.y.first,dy=h*h*start.y.second,ddy=.5*h*h*(end.y.second-start.y.second);
  const d0=x*x+y*y,d1=2*x*dx+2*y*dy;
  const d2=(x*ddx+dx*dx+ddx*x)+(y*ddy+dy*dy+ddy*y);
  const d3=2*dx*ddx+2*dy*ddy,d4=ddx*ddx+ddy*ddy;
  const initial=atCurvature(start),last=atCurvature(end);
  let minimum=Math.min(initial,last),maximum=Math.max(initial,last);
  // N = x'y'' - y'x''. Local segment derivatives keep coefficients well scaled.
  for(const t of criticalPoints(3,x*dy-y*dx,2*(x*ddy-y*ddx),dx*ddy-dy*ddx,d0,d1,d2,d3,d4)){
    const value=trajectoryCurvatureAt(path,index,t);
    minimum=Math.min(minimum,value); maximum=Math.max(maximum,value);
  }
  let gradeMinimum=0,gradeMaximum=0;
  if(grade&&(start.z.first!==0||start.z.second!==0||end.z.second!==0)){
    // For the grade the numerator is z', with a square-root denominator.
    const first=atGrade(start),final=atGrade(end);
    gradeMinimum=Math.min(first,final); gradeMaximum=Math.max(first,final);
    for(const t of criticalPoints(1,h*start.z.first,h*h*start.z.second,
        .5*h*h*(end.z.second-start.z.second), d0,d1,d2,d3,d4)){
      const value=trajectoryGradeAt(path,index,t);
      gradeMinimum=Math.min(gradeMinimum,value); gradeMaximum=Math.max(gradeMaximum,value);
    }
  }
  return {initial,minimum,maximum,envelope:Math.abs(minimum)>Math.abs(maximum)?minimum:maximum,gradeMinimum,gradeMaximum};
}

export function trajectoryCurvatureBounds(path:PeriodicPath,index:number) {
  const {minimum,maximum,envelope}=trajectoryBounds(path,index,undefined,false);
  return {minimum,maximum,envelope};
}

export function trajectoryGradeBounds(path:PeriodicPath,index:number) {
  const {gradeMinimum:minimum,gradeMaximum:maximum}=trajectoryBounds(path,index);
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
