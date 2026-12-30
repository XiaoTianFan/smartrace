# Optimization benchmark summary

**102/102 validated combinations** across 17 tracks, 3 stock car models and both directions. Runs use `point-mass-2.0.0` with `quintic-collocation-2.1`.

The catalog was generated on 2026-12-30T20:00:37.763Z. Run `npm run summarize:optimized` to check completeness and regenerate this report.

## Model estimates (模型估算)

Simulated dry qualifying laps with a quasi-static vehicle model. The reference and searched line share the same car, road, direction and solver. The search finds a validated local solution. See the calibration report for separate comparisons with measured qualifying results.

Reference, global and final comparisons use the 1 m production grid. Denser validation uses 0.5 m. Track geometry, elevation and vehicle calibration limit physical accuracy.

## Overall result

The final setup improves 102 cases and 0 are tied within 0.0001 s. Mean saving is **10.839 s** per modeled lap. Mean relative improvement is **9.86%** and median relative improvement is **9.14%**.

Across the complete matrix, saved model time totals 1105.580 s, including 209.938 s from global setup selection and 895.642 s from the subsequent spatial and fine search. The ratio of summed time saved to summed reference time is 9.64%. The mean percentage above weights every combination equally.

## Per-car statistics

| Stock car | Cases | Improved | Mean saved (s) | Median saved (s) | Mean gain | Median gain | Gain range | Evaluations |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| GT · RWD | 34 | 34 | 10.779 | 11.141 | 9.53% | 9.12% | 6.71–16.71% | 2,362 |
| Cup · FWD | 34 | 34 | 12.312 | 12.678 | 8.89% | 8.60% | 5.90–15.91% | 2,359 |
| Formula · Aero | 34 | 34 | 9.426 | 9.864 | 11.14% | 11.30% | 6.86–16.80% | 2,406 |

## Search budgets and evaluations

The offline solver begins with minimum curvature. It then runs 510 nonlinear searches on a total of 87,510 control points and 175,020 dynamic stations across the catalog. These searches take 14,929 nonlinear iterations and 15,461 objective evaluations.

Measured side preferences inform 27 cases. The other 75 use predictions from the turn sequence. The catalog retains 50 separate fastest alternatives. [Calibration report](../pace/README.md).

The following counts include only full laps evaluated in the app physics engine. The joint stage tests the curvature seed and the five nonlinear solutions.

| Stage | Requested trial budget, summed | Actual evaluations |
|---|---:|---:|
| Global | 816 | 816 |
| Joint | 612 | 612 |
| Fine | 4,896 | 4,896 |
| Validation/reference | Outside search budgets | 803 |
| **Total** | — | **7,127** |

Requested budgets for global, spatial and fine search were 8 / 6 / 48 for 102 cases. The solver rejected 0 evaluations.

Searches ended with `scheduled-search-complete` for 102 cases. Summed worker duration was 3.010 h. Per-case durations include offline proposal generation and scoring. Workers run concurrently.

## Validation extrema

Every case passed the current station diagnostics, resolution gate and independent continuous-trajectory audit. The audit performed 4,941,750 trajectory evaluations, including repeated endpoints at adjacent segments.

| Metric | Worst value | Case |
|---|---:|---|
| Minimum body clearance (m) | 0.250514 | Yas Marina GP · 2021+ · Cup · FWD · reverse |
| Maximum station friction-circle usage | 1.000000 | Indianapolis F1 2000–07 · GT · RWD · reverse |
| Maximum continuous friction-circle usage (摩擦圆利用率) | 1.000000 | Indy Sport reference · Cup · FWD · reverse |
| Maximum station force violation (m/s²) | 0.000000 | Brands Hatch GP · Formula · Aero · forward |
| Maximum continuous force violation (m/s²) | 0.000013 | Circuit of the Americas · GT · RWD · forward |
| Maximum curvature-envelope leak (1/m) | 0.000000 | Brands Hatch GP · Formula · Aero · forward |
| Minimum forward-progress ratio | 0.783965 | Circuit of the Americas · GT · RWD · reverse |
| Maximum final/validation time difference (s) | 0.236358 | Yas Marina GP · GRID era · GT · RWD · forward |
| Minimum gain retained on validation grid (s) | 5.103793 | Mont-Tremblant GP · Formula · Aero · reverse |

## Complete combination matrix

