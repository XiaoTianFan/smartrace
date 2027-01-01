# Optimization benchmark summary

**222/222 validated combinations** across 37 tracks, 3 stock car models and both directions. Runs use `point-mass-2.0.0` with `quintic-collocation-2.1`.

The catalog was generated on 2027-01-01T10:10:32.802Z. Run `npm run summarize:optimized` to check completeness and regenerate this report.

## Model estimates (模型估算)

Simulated dry qualifying laps with a quasi-static vehicle model. The reference and searched line share the same car, road, direction and solver. The search finds a validated local solution. See the calibration report for separate comparisons with measured qualifying results.

Reference, global and final comparisons use the 1 m production grid. Denser validation uses 0.5 m. Track geometry, elevation and vehicle calibration limit physical accuracy.

## Overall result

The final setup improves 222 cases and 0 are tied within 0.0001 s. Mean saving is **10.403 s** per modeled lap. Mean relative improvement is **9.24%** and median relative improvement is **8.84%**.

Across the complete matrix, saved model time totals 2309.571 s, including 241.567 s from global setup selection and 2068.004 s from the subsequent spatial and fine search. The ratio of summed time saved to summed reference time is 9.07%. The mean percentage above weights every combination equally.

## Per-car statistics

| Stock car | Cases | Improved | Mean saved (s) | Median saved (s) | Mean gain | Median gain | Gain range | Evaluations |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| GT · RWD | 74 | 74 | 10.282 | 10.288 | 8.93% | 8.62% | 4.94–16.71% | 5,139 |
| Cup · FWD | 74 | 74 | 11.755 | 11.849 | 8.33% | 8.26% | 4.30–15.91% | 5,121 |
| Formula · Aero | 74 | 74 | 9.173 | 9.274 | 10.45% | 10.46% | 5.92–16.80% | 5,209 |

## Search budgets and evaluations

The offline solver begins with minimum curvature. It then runs 1,110 nonlinear searches on a total of 195,678 control points and 391,356 dynamic stations across the catalog. These searches take 31,995 nonlinear iterations and 33,153 objective evaluations.

Measured side preferences inform 87 cases. The other 135 use predictions from the turn sequence. The catalog retains 127 separate fastest alternatives. [Calibration report](../pace/README.md).

The following counts include only full laps evaluated in the app physics engine. The joint stage tests the curvature seed and the five nonlinear solutions.

| Stage | Requested trial budget, summed | Actual evaluations |
|---|---:|---:|
| Global | 1,776 | 1,776 |
| Joint | 1,332 | 1,332 |
| Fine | 10,656 | 10,656 |
| Validation/reference | Outside search budgets | 1,705 |
| **Total** | — | **15,469** |

Requested budgets for global, spatial and fine search were 8 / 6 / 48 for 222 cases. The solver rejected 0 evaluations.

Searches ended with `scheduled-search-complete` for 222 cases. Summed worker duration was 10.340 h. Per-case durations include offline proposal generation and scoring. Workers run concurrently.

## Validation extrema

Every case passed the current station diagnostics, resolution gate and independent continuous-trajectory audit. The audit performed 11,050,230 trajectory evaluations, including repeated endpoints at adjacent segments.

