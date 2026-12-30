/**
 * Apply a finite brake build-up rate to the circular speed envelope.
 *
 * Let E = v² / 2. Its secant slope per metre is longitudinal acceleration.
 * Require a[i] - a[i - 1] >= -jerk * dt. Adding the accumulated jerk
 * allowance to each slope makes this a convexity condition. Pooling adjacent
 * violations with distance weights gives the greatest convex minorant,
 * i.e. lowers only those speeds needed to start the transition early enough.
 *
 * Three copies put both sides of the timing seam inside the solve. Weights
 * are the true line lengths. The original times are conservative as lowering
 * energy increases the crossing time. A subsequent force solve verifies the
 * revised speeds, including tyre and engine limits. O(n) time and space.
 */
export function rampBrakeOnsets(path: readonly {ds: number}[], speeds: number[], jerk: number): number {
  const n = path.length;
  const indices = new Int32Array(3 * n);
  const slope = new Float64Array(3 * n);
  const length = new Float64Array(3 * n);
  const allowance = new Float64Array(3 * n);
  const energy = Float64Array.from(speeds, v => v * v * .5);
  let lastDt = 2 * path[n - 1].ds / Math.max(.2, speeds[n - 1] + speeds[0]);
  let correction = 0, top = -1;
  for (let k = 0; k < n * 3; k++) {
    const i = k % n, j = (i + 1) % n;
    const ds = path[i].ds, dt = 2 * ds / Math.max(.2, speeds[i] + speeds[j]);
    correction += jerk * .5 * (lastDt + dt);
    lastDt = dt;
    allowance[k] = correction;
    indices[++top] = k;
    length[top] = ds;
    slope[top] = (energy[j] - energy[i]) / ds + correction;
    while (top > 0 && slope[top - 1] > slope[top]) {
      const combined = length[top - 1] + length[top];
      slope[top - 1] += (slope[top] - slope[top - 1]) * (length[top] / combined);
      length[--top] = combined;
    }
  }
  let maxReduction = 0;
  for (let b = 0; b <= top; b++) {
    const start = indices[b], end = b < top ? indices[b + 1] : 3 * n;
    if (start >= n * 2 || end <= n) continue;
    let e = energy[start % n];
    for (let k = start; k + 1 < end; k++) {
      e += path[k % n].ds * (slope[b] - allowance[k]);
      if (k + 1 < n || k + 1 >= n * 2) continue;
      const i = k + 1 - n;
      const speed = Math.sqrt(2 * Math.max(0, e));
      if (speed < speeds[i]) {
        maxReduction = Math.max(maxReduction, speeds[i] - speed);
        speeds[i] = speed;
      }
    }
  }
  return maxReduction;
}
