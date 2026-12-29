/** Periodic C2 cubic spline. Stations are normalized around a closed circuit. */
export interface CurveValue { value: number; first: number; second: number }

export class PeriodicSpline {
  readonly stations: readonly number[];
  readonly values: readonly number[];
  readonly second: Float64Array;
  constructor(stations: readonly number[], values: readonly number[]) {
    if (stations.length < 3 || stations.length !== values.length) throw new Error('A periodic spline needs at least three matching stations.');
    this.stations = stations; this.values = values;
    const n = stations.length, a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), rhs = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const prev = (i + n - 1) % n, next = (i + 1) % n;
      const before = stations[i] - stations[prev] + (i === 0 ? 1 : 0);
      const after = stations[next] - stations[i] + (i === n - 1 ? 1 : 0);
      if (!(before > 0 && after > 0)) throw new Error('Periodic spline stations must increase in [0,1).');
      a[i] = before; b[i] = 2 * (before + after); c[i] = after;
      rhs[i] = 6 * ((values[next] - values[i]) / after - (values[i] - values[prev]) / before);
    }
    // The cyclic matrix is strictly diagonally dominant. Jacobi converges geometrically
    // and preserves forward/reverse symmetry, including the closing interval.
    let current = new Float64Array(n), next = new Float64Array(n);
    for (let pass = 0; pass < 60; pass++) {
      let change = 0, magnitude = 1;
      for (let i = 0; i < n; i++) {
        next[i] = (rhs[i] - a[i] * current[i ? i-1 : n-1] - c[i] * current[i+1===n ? 0 : i+1]) / b[i];
        change = Math.max(change, Math.abs(next[i] - current[i])); magnitude = Math.max(magnitude, Math.abs(next[i]));
      }
      [current, next] = [next, current];
      if (change < magnitude * 1e-12) break;
    }
    this.second = current;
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
    const p = this.values[i], q = this.values[next], m = this.second[i], n = this.second[next];
    return {
      value: a * p + b * q + ((a ** 3 - a) * m + (b ** 3 - b) * n) * h * h / 6,
      first: (q - p) / h + ((1 - 3 * a * a) * m + (3 * b * b - 1) * n) * h / 6,
      second: a * m + b * n,
    };
  }
}

export interface SpatialPoint { x: number; y: number; elevationM: number }
export class PeriodicPath {
  readonly x: PeriodicSpline; readonly y: PeriodicSpline; readonly z: PeriodicSpline;
  constructor(points: readonly SpatialPoint[], stations = points.map((_, i) => i / points.length)) {
    this.x = new PeriodicSpline(stations, points.map(p => p.x));
    this.y = new PeriodicSpline(stations, points.map(p => p.y));
    this.z = new PeriodicSpline(stations, points.map(p => p.elevationM));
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