| Metric | Worst value | Case |
|---|---:|---|
| Minimum body clearance (m) | 0.250117 | Monaco · Formula · Aero · forward |
| Maximum station friction-circle usage | 1.000000 | Indianapolis F1 2000–07 · GT · RWD · reverse |
| Maximum continuous friction-circle usage (摩擦圆利用率) | 1.000000 | Indy Sport reference · Cup · FWD · reverse |
| Maximum station force violation (m/s²) | 0.000000 | Albert Park · Formula · Aero · forward |
| Maximum continuous force violation (m/s²) | 0.000013 | Circuit of the Americas · GT · RWD · forward |
| Maximum curvature-envelope leak (1/m) | 0.000000 | Albert Park · Formula · Aero · forward |
| Minimum forward-progress ratio | 0.721547 | Sakhir · Cup · FWD · forward |
| Maximum final/validation time difference (s) | 0.269696 | Monaco · Cup · FWD · forward |
| Minimum gain retained on validation grid (s) | 4.954200 | Interlagos · Formula · Aero · forward |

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
| Albert Park | GT · RWD | forward · CW | 1:54.898 | 1:54.702 | 1:43.264 | 11.634 | 10.13% | 1:43.149 | 71 |
| Albert Park | GT · RWD | reverse · CCW | 1:55.973 | 1:55.973 | 1:44.819 | 11.153 | 9.62% | 1:44.696 | 67 |
| Albert Park | Cup · FWD | forward · CW | 2:21.173 | 2:21.173 | 2:07.492 | 13.681 | 9.69% | 2:07.380 | 67 |
| Albert Park | Cup · FWD | reverse · CCW | 2:23.389 | 2:23.389 | 2:10.003 | 13.386 | 9.34% | 2:09.887 | 67 |
| Albert Park | Formula · Aero | forward · CW | 1:27.120 | 1:27.120 | 1:16.173 | 10.948 | 12.57% | 1:16.092 | 69 |
| Albert Park | Formula · Aero | reverse · CCW | 1:28.598 | 1:28.598 | 1:17.605 | 10.994 | 12.41% | 1:17.527 | 69 |
| Shanghai | GT · RWD | forward · CW | 2:07.134 | 2:07.134 | 1:57.285 | 9.849 | 7.75% | 1:57.094 | 69 |
| Shanghai | GT · RWD | reverse · CCW | 2:07.829 | 2:07.829 | 1:58.313 | 9.516 | 7.44% | 1:58.132 | 67 |
| Shanghai | Cup · FWD | forward · CW | 2:35.522 | 2:35.522 | 2:24.292 | 11.229 | 7.22% | 2:24.111 | 69 |
| Shanghai | Cup · FWD | reverse · CCW | 2:35.967 | 2:35.967 | 2:25.660 | 10.307 | 6.61% | 2:25.483 | 67 |
| Shanghai | Formula · Aero | forward · CW | 1:39.818 | 1:39.818 | 1:31.694 | 8.124 | 8.14% | 1:31.538 | 69 |
| Shanghai | Formula · Aero | reverse · CCW | 1:39.789 | 1:39.789 | 1:31.321 | 8.467 | 8.49% | 1:31.172 | 69 |
| Suzuka | GT · RWD | forward · CW | 2:04.695 | 2:04.101 | 1:55.974 | 8.720 | 6.99% | 1:55.833 | 71 |
| Suzuka | GT · RWD | reverse · CCW | 2:04.523 | 2:04.335 | 1:55.795 | 8.728 | 7.01% | 1:55.658 | 69 |
| Suzuka | Cup · FWD | forward · CW | 2:33.210 | 2:32.596 | 2:23.752 | 9.457 | 6.17% | 2:23.615 | 71 |
| Suzuka | Cup · FWD | reverse · CCW | 2:33.144 | 2:33.144 | 2:23.600 | 9.543 | 6.23% | 2:23.462 | 67 |
| Suzuka | Formula · Aero | forward · CW | 1:35.151 | 1:34.850 | 1:27.827 | 7.324 | 7.70% | 1:27.720 | 71 |
| Suzuka | Formula · Aero | reverse · CCW | 1:34.395 | 1:34.395 | 1:27.196 | 7.199 | 7.63% | 1:27.093 | 69 |
| Sakhir | GT · RWD | forward · CW | 2:03.606 | 2:02.069 | 1:53.462 | 10.144 | 8.21% | 1:53.276 | 69 |
| Sakhir | GT · RWD | reverse · CCW | 2:04.214 | 2:04.214 | 1:54.111 | 10.103 | 8.13% | 1:53.927 | 68 |
| Sakhir | Cup · FWD | forward · CW | 2:31.632 | 2:31.632 | 2:20.851 | 10.782 | 7.11% | 2:20.670 | 70 |
| Sakhir | Cup · FWD | reverse · CCW | 2:33.169 | 2:33.169 | 2:21.701 | 11.468 | 7.49% | 2:21.529 | 67 |
| Sakhir | Formula · Aero | forward · CW | 1:37.347 | 1:37.347 | 1:28.553 | 8.794 | 9.03% | 1:28.406 | 69 |
| Sakhir | Formula · Aero | reverse · CCW | 1:37.518 | 1:37.518 | 1:28.272 | 9.245 | 9.48% | 1:28.131 | 69 |
| Jeddah | GT · RWD | forward · CCW | 2:10.034 | 2:09.697 | 1:56.386 | 13.648 | 10.50% | 1:56.266 | 71 |
| Jeddah | GT · RWD | reverse · CW | 2:11.764 | 2:11.764 | 1:57.680 | 14.085 | 10.69% | 1:57.547 | 67 |
| Jeddah | Cup · FWD | forward · CCW | 2:40.225 | 2:39.932 | 2:24.570 | 15.655 | 9.77% | 2:24.444 | 71 |
| Jeddah | Cup · FWD | reverse · CW | 2:42.677 | 2:42.677 | 2:26.500 | 16.177 | 9.94% | 2:26.372 | 67 |
| Jeddah | Formula · Aero | forward · CCW | 1:38.490 | 1:38.098 | 1:27.412 | 11.078 | 11.25% | 1:27.318 | 71 |
| Jeddah | Formula · Aero | reverse · CW | 1:38.654 | 1:38.654 | 1:28.074 | 10.580 | 10.72% | 1:27.981 | 69 |
| Miami | GT · RWD | forward · CCW | 2:01.130 | 2:00.557 | 1:51.780 | 9.350 | 7.72% | 1:51.609 | 71 |
| Miami | GT · RWD | reverse · CW | 2:02.596 | 2:02.503 | 1:52.655 | 9.941 | 8.11% | 1:52.484 | 71 |
| Miami | Cup · FWD | forward · CCW | 2:28.465 | 2:27.066 | 2:17.917 | 10.548 | 7.10% | 2:17.755 | 71 |
| Miami | Cup · FWD | reverse · CW | 2:30.385 | 2:30.309 | 2:19.040 | 11.345 | 7.54% | 2:18.877 | 71 |
| Miami | Formula · Aero | forward · CCW | 1:34.026 | 1:33.044 | 1:26.891 | 7.135 | 7.59% | 1:26.747 | 71 |
| Miami | Formula · Aero | reverse · CW | 1:34.376 | 1:34.376 | 1:27.023 | 7.353 | 7.79% | 1:26.890 | 69 |
| Imola | GT · RWD | forward · CCW | 1:51.466 | 1:50.364 | 1:40.847 | 10.619 | 9.53% | 1:40.706 | 71 |
| Imola | GT · RWD | reverse · CW | 1:51.698 | 1:50.708 | 1:40.692 | 11.006 | 9.85% | 1:40.549 | 69 |
| Imola | Cup · FWD | forward · CCW | 2:16.943 | 2:16.560 | 2:05.369 | 11.574 | 8.45% | 2:05.226 | 71 |
| Imola | Cup · FWD | reverse · CW | 2:18.038 | 2:16.769 | 2:05.014 | 13.024 | 9.43% | 2:04.876 | 69 |
| Imola | Formula · Aero | forward · CCW | 1:24.974 | 1:24.034 | 1:15.672 | 9.303 | 10.95% | 1:15.565 | 71 |
| Imola | Formula · Aero | reverse · CW | 1:24.412 | 1:23.636 | 1:15.659 | 8.753 | 10.37% | 1:15.558 | 71 |
| Monaco | GT · RWD | forward · CW | 1:41.679 | 1:40.920 | 1:29.714 | 11.964 | 11.77% | 1:29.445 | 71 |
| Monaco | GT · RWD | reverse · CCW | 1:41.829 | 1:41.766 | 1:29.103 | 12.726 | 12.50% | 1:28.846 | 69 |
| Monaco | Cup · FWD | forward · CW | 2:02.384 | 2:02.384 | 1:49.025 | 13.359 | 10.92% | 1:48.755 | 69 |
| Monaco | Cup · FWD | reverse · CCW | 2:02.249 | 2:02.055 | 1:48.019 | 14.231 | 11.64% | 1:47.790 | 71 |
| Monaco | Formula · Aero | forward · CW | 1:22.293 | 1:22.039 | 1:10.048 | 12.245 | 14.88% | 1:09.825 | 72 |
| Monaco | Formula · Aero | reverse · CCW | 1:22.329 | 1:22.153 | 1:09.947 | 12.382 | 15.04% | 1:09.730 | 71 |
| Barcelona | GT · RWD | forward · CW | 1:41.928 | 1:41.888 | 1:36.727 | 5.201 | 5.10% | 1:36.602 | 71 |
| Barcelona | GT · RWD | reverse · CCW | 1:43.681 | 1:43.681 | 1:38.429 | 5.252 | 5.07% | 1:38.303 | 67 |
| Barcelona | Cup · FWD | forward · CW | 2:04.651 | 2:04.651 | 1:58.994 | 5.657 | 4.54% | 1:58.882 | 69 |
| Barcelona | Cup · FWD | reverse · CCW | 2:07.998 | 2:07.998 | 2:01.592 | 6.405 | 5.00% | 2:01.475 | 67 |
| Barcelona | Formula · Aero | forward · CW | 1:16.387 | 1:16.387 | 1:11.071 | 5.316 | 6.96% | 1:10.990 | 69 |
| Barcelona | Formula · Aero | reverse · CCW | 1:17.475 | 1:17.475 | 1:11.594 | 5.881 | 7.59% | 1:11.513 | 69 |
| Montréal | GT · RWD | forward · CW | 1:39.903 | 1:39.423 | 1:32.590 | 7.312 | 7.32% | 1:32.430 | 71 |
| Montréal | GT · RWD | reverse · CCW | 1:41.349 | 1:40.694 | 1:33.249 | 8.100 | 7.99% | 1:33.091 | 69 |
| Montréal | Cup · FWD | forward · CW | 2:03.334 | 2:02.819 | 1:54.680 | 8.655 | 7.02% | 1:54.521 | 71 |
| Montréal | Cup · FWD | reverse · CCW | 2:05.011 | 2:04.213 | 1:55.487 | 9.524 | 7.62% | 1:55.331 | 69 |
| Montréal | Formula · Aero | forward · CW | 1:18.720 | 1:18.409 | 1:11.867 | 6.853 | 8.71% | 1:11.749 | 71 |
| Montréal | Formula · Aero | reverse · CCW | 1:19.008 | 1:18.532 | 1:11.822 | 7.187 | 9.10% | 1:11.710 | 71 |
| Hungaroring | GT · RWD | forward · CW | 1:47.307 | 1:47.307 | 1:41.305 | 6.002 | 5.59% | 1:41.145 | 67 |
| Hungaroring | GT · RWD | reverse · CCW | 1:48.142 | 1:47.560 | 1:42.112 | 6.030 | 5.58% | 1:41.949 | 69 |
| Hungaroring | Cup · FWD | forward · CW | 2:10.880 | 2:10.880 | 2:03.733 | 7.146 | 5.46% | 2:03.585 | 69 |
| Hungaroring | Cup · FWD | reverse · CCW | 2:12.212 | 2:11.468 | 2:05.035 | 7.177 | 5.43% | 2:04.885 | 69 |
| Hungaroring | Formula · Aero | forward · CW | 1:21.817 | 1:21.794 | 1:15.299 | 6.518 | 7.97% | 1:15.184 | 71 |
| Hungaroring | Formula · Aero | reverse · CCW | 1:22.313 | 1:21.868 | 1:15.722 | 6.590 | 8.01% | 1:15.606 | 69 |
| Zandvoort | GT · RWD | forward · CW | 1:39.380 | 1:39.380 | 1:30.151 | 9.229 | 9.29% | 1:29.978 | 69 |
| Zandvoort | GT · RWD | reverse · CCW | 1:40.388 | 1:40.388 | 1:29.627 | 10.761 | 10.72% | 1:29.447 | 71 |
| Zandvoort | Cup · FWD | forward · CW | 2:01.875 | 2:01.875 | 1:51.568 | 10.307 | 8.46% | 1:51.412 | 69 |
| Zandvoort | Cup · FWD | reverse · CCW | 2:02.846 | 2:02.846 | 1:50.726 | 12.120 | 9.87% | 1:50.558 | 69 |
| Zandvoort | Formula · Aero | forward · CW | 1:16.563 | 1:16.563 | 1:08.535 | 8.028 | 10.49% | 1:08.406 | 69 |
| Zandvoort | Formula · Aero | reverse · CCW | 1:17.887 | 1:17.887 | 1:08.390 | 9.497 | 12.19% | 1:08.257 | 70 |
| Monza | GT · RWD | forward · CW | 1:53.459 | 1:52.339 | 1:45.812 | 7.647 | 6.74% | 1:45.694 | 71 |
| Monza | GT · RWD | reverse · CCW | 1:54.166 | 1:54.166 | 1:46.774 | 7.392 | 6.47% | 1:46.657 | 68 |
| Monza | Cup · FWD | forward · CW | 2:20.684 | 2:19.481 | 2:11.759 | 8.925 | 6.34% | 2:11.644 | 69 |
| Monza | Cup · FWD | reverse · CCW | 2:22.480 | 2:22.420 | 2:13.078 | 9.402 | 6.60% | 2:12.954 | 70 |
| Monza | Formula · Aero | forward · CW | 1:27.362 | 1:26.212 | 1:19.824 | 7.538 | 8.63% | 1:19.737 | 71 |
| Monza | Formula · Aero | reverse · CCW | 1:26.481 | 1:25.822 | 1:19.084 | 7.398 | 8.55% | 1:18.996 | 71 |
| Madrid | GT · RWD | forward · CW | 2:10.831 | 2:10.607 | 1:56.788 | 14.043 | 10.73% | 1:56.597 | 71 |
| Madrid | GT · RWD | reverse · CCW | 2:12.473 | 2:12.136 | 1:58.366 | 14.107 | 10.65% | 1:58.175 | 69 |
| Madrid | Cup · FWD | forward · CW | 2:39.173 | 2:38.925 | 2:23.098 | 16.075 | 10.10% | 2:22.903 | 71 |
| Madrid | Cup · FWD | reverse · CCW | 2:41.558 | 2:41.267 | 2:25.280 | 16.277 | 10.08% | 2:25.097 | 69 |
| Madrid | Formula · Aero | forward · CW | 1:42.055 | 1:41.895 | 1:28.409 | 13.647 | 13.37% | 1:28.249 | 71 |
| Madrid | Formula · Aero | reverse · CCW | 1:42.949 | 1:42.701 | 1:28.925 | 14.024 | 13.62% | 1:28.768 | 69 |
| Baku | GT · RWD | forward · CCW | 2:23.095 | 2:23.095 | 2:07.608 | 15.487 | 10.82% | 2:07.388 | 70 |
| Baku | GT · RWD | reverse · CW | 2:23.836 | 2:23.836 | 2:08.232 | 15.603 | 10.85% | 2:08.017 | 71 |
| Baku | Cup · FWD | forward · CCW | 2:55.201 | 2:55.101 | 2:38.014 | 17.188 | 9.81% | 2:37.813 | 71 |
| Baku | Cup · FWD | reverse · CW | 2:56.475 | 2:56.475 | 2:38.677 | 17.798 | 10.09% | 2:38.470 | 69 |
| Baku | Formula · Aero | forward · CCW | 1:54.597 | 1:54.597 | 1:41.326 | 13.272 | 11.58% | 1:41.146 | 70 |
| Baku | Formula · Aero | reverse · CW | 1:54.833 | 1:54.833 | 1:40.648 | 14.185 | 12.35% | 1:40.463 | 71 |
| Singapore | GT · RWD | forward · CCW | 2:04.643 | 2:04.643 | 1:54.883 | 9.760 | 7.83% | 1:54.651 | 69 |
| Singapore | GT · RWD | reverse · CW | 2:05.855 | 2:05.634 | 1:55.438 | 10.417 | 8.28% | 1:55.218 | 69 |
| Singapore | Cup · FWD | forward · CCW | 2:32.655 | 2:32.655 | 2:20.992 | 11.663 | 7.64% | 2:20.778 | 69 |
| Singapore | Cup · FWD | reverse · CW | 2:34.206 | 2:34.017 | 2:21.606 | 12.599 | 8.17% | 2:21.395 | 69 |
| Singapore | Formula · Aero | forward · CCW | 1:40.426 | 1:40.426 | 1:29.215 | 11.211 | 11.16% | 1:29.031 | 69 |
| Singapore | Formula · Aero | reverse · CW | 1:41.208 | 1:41.157 | 1:29.965 | 11.244 | 11.11% | 1:29.786 | 71 |
| Mexico City | GT · RWD | forward · CW | 1:44.706 | 1:44.706 | 1:34.545 | 10.161 | 9.70% | 1:34.364 | 69 |
| Mexico City | GT · RWD | reverse · CCW | 1:45.871 | 1:45.767 | 1:35.457 | 10.414 | 9.84% | 1:35.273 | 69 |
| Mexico City | Cup · FWD | forward · CW | 2:07.021 | 2:07.021 | 1:55.403 | 11.618 | 9.15% | 1:55.242 | 69 |
| Mexico City | Cup · FWD | reverse · CCW | 2:08.968 | 2:08.519 | 1:56.595 | 12.374 | 9.59% | 1:56.420 | 69 |
| Mexico City | Formula · Aero | forward · CW | 1:25.405 | 1:25.206 | 1:15.020 | 10.384 | 12.16% | 1:14.866 | 71 |
| Mexico City | Formula · Aero | reverse · CCW | 1:26.031 | 1:25.629 | 1:15.060 | 10.971 | 12.75% | 1:14.904 | 69 |
| Interlagos | GT · RWD | forward · CCW | 1:34.030 | 1:32.993 | 1:27.788 | 6.241 | 6.64% | 1:27.638 | 71 |
| Interlagos | GT · RWD | reverse · CW | 1:34.995 | 1:34.995 | 1:28.354 | 6.641 | 6.99% | 1:28.208 | 69 |
| Interlagos | Cup · FWD | forward · CCW | 1:55.391 | 1:54.238 | 1:48.522 | 6.869 | 5.95% | 1:48.373 | 71 |
| Interlagos | Cup · FWD | reverse · CW | 1:56.936 | 1:56.936 | 1:48.935 | 8.002 | 6.84% | 1:48.795 | 67 |
| Interlagos | Formula · Aero | forward · CCW | 1:13.981 | 1:13.556 | 1:08.973 | 5.007 | 6.77% | 1:08.852 | 71 |
| Interlagos | Formula · Aero | reverse · CW | 1:14.383 | 1:14.383 | 1:08.983 | 5.399 | 7.26% | 1:08.869 | 69 |
| Las Vegas | GT · RWD | forward · CCW | 2:07.927 | 2:07.785 | 1:55.785 | 12.142 | 9.49% | 1:55.653 | 71 |
| Las Vegas | GT · RWD | reverse · CW | 2:08.152 | 2:07.500 | 1:56.782 | 11.370 | 8.87% | 1:56.637 | 69 |
| Las Vegas | Cup · FWD | forward · CCW | 2:38.387 | 2:38.134 | 2:24.435 | 13.952 | 8.81% | 2:24.307 | 71 |
| Las Vegas | Cup · FWD | reverse · CW | 2:38.363 | 2:38.363 | 2:25.942 | 12.422 | 7.84% | 2:25.803 | 67 |
| Las Vegas | Formula · Aero | forward · CCW | 1:39.487 | 1:39.306 | 1:31.296 | 8.192 | 8.23% | 1:31.185 | 71 |
| Las Vegas | Formula · Aero | reverse · CW | 1:39.775 | 1:39.184 | 1:30.278 | 9.497 | 9.52% | 1:30.163 | 71 |
| Lusail | GT · RWD | forward · CW | 1:58.485 | 1:58.485 | 1:52.636 | 5.848 | 4.94% | 1:52.508 | 69 |
| Lusail | GT · RWD | reverse · CCW | 1:58.299 | 1:58.299 | 1:52.250 | 6.049 | 5.11% | 1:52.124 | 67 |
| Lusail | Cup · FWD | forward · CW | 2:25.290 | 2:25.290 | 2:19.046 | 6.244 | 4.30% | 2:18.931 | 67 |
| Lusail | Cup · FWD | reverse · CCW | 2:25.567 | 2:25.567 | 2:18.481 | 7.086 | 4.87% | 2:18.368 | 67 |
| Lusail | Formula · Aero | forward · CW | 1:25.763 | 1:25.763 | 1:20.689 | 5.074 | 5.92% | 1:20.616 | 69 |
| Lusail | Formula · Aero | reverse · CCW | 1:25.744 | 1:25.515 | 1:20.238 | 5.506 | 6.42% | 1:20.170 | 71 |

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
| `albert-park-gp` | Albert Park Grand Prix Circuit | 5278 | CW |
| `shanghai-gp` | Shanghai International Circuit | 5451 | CW |
| `suzuka-gp` | Suzuka Circuit | 5807 | CW |
| `bahrain-gp` | Bahrain International Circuit | 5412 | CW |
| `jeddah-gp` | Jeddah Corniche Circuit | 6174 | CCW |
| `miami-gp` | Miami International Autodrome | 5412 | CCW |
| `imola-gp` | Autodromo Internazionale Enzo e Dino Ferrari | 4909 | CCW |
| `monaco-gp` | Circuit de Monaco | 3337 | CW |
| `barcelona-gp` | Circuit de Barcelona-Catalunya | 4657 | CW |
| `montreal-gp` | Circuit Gilles-Villeneuve | 4361 | CW |
| `hungaroring-gp` | Hungaroring | 4381 | CW |
| `zandvoort-gp` | Circuit Zandvoort | 4259 | CW |
| `monza-gp` | Autodromo Nazionale Monza | 5793 | CW |
| `madrid-gp` | MADRING | 5414 | CW |
| `baku-gp` | Baku City Circuit | 6003 | CCW |
| `singapore-gp` | Marina Bay Street Circuit | 4927 | CCW |
| `mexico-city-gp` | Autódromo Hermanos Rodríguez | 4304 | CW |
| `interlagos-gp` | Autódromo José Carlos Pace | 4309 | CCW |
| `las-vegas-gp` | Las Vegas Strip Circuit | 6201 | CCW |
| `lusail-gp` | Lusail International Circuit | 5419 | CW |

## Reproduction

The summary reads `src/data/optimized-setups.json` and the live track/car registries. It verifies exact combination coverage, matching content fingerprints, model/optimizer versions, full requested budgets, pass flags and existing numerical publication limits before creating either output. It does not run simulations or modify search results.

The compact aggregate and complete case matrix are available at `public/optimization/summary.json`. The source catalog and detailed case reports retain the saved parameter sets and search history.
