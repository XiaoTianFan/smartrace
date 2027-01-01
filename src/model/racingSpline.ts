import type {CenterlineSample, LineSetup, OrientedTrackGeometry, TravelDirection} from './schema';

type Guide=NonNullable<LineSetup['spline']>;
const scale=100_000;
const wrap=(i:number,n:number)=>(i%n+n)%n;

/** The wire format only carries spatial controls. Even a shared guide must
 * pass the active vehicle's road limits and a new periodic dynamics solve. */
export function packGuide(trackId:string,direction:TravelDirection,values:ArrayLike<number>):Guide {
  let bytes='';
  for(let i=0;i<values.length;i++){
    const z=Math.round(values[i]*scale);
    if(!Number.isSafeInteger(z)||Math.abs(z)>13*scale)throw new Error('Invalid spline control.');
    bytes+=String.fromCharCode(z&255,(z>>8)&255,(z>>16)&255);
  }
  return {trackId,direction,knots:btoa(bytes)};
}

export function unpackGuide(guide:Guide,lengthM?:number):Float64Array {
  const {knots}=guide,n=knots?.length/4;
  if(typeof knots!=='string'||!Number.isInteger(n)||n<8||n>4096||!/^[A-Za-z0-9+/]+$/.test(knots)
    ||(lengthM!==undefined&&(lengthM/n<2||lengthM/n>15)))throw new Error('Invalid racing spline.');
  const bytes=atob(knots);
  const values=new Float64Array(n);
  for(let i=0;i<n;i++){
    const k=3*i;
    values[i]=((bytes.charCodeAt(k)<<8|bytes.charCodeAt(k+1)<<16|bytes.charCodeAt(k+2)<<24)>>8)/scale;
    if(Math.abs(values[i])>13)throw new Error('Invalid spline control.');
  }
  return values;
}

type Width=Pick<CenterlineSample,'u'|'widthLeftM'|'widthRightM'>;

/** Widths are piecewise linear in the source, unlike the smoothed road
 * centre. A pointed edge can lie strictly between two solver stations.
 * Recover the line offset at the actual vertex using the four surrounding
 * half-metre stations. Use the measured edge there, without rounding its
 * distance or interpolating across the corner of the width profile. */
export function edgeContacts(widths:readonly Width[],direction:TravelDirection,
    offsets:readonly number[],reserve:number,report?:(progress:number,shift:number)=>void):number {
  const reverse=direction==='reverse',m=offsets.length;
  let count=0;
  for(const w of widths){
    const u=reverse&&w.u>0?1-w.u:w.u;
    const t=u*m,j=Math.floor(t)%m,f=t-Math.floor(t);
    const a=offsets[j===0?m-1:j-1],b=offsets[j],c=offsets[(j+1)%m],d=offsets[(j+2)%m];
    const offset=b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)));
    const right=reverse?w.widthLeftM:w.widthRightM,left=reverse?w.widthRightM:w.widthLeftM;
    const shift=Math.max(0,reserve-right-offset)-Math.max(0,reserve+offset-left);
    if(Math.abs(shift)>1e-7){
      count++;
      report?.(u,shift);
    }
  }
  return count;
}

/** World-space control polygon. The reference frame always uses the 1 m road
 * grid, irrespective of the dynamics or validation grid. A scalar spline of
 * offsets multiplied by a noisy road normal would inherit its steering kinks. */
