# Continuous grade force bounds — point-mass-1.4.1

## Problem and correction

The continuous-trajectory audit found axle friction-circle violations on newly imported tracks with elevation. The speed solver used a segment-average grade, while the independent audit used the instantaneous tangent grade of the rendered cubic. Average grade is correct for gravitational work, but does not bound instantaneous tire demand. A violation of only a few thousandths of m/s² can exceed an axle’s remaining grip when its lateral demand is already near the limit.

The correction keeps the average grade and adds a separate conservative force envelope. No audit tolerances, road widths, vehicle parameters, or reported source elevations were changed. The implementation is in `src/model/trajectoryGeometry.ts` and `src/model/engine.ts`; regression coverage is in `tests/trajectoryGradePhysics.test.ts`.

## Grade extrema on the actual trajectory

For one cubic segment, write the horizontal derivative norm squared as

\[
D(t)=x'(t)^2+y'(t)^2,\qquad Z(t)=z'(t).
\]

The tangent grade is

\[
\alpha(t)=\operatorname{atan2}(Z(t),\sqrt{D(t)}).
\]

For a regular horizontal tangent, its interior extrema satisfy

\[
2Z'(t)D(t)-Z(t)D'(t)=0.
\]

The implementation forms this polynomial in the segment’s local parameter, isolates its roots using the existing bounded polynomial-root routine, and evaluates every root together with both endpoints. This catches a peak or trough between stations, which an endpoint-only or average-grade check can miss. Exactly flat segments return `[0, 0]` directly.

## Force envelope

In the existing quasi-static model, road-normal load and lateral tire demand, divided by mass, are

\[
N=g\cos\alpha\cos\beta+v^2\cos^2\alpha\,\kappa\sin\beta+A(v^2),
\]

\[
Y=v^2\cos^2\alpha\,\kappa\cos\beta-g\cos\alpha\sin\beta,
\]

where \(\beta\) is banking, \(\kappa\) is planar curvature, and \(A\) is aerodynamic normal load. The default model omits vertical-curvature loading; its optional treatment is discussed below.

Analytic grade bounds, existing analytic curvature bounds, and the interpolated bank interval give independent coefficient intervals for these equations. The solver uses a lower bound on normal load and an upper bound on the magnitude of lateral demand. The coefficients remain affine in \(v^2\); discarding their spatial correlations makes the result conservative.

The existing axle solver evaluates that bounded load/demand pair through a private equivalent force geometry. This geometry is only an adapter to the existing force calculation. It is never rendered, exported as the racing line, or reported as physical vertical curvature.

The required wheel-force acceleration is

\[
F_x/m=a+R(v^2,\alpha,\beta,\kappa)+g\sin\alpha,
\]

where \(a\) is constant net segment acceleration and \(R\) contains drag and rolling resistance. Acceleration therefore uses the maximum grade gravity and maximum rolling loss. Braking uses the minimum grade gravity and minimum rolling loss. The available propulsion and braking forces are evaluated with the lower-normal / upper-lateral envelope, including the same front/rear load transfer and driven-axle allocation as before.

Both endpoint squared speeds are checked. Squared speed varies affinely with traveled distance under constant net acceleration. Axle friction constraints are convex second-order-cone constraints in their affine force/load variables, so the endpoint checks conservatively cover the interval for this bounded quasi-static friction model. Existing engine-power and braking limits remain active.

## Gravitational work and flat behavior

The stored segment grade remains

\[
\bar\alpha_i=\arcsin\left(\frac{z_{i+1}-z_i}{\ell_i}\right).
\]

Consequently, \(\sum_i g\sin\bar\alpha_i\ell_i=g\sum_i(z_{i+1}-z_i)=0\) on a closed lap. The new extrema constrain feasibility; they do not replace average grade with a fictitious uphill or downhill energy term.

Exactly flat, zero-bank segments bypass the new force envelope and call the unchanged force routine. A direct before/after check for Indianapolis F1 2000 / Touring RWD / forward at 1 m returned **106.75825019894576 s in both versions**, with JavaScript `Object.is` confirming identical numbers. The historical legacy-path regression also retains **95.08057834322972 s** within its existing \(10^{-7}\) s assertion.

## Corrected cases

The table compares the original independent 0.5 m trajectory audits with the corrected solver, using default line parameters. Baseline times below are the dense values (`t + delta`) in the import preflight, not the 1 m times.

| Track, vehicle, direction | Old 0.5 m time (s) | New 0.5 m time (s) | Old maximum axle usage | New maximum axle usage | Old force violation (m/s²) | New force violation (m/s²) |
|---|---:|---:|---:|---:|---:|---:|
| Brands Hatch GP, Touring RWD, forward | 102.543716911 | 102.548611305 | 1.002587733 | 0.999999964 | 0.007825852 | 0 |
| Istanbul GP, Momentum FWD, reverse | 166.362794827 | 166.369459989 | 1.002498950 | 0.999999944 | 0.001683773 | 0 |
| COTA GP, Touring RWD, forward | 153.684517344 | 153.690660030 | 1.005723030 | 0.999999987 | 0.004337629 | 0.000000010 |

The small time increases are the expected cost of removing an infeasible force demand. These are deterministic model estimates, not measured lap times.

## Verification and limits

The targeted suite checks analytic grade extrema against 2,049 dense evaluations per cubic, the three original failing imported laps, exact closed-lap gravitational work, and a synthetic track with changing grade and banking in both directions. The new force regressions require maximum axle usage at most **1.00001** and force violation below **0.00001 m/s²**, stricter than the unchanged publication audit. All three new tests and the eight existing trajectory/elevation tests pass; TypeScript passes.

The force proof applies to the regular cubic trajectory and the configured quasi-static vehicle model. It is not a tire, suspension, or survey-accuracy claim. The optional vertical-curvature mode still uses its existing endpoint-based loading estimate; this change does not establish analytic vertical-curvature extrema or guarantee unsurveyed crest/dip loading. Default optimization leaves that option disabled. Independent trajectory audits remain required for optimized results, and source-elevation uncertainty remains visible in each track’s provenance.
