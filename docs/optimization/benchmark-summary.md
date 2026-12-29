# Optimization benchmark summary

**102/102 validated combinations** across 17 tracks, 3 stock car models and both directions. Model: `point-mass-1.4.1`; optimizer: `coupled-lap-search-1`.

Catalog snapshot: 2026-11-16T15:39:23.298Z. Regenerate with `npm run summarize:optimized`; the generator refuses incomplete, stale, failed or reduced-budget catalogs.

## Model estimates (模型估算)

Deterministic quasi-static model estimates, not measured racing or GRID telemetry. Improvements compare identical current-model car and track inputs. The bounded search does not establish a globally optimal racing line.

Reference, global and final comparisons use the 1 m production grid. Denser validation uses 0.5 m. Track geometry, elevation and generic vehicle assumptions limit physical accuracy.

## Overall result

The final setup improves 102 cases; 0 are tied within 0.0001 s. Mean saving is **4.189 s** per modeled lap; mean relative improvement is **3.44%** and median relative improvement is **3.14%**.

Across the complete matrix, saved model time totals 427.253 s: 219.789 s from global setup selection and 207.463 s from the subsequent collective-turn and fine search. The ratio of summed time saved to summed reference time is 3.33%; the mean percentage above weights every combination equally.

## Per-car statistics

| Stock car | Cases | Improved | Mean saved (s) | Median saved (s) | Mean gain | Median gain | Gain range | Evaluations |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Touring · RWD | 34 | 34 | 4.264 | 4.204 | 3.42% | 3.14% | 1.39–7.96% | 27,616 |
| Momentum · FWD | 34 | 34 | 4.547 | 4.595 | 3.15% | 2.97% | 1.39–7.27% | 27,607 |
| Formula · Aero | 34 | 34 | 3.755 | 3.668 | 3.75% | 3.42% | 1.89–8.24% | 27,529 |

## Search budgets and evaluations

| Stage | Requested trial budget, summed | Actual evaluations |
|---|---:|---:|
| Global | 16,320 | 16,154 |
| Joint | 61,200 | 59,560 |
| Fine | 4,896 | 4,896 |
| Validation/reference | Outside search budgets | 2,142 |
| **Total** | — | **82,752** |

Requested per-case budget combinations (global / collective-turn / fine): 160 / 600 / 48 for 102 cases. Rejected evaluations: 0.

Stop reasons: `evaluation-budget-reached`: 102. Summed worker duration: 4.398 h. Sum of overlapping per-case worker durations; not end-to-end wall time or measured CPU time.

## Validation extrema

Every case passed the current station diagnostics, resolution gate and independent continuous-trajectory audit. The audit performed 4,941,750 trajectory evaluations, including repeated endpoints at adjacent segments.

| Metric | Worst value | Case |
|---|---:|---|
| Minimum body clearance (m) | 0.412391 | Jarama GP · Touring · RWD · forward |
| Maximum station friction-circle usage | 1.000000 | Indy SCCA reference · Touring · RWD · reverse |
| Maximum continuous friction-circle usage (摩擦圆利用率) | 1.000000 | Indy SCCA reference · Touring · RWD · reverse |
| Maximum station force violation (m/s²) | 0.000000 | Brands Hatch GP · Formula · Aero · forward |
| Maximum continuous force violation (m/s²) | 0.000021 | Sepang International Circuit · Formula · Aero · reverse |
| Maximum curvature-envelope leak (1/m) | 0.000000 | Brands Hatch GP · Formula · Aero · forward |
| Minimum forward-progress ratio | 0.932184 | Yas Marina GP · GRID era · Touring · RWD · forward |
| Maximum final/validation time difference (s) | 0.418520 | Yas Marina GP · GRID era · Momentum · FWD · forward |
| Minimum gain retained on validation grid (s) | 1.487244 | Indianapolis F1 2000–07 · Touring · RWD · reverse |

## Complete combination matrix

