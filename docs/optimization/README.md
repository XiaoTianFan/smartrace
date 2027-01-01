# How SmartRace searches a full lap

[Open the results](benchmark-summary.md) · [Every lap in CSV](results.csv) · [Research and inputs](../pace/README.md) · [Verification](verification.md)

SmartRace computes a separate racing line for every layout, car and direction. The same vehicle that scores the line in the editor makes the final decision offline. Only an editable path and its validation record are necessary to reproduce a stock lap. The web app can start even faster with the matching [baked replay](../../scripts/bake-replays.ts).

## What the search optimizes

The search minimizes lap time with small costs for abrupt steering, force changes and unlikely road placement. A line that improves the first half of a chicane can lose more than it gains on the exit. The score always includes the rest of the lap and the transition across the timing line.

1. **Establish the reference**. Solve the neutral line at approximately 1 m and 0.5 m. Test eight global parameter combinations, including the earlier release's global parameters where available. Each uses the current car, road and solver. The result from commit `e31305b` is a separate historical measurement.
2. **Find a smooth starting curve**. Five sequential sparse quadratic fits minimize bending inside a corridor using [OSQP](https://osqp.org/). The control polygon has a signed lateral variable approximately every 5.65 m. The permitted centre offsets account for vehicle half-width and a 0.325 m design allowance.
3. **Optimize the entire lap**. [solve.py](../../tools/pace/solve.py) uses CasADi and IPOPT. It evaluates a periodic Cartesian quintic spline at twice the number of controls and solves for the path, kinetic energy, acceleration and brake allocation together. Forces share front and rear grip. The problem accounts for grade, banking, aero, tyre load sensitivity, engine power and longitudinal load transfer. A steering-rate bound and bounds on changes in longitudinal tyre demand apply during this stage. The final engine reconstructs all speeds independently.
4. **Try five driving styles**. Three candidates have no preference for a side of the road and use smoothness weights 1, 0.35 and 2.8. Two more have the nominal smoothness weight and either 20% or 100% of the available position penalty. Observed edge and side cues use thresholds of 76% and 30% of the available lateral travel. Transferred edge and side cues use 72% and 42%. Middle cues allow the inner 34% on either side. Areas without a consensus have no side penalty. See [how the observations transfer](../pace/README.md#learning-where-to-place-the-car).
5. **Re-solve every proposal**. [pace-search.ts](../../scripts/pace-search.ts) encodes the controls at 0.01 mm precision, intersects the curve with the simulator's road sections and scores all six initial paths in the app engine. It adds 48 full-lap tests of blends, smooth local substitutions and two-sided changes beginning with the slowest turns. The score includes steering and acceleration smoothness. For Formula, unusually early or late brake release and throttle recovery incur a small additional cost. The combined driving-style cost, excluding the separate side penalty, is capped at 0.1% of lap time.
6. **Choose and validate**. The preferred result must fall within 0.5% of the quickest feasible 1 m contender for Formula on a directly observed layout, or 0.2% elsewhere. The default must also beat or match the neutral and global lines at both resolutions. The solver reruns leading candidates, in score order, until one survives every check. Across all three cars and both directions, it retains the quickest independently validated alternative if it saves at least 5 ms on both grids. **Try fastest line** puts it in the candidate slot and leaves the default baseline intact.
7. **Check alternative radii**. A [separate study](../pace/README.md#alternative-corner-shapes) explores rounder arcs. It also combines partial radius changes and repeats the comparison at 1 m, 0.5 m and 0.25 m. The [time trials](../pace/time-trials.csv) identify the seed and retained gain on all three grids. Blank gain columns indicate that no combination passed the acceptance tests. Search JSON preserves the original run. When **Download radius trial** is present, it contains the additional controls, times, clearances and steering check. The live editor rechecks the stock setup identity before offering the new trial.

For speed, [engine.ts](../../src/model/engine.ts) uses a periodic forward/backward energy solve and a finite brake application ramp. A further pass limits pedal release and throttle rise and allows the driver to lift before braking. The speed solver checks the resulting force envelope again. The power, friction and brake ceilings are fixed for each car. The initial effort caps permit the full available wheel force. The solver computes actual throttle, braking, grip and speed throughout each lap. No target sector time or professional speed curve is an input to these force calculations. The solver can find local optima. The result depends on the assumed road and tyres.

## Checks before publication

The production engine evaluates the saved trajectory at roughly 1 m, then again at 0.5 m. The time difference must stay within the larger of 0.3 s or 0.5% of the production time. The [audit](../../src/model/optimizationValidation.ts) independently evaluates both endpoints and three interior positions on every segment. It checks clearance, forward progress, curvature bounds, combined grip and force residuals. This is a sampled audit of a continuous curve.

The [spline fit](../../src/model/racingSpline.ts) uses the same control polygon at both resolutions. The road can narrow to a point between two half-metre samples. In Baku, for instance, a change of width near Turn 6 falls at 2,155.641 m. The solver estimates the line offset at each original width measurement from the four surrounding half-metre samples. If the margin is too small there or at a regular station, it moves the nearby controls smoothly and retries. The scorer rejects unresolved conflicts. The [regression tests](../../tests/racingGuard.test.ts) include both directions and a contact across the lap seam.

A [separate check](../../scripts/season-edges.ts) builds the Cartesian path the simulator displays. It splits the lap at each road-width measurement and each spline knot. On every piece, the control points of the cubic path and the road tangent give a conservative lower bound on clearance. The checker subdivides uncertain pieces and fails if the bound still falls short. The [results](../pace/season26/edge-clearance.csv) report this bound separately from sampled clearance and from clearance at the original width measurements. All three measure distance on a road cross-section from the car centre, less half the vehicle width.

At both resolutions a selected spatial line must leave at least 0.25 m after subtracting half the vehicle width at each road section. The dense force solve allows up to 1.0005 combined grip use and 0.0001 m/s² constraint residual. The quarter-segment check allows up to 1.002 and 0.01 m/s². A [separate footprint check](../pace/footprint.csv) projects the car's axle rows and overhangs onto neighbouring road sections. Its rectangle can approach the asphalt edge more closely than the centre-section allowance.

[Individual reports](cases) include the parameters, histories, evaluation counts, candidate scores and both validation times. Nonlinear iterations and elapsed worker time are recorded separately from full simulator evaluations. The CSV's saved time uses the current neutral reference. For earlier layouts, [the prior study](../pace/laps.csv) gives before and after measurements. New venues have no previous SmartRace time. Use the [Grand Prix study](../pace/season26/README.md) to compare those simulated laps with the qualifying fields.

## Authoring and deployment

Use Node 22 or newer and Python 3.12 with the pinned dependencies. The checked-in priors and directional maps are sufficient to run the search without historical-data requests.

```sh
npm ci
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tools/pace/requirements.txt
npm run optimize:tracks -- --jobs 3
npm run summarize:optimized
npm run bake:replays
npm run check:optimized
npm test
npm run build
```

To replace only one case, use `npm run optimize:tracks -- --track yas-marina-gp --vehicle aeroFormula --direction forward --force`. A layout edit can invalidate both directions and every car. Regenerate the [research inputs](../pace/README.md#reproduction) when adding or changing a road. If the forward Formula path changes, rebuild the rubber groove and the matching [circuit assets](../../tools/README.md).

The orchestrator owns one job lock. Each completed case goes into a resumable checkpoint at `qa/pace/checkpoint.json`. It publishes a replacement catalog only after the complete registry passes validation. Python can reuse proposals with identical solver code, priors, guidance, road and car. The authoring command checks the search code and guide identity as well as vehicle and layout fingerprints. Bump the physics and catalog model version together for a dynamics change. `--ready` filters to existing proposal files. `--quick` exercises the parameter-only development search and cannot publish a production catalog.

Vercel checks coverage and builds the static app. The production app downloads the selected layout’s road geometry, elevation and six verified records in one request. The [build check](../../scripts/verify-pages.mjs) matches each downloaded circuit to its source coordinates and records. Position charts and telemetry follow only on request. The [downloadable JSON](../../public/optimization/results.json), [CSV](../../public/optimization/results.csv), [summary](../../public/optimization/summary.json) and the in-app catalog ship together. The build never runs a nonlinear search. An unverified custom vehicle or elevation cannot acquire a stock optimization label.

## Research background

[Kapania, Subosits and Gerdes](https://arxiv.org/abs/1902.00606) describe iterating between a path and a velocity profile. [TUM's global racing trajectory project](https://github.com/TUMFTM/global_racetrajectory_optimization) demonstrates minimum curvature and minimum-time search. SmartRace implements its own periodic model, empirical driver costs and independent replay checks. Timing or course accuracy from those studies does not transfer to these reconstructed roads.
