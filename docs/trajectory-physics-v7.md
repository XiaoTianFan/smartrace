# Trajectory and force audit for optimized setups

## Why the physics changed before searching

The historical Sport / Motorcycle Formula forward benchmark is exactly **95.08057834322972 s** at the default 1 m station spacing. That model used a curvature fit across approximately 16 m while displaying a separate continuous C2 trajectory. The fit could hide much sharper curvature in the displayed path: one audited station had 0.03446998 m⁻¹ actual curvature versus 0.00743792 m⁻¹ fitted curvature at 178.6 km/h. Optimizing that objective without correcting the discrepancy could reward geometry the displayed car could not follow at the calculated speed.

The initial exact-curvature experiment also exposed fine-grid hard-clamp artifacts. Interpolated offsets were clipped against the road corridor; this introduced derivative kinks whose curvature grew as the sampling grid became finer. Merely increasing sample density did not resolve that problem.

## Corrected model: point-mass-1.4.0

- The physical road, car dimensions, tyre coefficient, power, braking limits and aerodynamic values remain the same inputs.
- A C2 saturation across a 0.4 m lateral-offset transition band replaces the fine-grid hard clamp. It retains the same corridor limits and makes the clipping transition differentiable through second order.
- Nodal and playback steering use the analytic curvature of the actual shared periodic cubic trajectory.
- Each integration segment uses a conservative curvature envelope calculated from the continuous cubic, including interior extrema. For curvature κ = N / D^(3/2), with N = x′y″ − y′x″ and D = x′² + y′², interior extrema satisfy **2N′D − 3ND′ = 0**. The resulting polynomial has degree at most five; derivative-root isolation and bounded bisection find its real roots within the segment.
- Acceleration and braking constraints are evaluated at both endpoint speeds. The preceding average-squared-speed evaluation could overdraw an axle at a segment entrance; the audit found a 5.9% axle-grip overrun even after the geometry correction. Endpoint force constraints remove that discrepancy. The integration still uses constant net acceleration within each segment and integrates its exact cubic distance.
- Existing imported results retain their original behavior. New results record `curvatureMethod`; explicit `curvatureMode: 'legacy-fitted'` is reserved for historical benchmark reproduction and is rejected by the setup optimizer.

## Measured default benchmark after correction

All values below use the unchanged Sport / Motorcycle Formula car and static line defaults, in the canonical counterclockwise direction. They separate a physics-model change from gains achieved by parameter search.

| Computation | Lap time |
|---|---:|
| Historical model, 1 m. | 95.0805783432 s. |
| Corrected model, 4 m search grid. | 98.0504050693 s. |
| Corrected model, 1 m production grid. | 96.9442184803 s. |
| Corrected model, 0.5 m validation grid. | 96.7084479775 s. |

The 1 m versus 0.5 m difference is 0.235771 s. A smaller segment has a less conservative curvature/force envelope, so its result can be slightly faster. Optimizer acceptance compares the candidate and its reference at the **same resolution**, then requires the improvement to survive the finer validation grid.

## Independent trajectory acceptance

`auditTrajectory(track, vehicle, lap, options?)` reconstructs the continuous road and racing trajectory, and checks five positions per integration segment, including both endpoints. It reports minimum car-width clearance, maximum axle-friction utilization, maximum instantaneous force-limit violation, curvature-envelope leakage, and minimum forward progression. It does not substitute the solver's stored average-force snapshot for the instantaneous check.

For the corrected 1 m default benchmark, 21,090 audited positions gave **0.519315 m minimum clearance**, **0.9999999997 maximum axle utilization**, **9.16 × 10⁻⁹ m/s² maximum force violation**, and zero detected curvature-envelope leakage. The corresponding 0.5 m audit also passed.

The acceptance thresholds are at least the requested clearance minus 2 mm numerical tolerance, axle utilization at most 1.002, force-limit violation at most 0.01 m/s², curvature-envelope leakage at most 10⁻⁹ m⁻¹, and positive forward progression. The dense force and corridor checks are sampled verification; the cubic curvature envelope itself includes analytically isolated interior extrema. Future imported elevation/banking or narrow-road cases must pass the same checks.

## Validation and references

`tests/trajectoryPhysics.test.ts` verifies interior curvature extrema against dense samples, bounded C2 saturation joins, exact reproduction of the old benchmark, production/fine-grid convergence, continuous steering geometry, and the independent force/corridor audit.

TUM's [global racing-trajectory optimization repository](https://github.com/TUMFTM/global_racetrajectory_optimization) distinguishes shortest-path, minimum-curvature and minimum-time objectives; acceleration constraints can make their selected trajectories differ. The present search directly evaluates closed-lap time within SmartRace's existing editable path family. The implementation is original to this project and does not copy that repository's solver.
