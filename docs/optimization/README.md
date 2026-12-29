# Track and car setup search

Smartplay generates a separate starting line setup for every registered **track × default vehicle × travel direction**. Its objective is the integrated time of a complete periodic lap. Every turn proposal is evaluated with all other corners, their connections, braking propagation, and the closing start/finish segment present.

## Run and reuse

```sh
npm run optimize:tracks -- --jobs 4
npm run optimize:tracks -- --track indy-sport-historic --vehicle aeroFormula --direction forward
npm run check:optimized
npm run summarize:optimized
```

Adding a track to the `src/data/index.ts` registry or a default vehicle to `src/model/vehicles.ts` adds its combinations to the search registry. Researched GP imports are generated in `src/data/tracks-grandprix.json`; the original Indianapolis references remain in `src/data/tracks.json`. The `prebuild` hook runs the pipeline, searches only missing or stale cases, and leaves valid existing records untouched. Thus a new track receives one offline calibration job before publication; a visitor does not wait for a search in the browser.

Records are invalidated by model/optimizer version, exact physical track and vehicle fingerprints, or a request for a larger search budget. Concurrent workers share a parent-owned atomic checkpoint queue. A local parent lock prevents separate calibration jobs from racing on the catalog; interrupted jobs resume from completed cases. A stale lock is removed only when its recorded process no longer exists.

`--force` reruns the selected combinations. `--global-budget`, `--joint-budget`, and `--fine-budget` set evaluation budgets. `--jobs` supports one to eight workers; elevated cases are scheduled first to expose import/force issues early. `--quick` writes development results only and cannot replace the production catalog. `--check` checks coverage without searching.

## Search procedure

The four geometric controls are apex shift, entry width, exit width, and inside bias. Values remain on the existing one-percentage-point UI grid. The car's physical values, tyre friction, road, clearance margin, and grip multiplier are fixed.

Braking and throttle effort caps are held at 100%. In this model they are available-force ceilings, not prescribed pedal traces; lowering them only shrinks the feasible speed envelope. Braking points and actual pedal demand are recomputed for every candidate path by the periodic forward/backward speed solve. No thermal, fuel, or tyre-wear objective creates a benefit from intentionally reducing an available actuator ceiling.

1. **Reference.** Evaluate the original static settings at 1 m and 0.5 m with the corrected trajectory-based model. Evaluate the preceding filtered-curvature model separately as a legacy comparator. Only the original Indianapolis cases were historical app benchmarks; new circuits were not previously published under that model.
2. **Global search.** Explore bounded Halton points and deliberate geometric seeds, then refine several promising starts with pattern search. The production budget is 160 new global evaluations. All corners initially share the candidate's four global values.
3. **Joint turn refinement.** Optimize the complete vector of local corner adjustments. Coordinate passes change each corner while scoring the full lap; neighboring exit/entry and paired-apex blocks explore combinations that individual corner changes can miss. The production budget is 600 new joint evaluations. A slower individual section can be accepted if the whole lap is faster.
4. **Production-grid refinement.** Re-evaluate a diverse competitive shortlist at the app's 1 m grid. Use up to 48 further fine-grid evaluations on influential local coordinates and global block moves. The coarse grid is a search surrogate, never the reported production time.
5. **Validation and acceptance.** Rank production candidates by full-lap time and verify them at 0.5 m. Require improvement to survive against both original and global incumbents. If the fastest candidate fails, try other competitive candidates before falling back. Preserve an incumbent if no validated gain is found.

Each record includes resolved budgets, evaluations by stage, rejections, stop reason, raw stage times, validation metrics, and the complete final parameter setup. The default job has an explicit evaluation budget; it reports the best validated result found, not a proof of a global mathematical minimum. The fixed physical model and bounded editable line family determine the scope of that result.

## Feasibility and numerical checks

Every trial requires convergence, finite positive speeds/times, force constraints, axle-friction limits, and road clearance. Production/fine candidates additionally reconstruct the continuous racing and road curves and audit five positions per segment. This checks actual curvature and speed, body-width clearance, forward progression, and instantaneous axle-force demand.

The independent audit tolerates at most 2 mm numerical clearance error, 0.2% axle-use error, and 0.01 m/s² force-limit error. Curvature extrema are calculated within each cubic segment and checked for leakage. Final 1 m versus 0.5 m times must agree within the greater of 0.3 s and 0.5% of lap time, with gains retained at both resolutions. Actual discrepancies are published in every record.