Each row is one track × stock car × direction result. CW/CCW describes physical travel; forward/reverse is relative to the registered layout. Lap times use minutes:seconds.milliseconds; savings are seconds. “Final” includes the collective-turn and fine search.

| Track | Stock car | Direction | Default | Global | Final | Saved (s) | Gain | Validated lap | Evaluations |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Indy Sport reference | Touring · RWD | forward · CCW | 2:00.361 | 1:57.078 | 1:55.308 | 5.053 | 4.20% | 1:55.081 | 829 |
| Indy Sport reference | Touring · RWD | reverse · CW | 1:59.584 | 1:56.562 | 1:55.166 | 4.418 | 3.69% | 1:54.935 | 829 |
| Indy Sport reference | Momentum · FWD | forward · CCW | 2:16.989 | 2:13.957 | 2:11.991 | 4.998 | 3.65% | 2:11.762 | 829 |
| Indy Sport reference | Momentum · FWD | reverse · CW | 2:16.095 | 2:13.678 | 2:11.745 | 4.350 | 3.20% | 2:11.520 | 829 |
| Indy Sport reference | Formula · Aero | forward · CCW | 1:36.944 | 1:34.756 | 1:33.130 | 3.814 | 3.93% | 1:32.932 | 829 |
| Indy Sport reference | Formula · Aero | reverse · CW | 1:36.750 | 1:34.677 | 1:32.793 | 3.956 | 4.09% | 1:32.595 | 829 |
| Indy GP · 2008–13 | Touring · RWD | forward · CW | 1:47.658 | 1:42.547 | 1:40.757 | 6.901 | 6.41% | 1:40.591 | 829 |
| Indy GP · 2008–13 | Touring · RWD | reverse · CCW | 1:48.317 | 1:44.231 | 1:42.396 | 5.921 | 5.47% | 1:42.228 | 828 |
| Indy GP · 2008–13 | Momentum · FWD | forward · CW | 2:02.816 | 1:57.744 | 1:55.717 | 7.099 | 5.78% | 1:55.618 | 821 |
| Indy GP · 2008–13 | Momentum · FWD | reverse · CCW | 2:04.150 | 1:59.863 | 1:57.559 | 6.591 | 5.31% | 1:57.411 | 813 |
| Indy GP · 2008–13 | Formula · Aero | forward · CW | 1:25.711 | 1:21.721 | 1:20.153 | 5.557 | 6.48% | 1:20.018 | 809 |
| Indy GP · 2008–13 | Formula · Aero | reverse · CCW | 1:26.333 | 1:22.338 | 1:20.439 | 5.893 | 6.83% | 1:20.299 | 805 |
| Indy SCCA reference | Touring · RWD | forward · CW | 1:52.690 | 1:45.390 | 1:43.721 | 8.969 | 7.96% | 1:43.571 | 829 |
| Indy SCCA reference | Touring · RWD | reverse · CCW | 1:53.474 | 1:46.984 | 1:45.522 | 7.953 | 7.01% | 1:45.380 | 829 |
| Indy SCCA reference | Momentum · FWD | forward · CW | 2:08.015 | 2:00.720 | 1:58.705 | 9.310 | 7.27% | 1:58.574 | 829 |
| Indy SCCA reference | Momentum · FWD | reverse · CCW | 2:09.480 | 2:01.865 | 2:00.334 | 9.145 | 7.06% | 2:00.211 | 829 |
| Indy SCCA reference | Formula · Aero | forward · CW | 1:29.534 | 1:23.344 | 1:22.156 | 7.378 | 8.24% | 1:22.044 | 822 |
| Indy SCCA reference | Formula · Aero | reverse · CCW | 1:30.274 | 1:24.080 | 1:23.020 | 7.254 | 8.04% | 1:22.908 | 828 |
| Brands Hatch GP | Touring · RWD | forward · CW | 1:42.755 | 1:40.633 | 1:39.452 | 3.303 | 3.21% | 1:39.291 | 716 |
| Brands Hatch GP | Touring · RWD | reverse · CCW | 1:42.206 | 1:40.962 | 1:38.106 | 4.100 | 4.01% | 1:37.943 | 713 |
| Brands Hatch GP | Momentum · FWD | forward · CW | 1:58.817 | 1:56.639 | 1:54.262 | 4.555 | 3.83% | 1:54.097 | 723 |
| Brands Hatch GP | Momentum · FWD | reverse · CCW | 1:58.468 | 1:56.976 | 1:55.669 | 2.799 | 2.36% | 1:55.505 | 739 |
| Brands Hatch GP | Formula · Aero | forward · CW | 1:22.165 | 1:20.413 | 1:18.205 | 3.960 | 4.82% | 1:18.068 | 720 |
| Brands Hatch GP | Formula · Aero | reverse · CCW | 1:21.768 | 1:20.500 | 1:17.917 | 3.851 | 4.71% | 1:17.790 | 724 |
| Circuit of the Americas | Touring · RWD | forward · CCW | 2:34.093 | 2:33.567 | 2:31.252 | 2.840 | 1.84% | 2:30.857 | 829 |
| Circuit of the Americas | Touring · RWD | reverse · CW | 2:33.941 | 2:33.268 | 2:30.954 | 2.987 | 1.94% | 2:30.556 | 829 |
| Circuit of the Americas | Momentum · FWD | forward · CCW | 2:57.353 | 2:56.698 | 2:53.898 | 3.455 | 1.95% | 2:53.496 | 829 |
| Circuit of the Americas | Momentum · FWD | reverse · CW | 2:57.147 | 2:56.409 | 2:53.472 | 3.674 | 2.07% | 2:53.065 | 829 |
| Circuit of the Americas | Formula · Aero | forward · CCW | 2:05.283 | 2:04.696 | 2:02.159 | 3.124 | 2.49% | 2:01.804 | 829 |
| Circuit of the Americas | Formula · Aero | reverse · CW | 2:05.188 | 2:04.493 | 2:02.115 | 3.073 | 2.45% | 2:01.756 | 829 |
| Hockenheimring | Touring · RWD | forward · CW | 2:01.821 | 1:58.613 | 1:55.615 | 6.206 | 5.09% | 1:55.380 | 829 |
| Hockenheimring | Touring · RWD | reverse · CCW | 2:02.265 | 1:59.758 | 1:56.870 | 5.395 | 4.41% | 1:56.632 | 829 |
| Hockenheimring | Momentum · FWD | forward · CW | 2:20.151 | 2:18.682 | 2:15.070 | 5.081 | 3.63% | 2:14.837 | 829 |
| Hockenheimring | Momentum · FWD | reverse · CCW | 2:21.215 | 2:18.577 | 2:15.725 | 5.491 | 3.89% | 2:15.494 | 829 |
| Hockenheimring | Formula · Aero | forward · CW | 1:37.623 | 1:35.535 | 1:33.095 | 4.528 | 4.64% | 1:32.991 | 827 |
| Hockenheimring | Formula · Aero | reverse · CCW | 1:37.698 | 1:35.936 | 1:33.711 | 3.987 | 4.08% | 1:33.516 | 829 |
| Indianapolis F1 2000–07 | Touring · RWD | forward · CW | 1:46.758 | 1:46.670 | 1:45.020 | 1.738 | 1.63% | 1:44.850 | 829 |
| Indianapolis F1 2000–07 | Touring · RWD | reverse · CCW | 1:48.212 | 1:47.611 | 1:46.713 | 1.499 | 1.39% | 1:46.521 | 829 |
| Indianapolis F1 2000–07 | Momentum · FWD | forward · CW | 2:02.181 | 2:01.794 | 2:00.104 | 2.077 | 1.70% | 1:59.940 | 829 |
| Indianapolis F1 2000–07 | Momentum · FWD | reverse · CCW | 2:04.391 | 2:03.546 | 2:02.662 | 1.729 | 1.39% | 2:02.507 | 816 |
| Indianapolis F1 2000–07 | Formula · Aero | forward · CW | 1:26.887 | 1:26.446 | 1:25.122 | 1.766 | 2.03% | 1:24.974 | 829 |
| Indianapolis F1 2000–07 | Formula · Aero | reverse · CCW | 1:27.702 | 1:26.437 | 1:25.727 | 1.975 | 2.25% | 1:25.565 | 822 |
| Istanbul Park | Touring · RWD | forward · CCW | 2:23.847 | 2:19.279 | 2:17.174 | 6.673 | 4.64% | 2:16.907 | 829 |
| Istanbul Park | Touring · RWD | reverse · CW | 2:23.672 | 2:19.680 | 2:17.871 | 5.801 | 4.04% | 2:17.617 | 829 |
| Istanbul Park | Momentum · FWD | forward · CCW | 2:46.558 | 2:41.080 | 2:38.795 | 7.763 | 4.66% | 2:38.526 | 829 |
| Istanbul Park | Momentum · FWD | reverse · CW | 2:46.643 | 2:42.009 | 2:40.376 | 6.268 | 3.76% | 2:40.123 | 829 |
| Istanbul Park | Formula · Aero | forward · CCW | 1:55.745 | 1:51.795 | 1:50.135 | 5.610 | 4.85% | 1:49.914 | 829 |
| Istanbul Park | Formula · Aero | reverse · CW | 1:56.009 | 1:51.954 | 1:50.437 | 5.571 | 4.80% | 1:50.226 | 829 |
| Jarama GP | Touring · RWD | forward · CW | 1:49.772 | 1:47.294 | 1:45.793 | 3.979 | 3.62% | 1:45.557 | 823 |
| Jarama GP | Touring · RWD | reverse · CCW | 1:48.986 | 1:47.409 | 1:45.977 | 3.009 | 2.76% | 1:45.735 | 829 |
| Jarama GP | Momentum · FWD | forward · CW | 2:05.679 | 2:03.820 | 2:02.944 | 2.735 | 2.18% | 2:02.726 | 798 |
| Jarama GP | Momentum · FWD | reverse · CCW | 2:04.809 | 2:03.114 | 2:01.544 | 3.265 | 2.62% | 2:01.302 | 820 |
| Jarama GP | Formula · Aero | forward · CW | 1:29.089 | 1:27.166 | 1:26.417 | 2.673 | 3.00% | 1:26.174 | 796 |
| Jarama GP | Formula · Aero | reverse · CCW | 1:28.179 | 1:26.577 | 1:24.785 | 3.394 | 3.85% | 1:24.579 | 827 |
| Mont-Tremblant GP | Touring · RWD | forward · CW | 1:45.799 | 1:45.606 | 1:44.001 | 1.798 | 1.70% | 1:43.806 | 827 |
| Mont-Tremblant GP | Touring · RWD | reverse · CCW | 1:46.906 | 1:46.593 | 1:44.376 | 2.530 | 2.37% | 1:44.203 | 827 |
| Mont-Tremblant GP | Momentum · FWD | forward · CW | 2:01.848 | 2:01.446 | 1:59.804 | 2.044 | 1.68% | 1:59.616 | 829 |
| Mont-Tremblant GP | Momentum · FWD | reverse · CCW | 2:03.124 | 2:02.673 | 2:00.168 | 2.956 | 2.40% | 2:00.012 | 829 |
| Mont-Tremblant GP | Formula · Aero | forward · CW | 1:23.507 | 1:22.913 | 1:21.432 | 2.074 | 2.48% | 1:21.283 | 789 |
| Mont-Tremblant GP | Formula · Aero | reverse · CCW | 1:23.926 | 1:23.336 | 1:21.196 | 2.730 | 3.25% | 1:21.058 | 829 |
| Algarve GP | Touring · RWD | forward · CW | 2:03.686 | 2:03.208 | 2:01.552 | 2.134 | 1.73% | 2:01.304 | 829 |
| Algarve GP | Touring · RWD | reverse · CCW | 2:04.025 | 2:03.530 | 2:02.202 | 1.823 | 1.47% | 2:01.946 | 829 |
| Algarve GP | Momentum · FWD | forward · CW | 2:21.989 | 2:21.529 | 2:19.667 | 2.321 | 1.63% | 2:19.414 | 829 |
| Algarve GP | Momentum · FWD | reverse · CCW | 2:23.102 | 2:22.712 | 2:20.828 | 2.275 | 1.59% | 2:20.575 | 829 |
| Algarve GP | Formula · Aero | forward · CW | 1:38.627 | 1:38.203 | 1:36.464 | 2.163 | 2.19% | 1:36.242 | 829 |
| Algarve GP | Formula · Aero | reverse · CCW | 1:38.791 | 1:38.598 | 1:36.926 | 1.865 | 1.89% | 1:36.754 | 829 |
| Red Bull Ring GP | Touring · RWD | forward · CW | 1:47.074 | 1:44.597 | 1:42.987 | 4.087 | 3.82% | 1:42.792 | 670 |
| Red Bull Ring GP | Touring · RWD | reverse · CCW | 1:47.202 | 1:44.470 | 1:42.675 | 4.528 | 4.22% | 1:42.489 | 673 |
| Red Bull Ring GP | Momentum · FWD | forward · CW | 2:04.863 | 2:02.568 | 2:00.866 | 3.997 | 3.20% | 2:00.669 | 674 |
| Red Bull Ring GP | Momentum · FWD | reverse · CCW | 2:04.897 | 2:02.215 | 2:00.261 | 4.635 | 3.71% | 2:00.068 | 697 |
| Red Bull Ring GP | Formula · Aero | forward · CW | 1:25.291 | 1:23.986 | 1:22.757 | 2.534 | 2.97% | 1:22.603 | 685 |
| Red Bull Ring GP | Formula · Aero | reverse · CCW | 1:25.261 | 1:24.071 | 1:22.624 | 2.636 | 3.09% | 1:22.467 | 682 |
| Sepang International Circuit | Touring · RWD | forward · CW | 2:27.100 | 2:25.236 | 2:22.496 | 4.603 | 3.13% | 2:22.225 | 829 |
| Sepang International Circuit | Touring · RWD | reverse · CCW | 2:27.241 | 2:25.972 | 2:22.933 | 4.308 | 2.93% | 2:22.670 | 829 |
| Sepang International Circuit | Momentum · FWD | forward · CW | 2:49.742 | 2:47.666 | 2:44.770 | 4.973 | 2.93% | 2:44.500 | 820 |
| Sepang International Circuit | Momentum · FWD | reverse · CCW | 2:49.998 | 2:48.466 | 2:45.215 | 4.783 | 2.81% | 2:44.952 | 829 |
| Sepang International Circuit | Formula · Aero | forward · CW | 1:58.713 | 1:57.249 | 1:54.614 | 4.100 | 3.45% | 1:54.384 | 829 |
| Sepang International Circuit | Formula · Aero | reverse · CCW | 1:58.968 | 1:57.432 | 1:54.458 | 4.510 | 3.79% | 1:54.234 | 829 |
| Silverstone GP | Touring · RWD | forward · CW | 2:25.922 | 2:23.755 | 2:21.362 | 4.560 | 3.13% | 2:21.149 | 829 |
| Silverstone GP | Touring · RWD | reverse · CCW | 2:26.439 | 2:24.744 | 2:21.837 | 4.603 | 3.14% | 2:21.619 | 829 |
| Silverstone GP | Momentum · FWD | forward · CW | 2:49.034 | 2:46.299 | 2:43.936 | 5.098 | 3.02% | 2:43.744 | 829 |
| Silverstone GP | Momentum · FWD | reverse · CCW | 2:49.291 | 2:47.188 | 2:44.188 | 5.103 | 3.01% | 2:43.988 | 829 |
| Silverstone GP | Formula · Aero | forward · CW | 1:56.873 | 1:54.988 | 1:53.352 | 3.522 | 3.01% | 1:53.173 | 829 |
| Silverstone GP | Formula · Aero | reverse · CCW | 1:57.060 | 1:55.342 | 1:53.097 | 3.963 | 3.39% | 1:52.917 | 828 |
| Spa-Francorchamps GP | Touring · RWD | forward · CW | 2:43.932 | 2:42.538 | 2:40.489 | 3.443 | 2.10% | 2:40.243 | 829 |
| Spa-Francorchamps GP | Touring · RWD | reverse · CCW | 2:44.650 | 2:42.913 | 2:40.771 | 3.879 | 2.36% | 2:40.529 | 829 |
| Spa-Francorchamps GP | Momentum · FWD | forward · CW | 3:10.704 | 3:09.451 | 3:06.869 | 3.835 | 2.01% | 3:06.632 | 826 |
| Spa-Francorchamps GP | Momentum · FWD | reverse · CCW | 3:11.692 | 3:11.472 | 3:06.656 | 5.037 | 2.63% | 3:06.430 | 829 |
| Spa-Francorchamps GP | Formula · Aero | forward · CW | 2:09.830 | 2:08.873 | 2:06.732 | 3.097 | 2.39% | 2:06.534 | 829 |
| Spa-Francorchamps GP | Formula · Aero | reverse · CCW | 2:10.387 | 2:09.238 | 2:07.192 | 3.194 | 2.45% | 2:07.001 | 829 |
| Yas Marina GP · 2021+ | Touring · RWD | forward · CCW | 2:19.569 | 2:16.955 | 2:14.516 | 5.053 | 3.62% | 2:14.226 | 824 |
| Yas Marina GP · 2021+ | Touring · RWD | reverse · CW | 2:20.165 | 2:17.955 | 2:15.768 | 4.396 | 3.14% | 2:15.463 | 829 |
| Yas Marina GP · 2021+ | Momentum · FWD | forward · CCW | 2:41.321 | 2:38.754 | 2:36.030 | 5.291 | 3.28% | 2:35.736 | 829 |
| Yas Marina GP · 2021+ | Momentum · FWD | reverse · CW | 2:42.079 | 2:39.855 | 2:36.785 | 5.294 | 3.27% | 2:36.483 | 829 |
| Yas Marina GP · 2021+ | Formula · Aero | forward · CCW | 1:52.788 | 1:50.610 | 1:48.676 | 4.112 | 3.65% | 1:48.412 | 814 |
| Yas Marina GP · 2021+ | Formula · Aero | reverse · CW | 1:52.978 | 1:51.270 | 1:48.625 | 4.353 | 3.85% | 1:48.376 | 829 |
| Yas Marina GP · GRID era | Touring · RWD | forward · CCW | 2:36.629 | 2:35.309 | 2:33.164 | 3.466 | 2.21% | 2:32.760 | 819 |
| Yas Marina GP · GRID era | Touring · RWD | reverse · CW | 2:37.920 | 2:36.551 | 2:34.891 | 3.029 | 1.92% | 2:34.494 | 829 |
| Yas Marina GP · GRID era | Momentum · FWD | forward · CCW | 3:00.935 | 2:59.609 | 2:57.555 | 3.381 | 1.87% | 2:57.136 | 829 |
| Yas Marina GP · GRID era | Momentum · FWD | reverse · CW | 3:02.246 | 3:01.041 | 2:59.046 | 3.200 | 1.76% | 2:58.645 | 822 |
| Yas Marina GP · GRID era | Formula · Aero | forward · CCW | 2:08.680 | 2:07.627 | 2:05.903 | 2.777 | 2.16% | 2:05.535 | 829 |
| Yas Marina GP · GRID era | Formula · Aero | reverse · CW | 2:08.976 | 2:08.060 | 2:06.311 | 2.665 | 2.07% | 2:05.999 | 829 |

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
