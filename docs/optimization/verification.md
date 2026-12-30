# Verifying the 2.0 racing lines

The web app, the [case records](cases), [summary](benchmark-summary.md) and [portable results](../../public/optimization/results.json) use the same 102 decisions. The earlier verification for model 1.4.1 is [archived with the previous release](https://github.com/XiaoTianFan/smartrace/blob/e31305b/docs/optimization/verification.md).

## What was checked

| Question | Check | Result |
| --- | --- | --- |
| Is every layout usable? | 17 layouts × 3 cars × 2 directions. Recompute the default on the same car and road as its neutral reference. | 102 improve, averaging 10.839 s or 9.86% per lap. |
| Did the higher Formula peak come from the limiter? | [442 fixed-line trials](../pace/ablation.csv) keep width, geometry and sampling identical within each group. | No Formula or GT3 peak changed with the limiter alone. The one Cup exception is reverse Spa. |
| Does the result depend on sampling? | [Quarter-metre audit](../pace/refinement.csv) of 102 defaults and 50 time alternatives, plus [eight combination trials](../pace/time-trials.csv). | All pass. Mean absolute lap change on defaults from 0.5 m to 0.25 m is 0.058 s. |
| Do the body corners stay on the road? | [16 body sections](../pace/footprint.csv), [alternative radii](../pace/arc-bodies.csv) and [additional time trials](../pace/time-bodies.csv). | The smallest clearance for a body extremity in the half-metre radius checks is 0.094 m. Road limits refer to the digital surface. |
| Does the line resemble the drivers' choices? | [Eight comparison onboards](../pace/section-scores.csv) through 2025, with lane labels kept out of the direct path guidance. | Exact band matches improve from 458 to 594 of 689. Section-level estimates cannot establish centimetre precision. |
| Does a driver fit carry over? | [Same controls on later fields](../pace/driver-transfer.csv), including a six-driver Spa 2020 group and a Silverstone 2024 group kept outside the main study. | On the 2025 field the speed error falls from 9.18 to 8.50 km/h. Brake-switch disagreement falls from 5.13% to 4.21% of distance. |
| Does the built app receive exactly the tested geometry? | [Production module check](../../scripts/verify-pages.mjs) imports each emitted road, setup, reference and season page. | 17 roads, 102 setups, 8 chart tables, 9 layout-specific telemetry pages and 18 single-season fields. The check treats rounded negative zero as zero. |
| Does the 3D readout match the chart? | [Channel audit](../../scripts/review/qualifying.mts) selects each driver or field, then pins the available signals at three points per lap. | All 888 pairs agree across 55 source choices and 296 signal series. The scan covers 80,022 bins. The 177 missing wheel observations remain unreported. |

The [calibration notes](../pace/README.md) explain source dates, evidence quality, extrapolation to other roads and differences between the 2023–25 and 2026 fields. Precision in numerical comparisons is much finer than prediction accuracy.

## Reproduction

Use a full checkout with the root lockfile. The [test list](test-results.txt) records the automated release checks. The lower concurrency below caps the number of simultaneous test files on a shared host.

```sh
npm ci
node --import tsx --test --test-concurrency=2 tests/*.test.ts
node --import tsx --test scripts/review/qualifying.mts
python3 tests/validate-schemas.py
npm run build
npm run check:pages
npm run audit:assets
```

A complete build uses the offline source files to verify search identities. A deployment omits the Blender and research trees and still validates model version, vehicle, geometry, setup and coverage. The [graphics and audio instructions](../../scripts/review/README.md) cover native tests including the built worker and audio worklet. The [startup and solver measurements](../drive-3d.md#startup-size) report separate byte counts and CPU times.

For a published version, `python3 scripts/verify-deployment.py --dist dist` compares the public downloads, compressed lap resources, renderer files and compiled JavaScript against the active domain. The check also verifies that the retired dimension comparison page is unavailable.