Model 1.4.0 corrects a discrepancy found while preparing the search: the preceding model used 16 m filtered curvature despite displaying a sharper spline. It also replaces hard-clamp curvature artifacts with a C2 corridor transition and enforces force constraints at both endpoint speeds. The physical car and road inputs are unchanged. See [trajectory-physics-v7.md](../trajectory-physics-v7.md) for the measured discrepancy and correction. Comparisons between search stages always use the same corrected model; the 95.080578-second historical Sport Formula time is retained separately.

Model 1.4.1 adds continuous tangent-grade extrema and conservative normal/lateral/gravity/rolling-force bounds. Imported elevation exposed a small difference between average-grade constraints and instantaneous axle demand. The fix preserves average-grade gravitational work, unchanged audit tolerances, and exact flat-track behavior. See [trajectory-physics-v8.md](../trajectory-physics-v8.md). The expanded catalog is recalibrated under this version for all 17 layouts × three cars × two directions.

## Runtime behavior and portability

The app uses the validated search result for the exact car configuration, physical track data and direction as its canonical comparison baseline. Fresh studies initialize independent baseline and candidate copies of that result in both directions. Local-session restoration, shared links, named presets and JSON imports refresh eligible baselines from the current catalog while retaining candidate experiments. This runs on every restore, independently of the earlier one-time migration for untouched generic candidates, so new and existing users receive the same searched reference.

**Reset baseline** restores only the active direction's canonical searched result; **Set as baseline** provides an explicit comparison override until reset or study restoration. **Reset direction** restores the complete candidate seed. **Reset section** restores its saved corner adjustment while retaining deliberate global changes. The Model / Sources drawer continues to expose the historical reference, original static reference, global and joint times, **Apply optimized**, **Original parameters**, and **Search JSON**. The main lap delta therefore starts at zero for a new untouched optimized study, while the search report preserves the measured improvement over original parameters.

Custom vehicle physics or registered elevation changes require an exact matching search. Without one, restoring an existing custom study retains its comparison; a fresh study, explicit reset or switch to an unsearched configuration uses the generic line reference. Renaming a physically unchanged stock configuration does not invalidate its search. A stock result is never labeled validated for different physical inputs.

Normal study JSON exports carry the line and vehicle values needed to reproduce candidate experiments. On import, matching catalog results become the comparison baselines again. The [v9 baseline policy](../baseline-policy-v9.md) documents this distinction and the pure integration helpers in `src/lib/optimizedDefaults.ts`; it does not change historical search reports, numerical results or the v1 study format.

## Deliverables and source code

- `results.csv` and `results.json` contain the complete case matrix.
- `cases/*.json` contain each case's resolved settings, accepted progress history, stage summaries, and validation details.
- `src/data/optimized-setups.json` is the runtime catalog; `public/optimization/results.json` and `results.csv` are downloadable copies.
- `public/schema/optimized-setups.v1.schema.json` specifies the portable catalog contract.
- `src/model/optimizer.ts` contains the deterministic search; `scripts/optimize-tracks.ts` owns registry discovery, workers, resumable checkpoints, and reports.
- `src/model/optimizationValidation.ts` contains the independent continuous-trajectory audit.
- `scripts/summarize-optimization.ts` checks complete, current, validated coverage before regenerating `benchmark-summary.md` and `public/optimization/summary.json`. It never changes the optimization results.

## Research basis

[Kapania, Subosits and Gerdes, Stanford Dynamic Design Lab](https://ddl.stanford.edu/publications/conference-proceeding/sequential-two-step-algorithm-fast-generation-vehicle-racing) describe the coupling of path selection and forward/backward speed optimization. [TUM's minimum-time trajectory implementation](https://github.com/TUMFTM/global_racetrajectory_optimization/blob/master/opt_mintime_traj/Readme.md) treats lap time, vehicle dynamics and track constraints together; a minimum-curvature path is not generally identical to a minimum-time path. [GERAD's NOMAD documentation](https://github.com/bbopt/nomad/blob/master/doc/user_guide/source/Introduction.rst) motivates bounded derivative-free search for simulation objectives with nonsmooth constraints.

Smartplay's implementation is an original bounded pattern/block search using its existing model. It does not import NOMAD or TUM's solver and does not claim their specific convergence guarantees.