Each row is one track × stock car × direction result. CW/CCW describes physical travel. Forward and reverse refer to the registered layout. Lap times include minutes, seconds and milliseconds. Savings are in seconds. “Final” includes the spatial and fine search.

| Track | Stock car | Direction | Default | Global | Final | Saved (s) | Gain | Validated lap | Evaluations |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Indy Sport reference | GT · RWD | forward · CCW | 1:45.740 | 1:43.283 | 1:34.795 | 10.945 | 10.35% | 1:34.664 | 69 |
| Indy Sport reference | GT · RWD | reverse · CW | 1:45.185 | 1:42.943 | 1:33.700 | 11.485 | 10.92% | 1:33.577 | 69 |
| Indy Sport reference | Cup · FWD | forward · CCW | 2:08.637 | 2:06.064 | 1:56.127 | 12.511 | 9.73% | 1:56.020 | 69 |
| Indy Sport reference | Cup · FWD | reverse · CW | 2:07.705 | 2:05.768 | 1:54.486 | 13.219 | 10.35% | 1:54.379 | 69 |
| Indy Sport reference | Formula · Aero | forward · CCW | 1:18.791 | 1:18.045 | 1:09.091 | 9.701 | 12.31% | 1:09.003 | 71 |
| Indy Sport reference | Formula · Aero | reverse · CW | 1:18.783 | 1:18.243 | 1:09.081 | 9.701 | 12.31% | 1:08.995 | 71 |
| Indy GP · 2008–13 | GT · RWD | forward · CW | 1:37.840 | 1:28.558 | 1:21.487 | 16.353 | 16.71% | 1:21.402 | 71 |
| Indy GP · 2008–13 | GT · RWD | reverse · CCW | 1:38.112 | 1:30.220 | 1:22.064 | 16.048 | 16.36% | 1:21.991 | 69 |
| Indy GP · 2008–13 | Cup · FWD | forward · CW | 1:59.176 | 1:48.945 | 1:40.214 | 18.962 | 15.91% | 1:40.158 | 69 |
| Indy GP · 2008–13 | Cup · FWD | reverse · CCW | 1:59.647 | 1:51.284 | 1:41.178 | 18.469 | 15.44% | 1:41.109 | 69 |
| Indy GP · 2008–13 | Formula · Aero | forward · CW | 1:12.211 | 1:07.704 | 1:00.754 | 11.457 | 15.87% | 1:00.702 | 71 |
| Indy GP · 2008–13 | Formula · Aero | reverse · CCW | 1:12.738 | 1:07.449 | 1:00.516 | 12.222 | 16.80% | 1:00.468 | 71 |
| Indy SCCA reference | GT · RWD | forward · CW | 1:40.517 | 1:32.653 | 1:26.915 | 13.603 | 13.53% | 1:26.825 | 69 |
| Indy SCCA reference | GT · RWD | reverse · CCW | 1:41.239 | 1:34.117 | 1:27.847 | 13.392 | 13.23% | 1:27.765 | 69 |
| Indy SCCA reference | Cup · FWD | forward · CW | 2:02.088 | 1:53.825 | 1:46.846 | 15.243 | 12.48% | 1:46.772 | 69 |
| Indy SCCA reference | Cup · FWD | reverse · CCW | 2:03.191 | 1:54.806 | 1:48.136 | 15.055 | 12.22% | 1:48.067 | 69 |
| Indy SCCA reference | Formula · Aero | forward · CW | 1:12.811 | 1:07.321 | 1:01.474 | 11.336 | 15.57% | 1:01.424 | 71 |
| Indy SCCA reference | Formula · Aero | reverse · CCW | 1:13.229 | 1:07.722 | 1:01.422 | 11.808 | 16.12% | 1:01.372 | 71 |
| Brands Hatch GP | GT · RWD | forward · CW | 1:31.017 | 1:29.384 | 1:23.163 | 7.854 | 8.63% | 1:23.065 | 69 |
| Brands Hatch GP | GT · RWD | reverse · CCW | 1:30.462 | 1:29.625 | 1:22.670 | 7.792 | 8.61% | 1:22.572 | 71 |
| Brands Hatch GP | Cup · FWD | forward · CW | 1:52.137 | 1:50.019 | 1:42.783 | 9.354 | 8.34% | 1:42.688 | 69 |
| Brands Hatch GP | Cup · FWD | reverse · CCW | 1:51.428 | 1:50.926 | 1:41.961 | 9.467 | 8.50% | 1:41.870 | 69 |
| Brands Hatch GP | Formula · Aero | forward · CW | 1:08.017 | 1:07.737 | 0:58.858 | 9.159 | 13.47% | 0:58.804 | 71 |
| Brands Hatch GP | Formula · Aero | reverse · CCW | 1:07.588 | 1:06.220 | 0:58.700 | 8.888 | 13.15% | 0:58.647 | 71 |
| Circuit of the Americas | GT · RWD | forward · CCW | 2:16.936 | 2:16.396 | 2:02.744 | 14.192 | 10.36% | 2:02.523 | 71 |
| Circuit of the Americas | GT · RWD | reverse · CW | 2:16.790 | 2:16.177 | 2:03.080 | 13.710 | 10.02% | 2:02.866 | 69 |
| Circuit of the Americas | Cup · FWD | forward · CCW | 2:46.935 | 2:46.361 | 2:31.053 | 15.882 | 9.51% | 2:30.838 | 69 |
| Circuit of the Americas | Cup · FWD | reverse · CW | 2:46.717 | 2:46.085 | 2:31.414 | 15.303 | 9.18% | 2:31.197 | 69 |
| Circuit of the Americas | Formula · Aero | forward · CCW | 1:43.887 | 1:43.302 | 1:30.933 | 12.954 | 12.47% | 1:30.765 | 71 |
| Circuit of the Americas | Formula · Aero | reverse · CW | 1:43.771 | 1:43.046 | 1:30.329 | 13.442 | 12.95% | 1:30.163 | 71 |
| Hockenheimring | GT · RWD | forward · CW | 1:47.930 | 1:45.468 | 1:35.598 | 12.332 | 11.43% | 1:35.456 | 71 |
| Hockenheimring | GT · RWD | reverse · CCW | 1:48.295 | 1:46.259 | 1:36.788 | 11.507 | 10.63% | 1:36.649 | 69 |
| Hockenheimring | Cup · FWD | forward · CW | 2:11.875 | 2:10.593 | 1:58.293 | 13.583 | 10.30% | 1:58.157 | 71 |
| Hockenheimring | Cup · FWD | reverse · CCW | 2:12.949 | 2:10.582 | 1:59.946 | 13.004 | 9.78% | 1:59.811 | 69 |
| Hockenheimring | Formula · Aero | forward · CW | 1:20.787 | 1:18.821 | 1:10.060 | 10.727 | 13.28% | 1:09.964 | 71 |
| Hockenheimring | Formula · Aero | reverse · CCW | 1:21.096 | 1:19.478 | 1:10.695 | 10.400 | 12.82% | 1:10.600 | 71 |
| Indianapolis F1 2000–07 | GT · RWD | forward · CW | 1:34.945 | 1:34.151 | 1:28.089 | 6.856 | 7.22% | 1:27.976 | 69 |
| Indianapolis F1 2000–07 | GT · RWD | reverse · CCW | 1:35.604 | 1:35.604 | 1:29.191 | 6.413 | 6.71% | 1:29.078 | 67 |
| Indianapolis F1 2000–07 | Cup · FWD | forward · CW | 1:56.703 | 1:55.419 | 1:48.064 | 8.639 | 7.40% | 1:47.962 | 69 |
| Indianapolis F1 2000–07 | Cup · FWD | reverse · CCW | 1:57.044 | 1:57.044 | 1:49.648 | 7.397 | 6.32% | 1:49.545 | 67 |
| Indianapolis F1 2000–07 | Formula · Aero | forward · CW | 1:12.975 | 1:12.975 | 1:06.755 | 6.220 | 8.52% | 1:06.675 | 69 |
| Indianapolis F1 2000–07 | Formula · Aero | reverse · CCW | 1:12.859 | 1:12.859 | 1:06.742 | 6.117 | 8.40% | 1:06.663 | 69 |
| Istanbul Park | GT · RWD | forward · CCW | 2:07.555 | 2:03.374 | 1:51.661 | 15.894 | 12.46% | 1:51.520 | 71 |
| Istanbul Park | GT · RWD | reverse · CW | 2:07.473 | 2:03.792 | 1:52.628 | 14.845 | 11.65% | 1:52.479 | 69 |
| Istanbul Park | Cup · FWD | forward · CCW | 2:36.851 | 2:31.787 | 2:18.263 | 18.588 | 11.85% | 2:18.137 | 71 |
| Istanbul Park | Cup · FWD | reverse · CW | 2:36.872 | 2:32.481 | 2:19.552 | 17.320 | 11.04% | 2:19.415 | 69 |
| Istanbul Park | Formula · Aero | forward · CCW | 1:35.604 | 1:32.812 | 1:22.482 | 13.122 | 13.73% | 1:22.395 | 71 |
| Istanbul Park | Formula · Aero | reverse · CW | 1:35.460 | 1:32.674 | 1:22.312 | 13.148 | 13.77% | 1:22.220 | 71 |
| Jarama GP | GT · RWD | forward · CW | 1:37.530 | 1:35.057 | 1:29.135 | 8.395 | 8.61% | 1:28.979 | 69 |
| Jarama GP | GT · RWD | reverse · CCW | 1:36.690 | 1:35.083 | 1:29.756 | 6.933 | 7.17% | 1:29.592 | 69 |
| Jarama GP | Cup · FWD | forward · CW | 1:58.492 | 1:56.269 | 1:49.537 | 8.955 | 7.56% | 1:49.410 | 69 |
| Jarama GP | Cup · FWD | reverse · CCW | 1:57.702 | 1:56.423 | 1:50.760 | 6.942 | 5.90% | 1:50.612 | 69 |
| Jarama GP | Formula · Aero | forward · CW | 1:14.142 | 1:11.598 | 1:07.089 | 7.053 | 9.51% | 1:06.976 | 71 |
| Jarama GP | Formula · Aero | reverse · CCW | 1:13.064 | 1:11.355 | 1:07.289 | 5.774 | 7.90% | 1:07.174 | 71 |
| Mont-Tremblant GP | GT · RWD | forward · CW | 1:33.044 | 1:32.900 | 1:26.782 | 6.263 | 6.73% | 1:26.678 | 69 |
| Mont-Tremblant GP | GT · RWD | reverse · CCW | 1:34.119 | 1:33.756 | 1:27.006 | 7.113 | 7.56% | 1:26.905 | 69 |
| Mont-Tremblant GP | Cup · FWD | forward · CW | 1:54.872 | 1:54.283 | 1:47.952 | 6.920 | 6.02% | 1:47.855 | 69 |
| Mont-Tremblant GP | Cup · FWD | reverse · CCW | 1:56.011 | 1:55.419 | 1:47.911 | 8.100 | 6.98% | 1:47.819 | 71 |
| Mont-Tremblant GP | Formula · Aero | forward · CW | 1:08.955 | 1:07.941 | 1:03.674 | 5.281 | 7.66% | 1:03.611 | 71 |
| Mont-Tremblant GP | Formula · Aero | reverse · CCW | 1:08.486 | 1:07.947 | 1:03.341 | 5.145 | 7.51% | 1:03.278 | 71 |
| Algarve GP | GT · RWD | forward · CW | 1:48.825 | 1:48.461 | 1:41.068 | 7.757 | 7.13% | 1:40.899 | 69 |
| Algarve GP | GT · RWD | reverse · CCW | 1:49.562 | 1:49.500 | 1:41.763 | 7.799 | 7.12% | 1:41.593 | 69 |
| Algarve GP | Cup · FWD | forward · CW | 2:13.408 | 2:13.141 | 2:05.160 | 8.248 | 6.18% | 2:05.002 | 71 |
| Algarve GP | Cup · FWD | reverse · CCW | 2:14.610 | 2:14.296 | 2:06.037 | 8.574 | 6.37% | 2:05.872 | 69 |
| Algarve GP | Formula · Aero | forward · CW | 1:21.677 | 1:21.414 | 1:15.646 | 6.031 | 7.38% | 1:15.528 | 71 |
| Algarve GP | Formula · Aero | reverse · CCW | 1:21.587 | 1:21.482 | 1:15.521 | 6.066 | 7.43% | 1:15.406 | 71 |
| Red Bull Ring GP | GT · RWD | forward · CW | 1:35.237 | 1:33.570 | 1:28.263 | 6.974 | 7.32% | 1:28.148 | 71 |
| Red Bull Ring GP | GT · RWD | reverse · CCW | 1:35.284 | 1:33.378 | 1:27.947 | 7.337 | 7.70% | 1:27.825 | 69 |
| Red Bull Ring GP | Cup · FWD | forward · CW | 1:57.661 | 1:55.830 | 1:49.813 | 7.848 | 6.67% | 1:49.693 | 71 |
| Red Bull Ring GP | Cup · FWD | reverse · CCW | 1:57.771 | 1:55.557 | 1:49.021 | 8.750 | 7.43% | 1:48.901 | 69 |
| Red Bull Ring GP | Formula · Aero | forward · CW | 1:10.574 | 1:09.675 | 1:04.251 | 6.323 | 8.96% | 1:04.172 | 71 |
| Red Bull Ring GP | Formula · Aero | reverse · CCW | 1:10.430 | 1:09.641 | 1:04.154 | 6.276 | 8.91% | 1:04.076 | 69 |
| Sepang International Circuit | GT · RWD | forward · CW | 2:10.952 | 2:09.406 | 1:59.926 | 11.027 | 8.42% | 1:59.750 | 69 |
| Sepang International Circuit | GT · RWD | reverse · CCW | 2:11.320 | 2:09.916 | 2:00.322 | 10.999 | 8.38% | 2:00.133 | 69 |
| Sepang International Circuit | Cup · FWD | forward · CW | 2:40.293 | 2:38.629 | 2:28.001 | 12.292 | 7.67% | 2:27.839 | 69 |
| Sepang International Circuit | Cup · FWD | reverse · CCW | 2:40.858 | 2:39.306 | 2:28.584 | 12.274 | 7.63% | 2:28.413 | 69 |
| Sepang International Circuit | Formula · Aero | forward · CW | 1:37.853 | 1:37.404 | 1:28.050 | 9.803 | 10.02% | 1:27.931 | 71 |
| Sepang International Circuit | Formula · Aero | reverse · CCW | 1:38.496 | 1:37.656 | 1:28.215 | 10.281 | 10.44% | 1:28.092 | 71 |
| Silverstone GP | GT · RWD | forward · CW | 2:09.206 | 2:07.594 | 1:57.386 | 11.820 | 9.15% | 1:57.261 | 69 |
| Silverstone GP | GT · RWD | reverse · CCW | 2:09.682 | 2:08.025 | 1:57.843 | 11.839 | 9.13% | 1:57.730 | 69 |
| Silverstone GP | Cup · FWD | forward · CW | 2:39.496 | 2:37.269 | 2:25.605 | 13.891 | 8.71% | 2:25.489 | 69 |
| Silverstone GP | Cup · FWD | reverse · CCW | 2:39.782 | 2:37.636 | 2:25.844 | 13.938 | 8.72% | 2:25.735 | 69 |
| Silverstone GP | Formula · Aero | forward · CW | 1:35.943 | 1:33.867 | 1:25.305 | 10.638 | 11.09% | 1:25.231 | 71 |
| Silverstone GP | Formula · Aero | reverse · CCW | 1:36.285 | 1:34.210 | 1:24.774 | 11.512 | 11.96% | 1:24.706 | 71 |
| Spa-Francorchamps GP | GT · RWD | forward · CW | 2:25.472 | 2:24.258 | 2:15.478 | 9.995 | 6.87% | 2:15.321 | 71 |
| Spa-Francorchamps GP | GT · RWD | reverse · CCW | 2:25.691 | 2:24.591 | 2:15.721 | 9.971 | 6.84% | 2:15.580 | 69 |
| Spa-Francorchamps GP | Cup · FWD | forward · CW | 2:59.783 | 2:59.653 | 2:48.518 | 11.265 | 6.27% | 2:48.368 | 71 |
| Spa-Francorchamps GP | Cup · FWD | reverse · CCW | 3:00.680 | 2:59.184 | 2:48.646 | 12.035 | 6.66% | 2:48.514 | 69 |
| Spa-Francorchamps GP | Formula · Aero | forward · CW | 1:49.492 | 1:49.171 | 1:41.975 | 7.516 | 6.86% | 1:41.874 | 71 |
| Spa-Francorchamps GP | Formula · Aero | reverse · CCW | 1:49.003 | 1:49.003 | 1:41.472 | 7.531 | 6.91% | 1:41.369 | 69 |
| Yas Marina GP · 2021+ | GT · RWD | forward · CCW | 2:03.355 | 2:00.881 | 1:51.548 | 11.806 | 9.57% | 1:51.390 | 71 |
| Yas Marina GP · 2021+ | GT · RWD | reverse · CW | 2:03.471 | 2:01.695 | 1:52.217 | 11.255 | 9.12% | 1:52.061 | 69 |
| Yas Marina GP · 2021+ | Cup · FWD | forward · CCW | 2:31.384 | 2:29.067 | 2:17.743 | 13.640 | 9.01% | 2:17.591 | 71 |
| Yas Marina GP · 2021+ | Cup · FWD | reverse · CW | 2:31.710 | 2:31.710 | 2:18.865 | 12.845 | 8.47% | 2:18.722 | 68 |
| Yas Marina GP · 2021+ | Formula · Aero | forward · CCW | 1:32.470 | 1:30.961 | 1:22.064 | 10.406 | 11.25% | 1:21.952 | 71 |
| Yas Marina GP · 2021+ | Formula · Aero | reverse · CW | 1:32.128 | 1:30.931 | 1:22.203 | 9.925 | 10.77% | 1:22.098 | 71 |
| Yas Marina GP · GRID era | GT · RWD | forward · CCW | 2:19.606 | 2:18.647 | 2:06.830 | 12.775 | 9.15% | 2:06.594 | 71 |
| Yas Marina GP · GRID era | GT · RWD | reverse · CW | 2:20.614 | 2:19.598 | 2:07.416 | 13.198 | 9.39% | 2:07.192 | 69 |
| Yas Marina GP · GRID era | Cup · FWD | forward · CCW | 2:50.423 | 2:49.285 | 2:35.564 | 14.858 | 8.72% | 2:35.347 | 71 |
| Yas Marina GP · GRID era | Cup · FWD | reverse · CW | 2:51.660 | 2:50.588 | 2:36.416 | 15.244 | 8.88% | 2:36.206 | 69 |
| Yas Marina GP · GRID era | Formula · Aero | forward · CCW | 1:47.723 | 1:46.881 | 1:35.507 | 12.216 | 11.34% | 1:35.334 | 71 |
| Yas Marina GP · GRID era | Formula · Aero | reverse · CW | 1:47.813 | 1:47.244 | 1:35.502 | 12.311 | 11.42% | 1:35.336 | 71 |

