/** Periodic C2 cubic spline. Stations are normalized around a closed circuit. */
export interface CurveValue { value: number; first: number; second: number }

const blockSize=256;

/** Evaluate the same Jacobi steps for the full path or for a padded range.
 * The station distances must be computed at their original indices, even at
 * the start line, to keep every floating-point operation identical. */
type Column=readonly number[]|Float64Array;
function coefficients(stations: Column, values: Column, first=0, count=stations.length, passes=0) {
  const n=stations.length;
  const a=new Float64Array(count), b=new Float64Array(count), c=new Float64Array(count), rhs=new Float64Array(count);
  for(let j=0;j<count;j++){
    const i=(first+j+n)%n, prev=(i+n-1)%n, next=(i+1)%n;
    const before=stations[i]-stations[prev]+(i===0?1:0);
    const after=stations[next]-stations[i]+(i===n-1?1:0);
    if(!(before>0&&after>0))throw new Error('Periodic spline stations must increase in [0,1).');
    a[j]=before; b[j]=2*(before+after); c[j]=after;
    rhs[j]=6*((values[next]-values[i])/after-(values[i]-values[prev])/before);
  }
  // The cyclic matrix is strictly diagonally dominant. Jacobi converges
  // geometrically and preserves forward/reverse symmetry at the seam.
  let current=new Float64Array(count),next=new Float64Array(count);
  const limit=passes||60;
  for(let step=0;step<limit;step++){
    let change=0,magnitude=1;
    // Fixed iteration counts need no convergence test. Only compute
    // coefficients that could still affect one of the requested stations.
    if(passes){
      for(let i=step+1;i<count-step-1;i++){
        next[i]=(rhs[i]-a[i]*current[i-1]-c[i]*current[i+1])/b[i];
      }
    }else{
      for(let i=0;i<count;i++){
        next[i]=(rhs[i]-a[i]*current[i ? i-1 : count-1]-c[i]*current[i+1===count ? 0 : i+1])/b[i];
        change=Math.max(change,Math.abs(next[i]-current[i]));
        magnitude=Math.max(magnitude,Math.abs(next[i]));
      }
      if(change<magnitude*1e-12)return {second:next,iterations:step+1};
    }
    [current,next]=[next,current];
  }
  return {second:current,iterations:limit};
}

export class PeriodicSpline {
  readonly iterations: number;
  private readonly solved: Float64Array;
  private readonly blocks?: Uint8Array;
  constructor(readonly stations:Column,readonly values:Column,iterations?:number) {
    if(stations.length<3||stations.length!==values.length)throw new Error('A periodic spline needs at least three matching stations.');
    if(iterations&&Number.isInteger(iterations)&&iterations>0&&iterations<=60&&stations.length>2*blockSize){
      this.iterations=iterations;
      this.solved=new Float64Array(stations.length);
      this.blocks=new Uint8Array(Math.ceil(stations.length/blockSize));
    }else{
      const result=coefficients(stations,values);
      this.solved=result.second;
      this.iterations=result.iterations;
    }
  }
  private fill(block:number){
    if(!this.blocks||this.blocks[block])return;
    const start=block*blockSize,n=this.stations.length;
    const width=Math.min(blockSize,n-start);
    // Each step uses only neighbours one station away. A margin equal
    // to the number of original passes is sufficient for an exact result.
    const k=this.iterations;
    const {second}=coefficients(this.stations,this.values,start-k,width+2*k,k);
    this.solved.set(second.subarray(k,k+width),start);
    this.blocks[block]=1;
  }
  get second(){
    if(this.blocks)for(let b=0;b<this.blocks.length;b++)this.fill(b);
    return this.solved;
  }
  interval(u: number): number {
    let lo = 0, hi = this.stations.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (this.stations[mid] <= u) lo = mid; else hi = mid - 1;
    }
    return lo;
  }
  at(station: number): CurveValue {
    const u = ((station % 1) + 1) % 1, i = this.interval(u);
    return this.segment(i, (u - this.stations[i]) / this.segmentSpan(i));
  }
  segmentSpan(i: number): number { return this.stations[(i + 1) % this.stations.length] - this.stations[i] + (i === this.stations.length - 1 ? 1 : 0); }
  segment(i: number, t: number): CurveValue {
    const next = (i + 1) % this.stations.length, h = this.segmentSpan(i), a = 1 - t, b = t;
    if(this.blocks){
      const b=Math.floor(i/blockSize);
      if(!this.blocks[b])this.fill(b);
      const c=Math.floor(next/blockSize);
      if(!this.blocks[c])this.fill(c);
    }
    const p = this.values[i], q = this.values[next], m = this.solved[i], n = this.solved[next];
    return {
      value: a * p + b * q + ((a ** 3 - a) * m + (b ** 3 - b) * n) * h * h / 6,
      first: (q - p) / h + ((1 - 3 * a * a) * m + (3 * b * b - 1) * n) * h / 6,
      second: a * m + b * n,
    };
  }
}

export interface SpatialPoint { x: number; y: number; elevationM: number }
export interface SpatialColumns { x:Float64Array; y:Float64Array; z:Float64Array }
export class PeriodicPath {
  readonly x: PeriodicSpline; readonly y: PeriodicSpline; readonly z: PeriodicSpline;
  constructor(points: readonly SpatialPoint[]|SpatialColumns, stations?:Column, iterations?: readonly number[]) {
    if('x' in points){
      const n=points.x.length;
      if(!stations){
        stations=new Float64Array(n);
        for(let i=0;i<n;i++)stations[i]=i/n;
      }
      this.x=new PeriodicSpline(stations,points.x,iterations?.[0]);
      this.y=new PeriodicSpline(stations,points.y,iterations?.[1]);
      this.z=new PeriodicSpline(stations,points.z,iterations?.[2]);
    }else{
      stations??=points.map((_,i)=>i/points.length);
      this.x = new PeriodicSpline(stations, points.map(p => p.x), iterations?.[0]);
      this.y = new PeriodicSpline(stations, points.map(p => p.y), iterations?.[1]);
      this.z = new PeriodicSpline(stations, points.map(p => p.elevationM), iterations?.[2]);
    }
  }
  segment(index: number, t: number) {
    return { x: this.x.segment(index, t), y: this.y.segment(index, t), z: this.z.segment(index, t) };
  }
  /** Five-point Gauss integration measures the actual cubic path, including height. */
  length(index: number, fraction = 1): number {
    const nodes = [0, -.5384693101056831, .5384693101056831, -.906179845938664, .906179845938664];
    const weights = [.5688888888888889, .4786286704993665, .4786286704993665, .2369268850561891, .2369268850561891];
    let sum = 0;
    for (let j = 0; j < nodes.length; j++) {
      const p = this.segment(index, fraction * (nodes[j] + 1) / 2);
      sum += weights[j] * Math.hypot(p.x.first, p.y.first, p.z.first);
    }
    return sum * this.x.segmentSpan(index) * fraction / 2;
  }
  parameterAtDistance(index: number, distance: number, length: number): number {
    let t = Math.max(0, Math.min(1, distance / length));
    if (t === 0 || t === 1) return t;
    for (let j = 0; j < 5; j++) {
      const p = this.segment(index, t);
      const speed = Math.hypot(p.x.first, p.y.first, p.z.first) * this.x.segmentSpan(index);
      const error = this.length(index, t) - distance;
      if (Math.abs(error) < 1e-9) break;
      t = Math.max(0, Math.min(1, t - error / Math.max(1e-9, speed)));
    }
    return t;
  }
}