export function racingOffsets(guide:Guide,reference:OrientedTrackGeometry,road:OrientedTrackGeometry,
    left:number[],right:number[],adjust?:(station:number)=>number,
    guard?:OrientedTrackGeometry,widths?:readonly Width[]):number[] {
  const {samples:base,lengthM:L}=reference, z=unpackGuide(guide,L), n=z.length;
  const x=new Float64Array(n),y=new Float64Array(n),nx=new Float64Array(n),ny=new Float64Array(n);
  const px=new Float64Array(n),py=new Float64Array(n);
  for(let i=0;i<n;i++){
    const t=i*base.length/n,j=Math.floor(t),a=base[j],b=base[(j+1)%base.length],f=t-j;
    const u=a.normalX*(1-f)+b.normalX*f,v=a.normalY*(1-f)+b.normalY*f,h=Math.hypot(u,v);
    nx[i]=u/h;ny[i]=v/h;
    px[i]=a.x*(1-f)+b.x*f;py[i]=a.y*(1-f)+b.y*f;
    x[i]=px[i]+nx[i]*z[i];y[i]=py[i]+ny[i]*z[i];
  }
  const reserve=road.samples[0].widthLeftM-left[0];
  if(adjust){
    // Constrain a smooth *change* to the guide. A projected bending fit spreads
    // contact with an edge over adjacent controls and leaves distant turns alone.
    const target=new Float64Array(n),lo=new Float64Array(n),hi=new Float64Array(n);
    const delta=new Float64Array(n),work=new Float64Array(n),d2=new Float64Array(n);
    for(let i=0;i<n;i++){
      const j=wrap(i-1,n),k=(i+1)%n,l=Math.floor(i*base.length/n);
      const targetLeft=base[l].widthLeftM-reserve,targetRight=base[l].widthRightM-reserve;
      // Evaluate the same quintic basis as the intersection solver at f=0.
      const axis=(v:Float64Array)=>(v[wrap(j-1,n)]+26*(v[j]+v[k])+66*v[i]+v[(k+1)%n])/120;
      const offset=(axis(x)-px[i])*nx[i]+(axis(y)-py[i])*ny[i];
      const width=adjust(i*L/n);
      target[i]=width*(width<0?targetRight:targetLeft);
      lo[i]=Math.min(0,-targetRight+.055-offset);
      hi[i]=Math.max(0,targetLeft-.055-offset);
    }
    const bend=Math.min(80,(11*n/L)**4),step=1/(1+16*bend);
    for(let iter=0;iter<160;iter++){
      const momentum=iter/(iter+3);
      for(let i=0;i<n;i++)d2[i]=work[(i+n-1)%n]-2*work[i]+work[(i+1)%n];
      for(let i=0;i<n;i++){
        const d4=d2[(i+n-1)%n]-2*d2[i]+d2[(i+1)%n];
        const next=Math.max(lo[i],Math.min(hi[i],work[i]-step*(work[i]-target[i]+bend*d4)));
        work[i]=next+momentum*(next-delta[i]);
        delta[i]=next;
      }
    }
    for(let i=0;i<n;i++){x[i]+=nx[i]*delta[i];y[i]+=ny[i]*delta[i];}
  }
  // Intersect the periodic quintic B-spline with each road cross-section.
  // This removes along-track drift and keeps offsets, playback and physics
  // on the same Cartesian curve, including at the start/finish seam.
  function intersect(p:typeof base[number],at:number){
    let u=at;
    for(let iter=0;iter<8;iter++){
      const k=Math.floor(u),b=wrap(k,n),a=(b+n-1)%n,c=(b+1)%n,d=(b+2)%n;
      const e=(a+n-1)%n,h=(d+1)%n,f=u-k,g=1-f;
      // Symmetric cardinal basis and derivative, evaluated on the stable
      // half of each polynomial. Newton's update needs no temporary arrays.
      const f2=f*f,f4=f2*f2,g2=g*g,g4=g2*g2;
      const H=g4*g, I=1+g*(5+g*(10+g*(10+g*(5-5*g))));
      const J=66+f2*(-60+f2*(30-10*f));
      const K=66+g2*(-60+g2*(30-10*g));
      const M=1+f*(5+f*(10+f*(10+f*(5-5*f)))),N=f4*f;
      const dx=(H*x[e]+I*x[a]+J*x[b]+K*x[c]+M*x[d]+N*x[h])/120-p.x;
      const dy=(H*y[e]+I*y[a]+J*y[b]+K*y[c]+M*y[d]+N*y[h])/120-p.y;
      const step=dx*p.tangentX+dy*p.tangentY;
      const U=-g4,A=-1-g*(4+g*(6+g*(4-5*g))), B=f*(-24+f2*(24-10*f));
      const C=g*(24-g2*(24-10*g)),D=1+f*(4+f*(6+f*(4-5*f))),V=f4;
      const speed=((U*x[e]+A*x[a]+B*x[b]+C*x[c]+D*x[d]+V*x[h])*p.tangentX+
        (U*y[e]+A*y[a]+B*y[b]+C*y[c]+D*y[d]+V*y[h])*p.tangentY)/24;
      if(speed<.12*L/n||Math.abs(u-at)>1.5)break;
      if(Math.abs(step)<1e-10)return dx*p.normalX+dy*p.normalY;
      u-=step/speed;
    }
    throw new Error('Racing spline does not follow the road cross-sections.');
  }
  // A change can still reach the edge between two controls. Clipping the
  // intersection at individual stations introduces a kink into an otherwise
  // smooth path. Move several nearby spline controls together, then intersect
  // the new curve again. Check unedited proposals too. Even a smooth,
  // unedited spline can touch an asymmetric verge between metre samples.
  // Both resolutions must move the same knots using the same half-metre
  // stations. No clipping or interpolation of the resulting replay.
  const checks=guard?.samples??base;
  const project=(points:typeof base)=>points.map((p,index)=>intersect(p,index*n/points.length));
  const radius=Math.max(3, Math.ceil(26*n/L));
  function constrain(checks:typeof base,offsets:number[],vertices?:readonly Width[]){
    for(let pass=0;pass<8;pass++){
      const residual=new Float64Array(n);
      const cushion=pass===0?.009:.007;
      let contacts=0;
      // When the ordinary station guard already fits, confine further
      // movement to the source vertices that actually miss the margin.
      if(vertices){
        contacts=edgeContacts(vertices,guide.direction,offsets,reserve,(u,shift)=>{
          const j=Math.round(u*n)%n;
          const delta=shift+Math.sign(shift)*cushion;
          if(Math.abs(delta)>Math.abs(residual[j]))residual[j]=delta;
        });
      }
      if(!vertices||!fits(checks,offsets))for(let i=0;i<checks.length;i++){
        const shift=Math.max(reserve+cushion-checks[i].widthRightM-offsets[i],0)
                   - Math.max(reserve+cushion+offsets[i]-checks[i].widthLeftM,0);
        if(Math.abs(shift)<1e-5)continue;
        const j=Math.round(i*n/checks.length)%n;
        if(Math.abs(shift)>Math.abs(residual[j]))residual[j]=shift;
        contacts++;
      }
      if(!contacts)break;
      const moves=new Float64Array(n);
      const order=Array.from(residual.keys()).filter(j=>residual[j]!==0)
        .sort((a,b)=>Math.abs(residual[b])-Math.abs(residual[a]));
      for(const j of order){
        const missing=residual[j]-moves[j];
        if(missing*residual[j]<=0)continue;
        for(let d=1-radius;d<radius;d++){
          // Compact bump with zero first and second derivatives at both ends.
          const w=(1-(d/radius)**2)**3;
          moves[wrap(j+d,n)]+=1.08*missing*w;
        }
      }
      for(let i=0;i<n;i++){x[i]+=nx[i]*moves[i];y[i]+=ny[i]*moves[i];}
      offsets=project(checks);
    }
    return offsets;
  }
  const fits=(grid:typeof base,z:number[])=>z.every((v,i)=>
    v>=reserve-grid[i].widthRightM&&v<=grid[i].widthLeftM-reserve);
  // Keep the original control fit at the reference resolution. Use the
  // denser grid only to correct any remaining contact between its samples.
  // Reuse the reference projection when these controls did not move.
  let referenceOffsets:number[]|undefined;
  if(!adjust&&checks!==base){
    referenceOffsets=project(base);
    if(!fits(base,referenceOffsets))referenceOffsets=constrain(base,referenceOffsets);
  }
  let offsets=project(checks);
  if(adjust||!fits(checks,offsets)){
    offsets=constrain(checks,offsets);
    referenceOffsets=undefined;
  }
  // A narrow verge can change slope at 2155.64 m, for example, between
  // two half-metre samples. Use its true station for every resolution.
  if(widths&&edgeContacts(widths,guide.direction,offsets,reserve)){
    offsets=constrain(checks,offsets,widths);
    referenceOffsets=undefined;
    if(!fits(checks,offsets)||edgeContacts(widths,guide.direction,offsets,reserve))
      throw new Error('Racing spline does not fit inside the road.');
  }
  if(checks!==road.samples){
    offsets=road.samples===base&&referenceOffsets?referenceOffsets:project(road.samples);
  }
  if(offsets.some((z,i)=>z< -right[i] || z>left[i]))throw new Error('Racing spline does not fit inside the road.');
  return offsets;
}