## Track identity

| ID | Full registered layout name | Length (m) | Forward direction |
|---|---|---:|---|
| `indy-sport-historic` | Indianapolis Motor Speedway — Historic Sport / Motorcycle Road Course (2008–2013) | 4218 | CCW |
| `indy-gp-historic` | Indianapolis Motor Speedway — Grand Prix Road Course (2008–2013) | 4078 | CW |
| `indy-scca-runoffs` | Indianapolis Motor Speedway — SCCA Runoffs Road Course | 4171 | CW |
| `brands-hatch-gp` | Brands Hatch — Grand Prix Circuit | 3916 | CW |
| `cota-gp` | Circuit of the Americas — Grand Prix Circuit | 5513 | CCW |
| `hockenheim-gp` | Hockenheimring Baden-Württemberg — Grand Prix Circuit | 4574 | CW |
| `indy-f1-2000` | Indianapolis Motor Speedway — Formula 1 Grand Prix Circuit (2000–2007) | 4192 | CW |
| `istanbul-gp` | Istanbul Park — Grand Prix Circuit | 5338 | CCW |
| `jarama-gp` | Circuito de Madrid Jarama-RACE — Full Grand Prix Circuit (1990–present) | 3850 | CW |
| `mont-tremblant-gp` | Circuit Mont-Tremblant — Grand Prix Full Circuit | 4260 | CW |
| `portimao-gp` | Autódromo Internacional do Algarve — Formula 1 Grand Prix Circuit (2020–2021) | 4653 | CW |
| `red-bull-ring-gp` | Red Bull Ring — Grand Prix Circuit | 4326 | CW |
| `sepang-gp` | Sepang International Circuit — Grand Prix Circuit | 5543 | CW |
| `silverstone-gp` | Silverstone Circuit — Grand Prix Circuit | 5891 | CW |
| `spa-francorchamps-gp` | Circuit de Spa-Francorchamps — Grand Prix Circuit | 7004 | CW |
| `yas-marina-gp` | Yas Marina Circuit — Grand Prix Circuit (2021–present) | 5281 | CCW |
| `yas-marina-gp-2009` | Yas Marina Circuit — Historic Grand Prix Circuit (2009–2020, GRID era) | 5554 | CCW |

## Reproduction

The summary reads `src/data/optimized-setups.json` and the live track/car registries. It verifies exact combination coverage, matching content fingerprints, model/optimizer versions, full requested budgets, pass flags and existing numerical publication limits before creating either output. It does not run simulations or modify search results.

The compact aggregate and complete case matrix are available at `public/optimization/summary.json`. The source catalog and detailed case reports retain the saved parameter sets and search history.
