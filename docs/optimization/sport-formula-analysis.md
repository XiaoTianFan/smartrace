# Archived Formula study for Indianapolis Sport

This page records the earlier 1.4.1 model. The [current case](cases/indy-sport-historic--aeroFormula--forward.json) and the [current search method](README.md) use a new car and trajectory.

This comparison uses Indianapolis Motor Speedway's Historic Sport / Motorcycle Road Course in its canonical **counterclockwise** direction, the unchanged default Formula Aero car, and model **point-mass-1.4.1** at 1 m spacing. These are calculated study results on the app's reference geometry, rather than measured GRID telemetry. Source: [the completed case record](https://github.com/XiaoTianFan/smartrace/blob/e31305b/docs/optimization/cases/indy-sport-historic--aeroFormula--forward.json).

The 1.4.1 grade-force correction preserves the flat-track calculation. Regenerating all six Sport / Motorcycle cases produced exactly the same saved global/corner setups and reference/global/final lap times as 1.4.0, so the numerical analysis below is unchanged.

## Whole-lap result

| Stage | Lap time, seconds. | Gain against corrected static defaults, seconds. |
|---|---:|---:|
| Corrected static defaults. | 96.944218 | 0.000000 |
| Global search. | 94.756226 | 2.187992 |
| Global plus jointly scored turn refinements. | 93.130483 | 3.813736 |

The final improvement is **3.813736 s (3.934%)**. Joint turn refinement contributes another **1.625743 s** after global search. The historical v6 benchmark was 95.080578 s; the new final result is 1.950095 s faster even with the corrected physics. The physics correction and optimization gain should be reported separately.

The fitted distance changes from **4148.444 m to 4116.603 m**, while mean path speed changes from **154.051 km/h to 159.129 km/h**. The objective is elapsed lap time, so both a shorter feasible path and a better speed profile can contribute.

## Study timing sectors

S1 runs from start/finish to T6 entry, S2 from T6 entry to T12 entry, and S3 from T12 entry to start/finish. These are the app's study boundaries, not verified official timing-loop positions. Negative deltas indicate less elapsed time.

| Sector | Static, s. | Global only, s. | Final, s. | Final minus static, s. |
|---|---:|---:|---:|---:|
| S1. | 32.204368 | 30.980519 | 30.419577 | -1.784791 |
| S2. | 36.784174 | 36.078326 | 35.653675 | -1.130500 |
| S3. | 27.955676 | 27.697381 | 27.057232 | -0.898445 |

## Turn-plus-connection sections

Each section runs from the named corner's entry to the following corner's entry. T16 wraps through start/finish to T1 entry. Together these sections partition the complete lap, including connections and straights.

| Section | Static, s. | Global only, s. | Final, s. | Final minus static, s. |
|---|---:|---:|---:|---:|
| T1. | 4.586799 | 3.984986 | 3.632793 | -0.954006 |
| T2. | 4.248601 | 4.318046 | 4.271980 | +0.023379 |
| T3. | 3.863479 | 3.886230 | 3.864607 | +0.001128 |
| T4. | 7.473793 | 7.467219 | 7.410171 | -0.063621 |
| T5. | 6.056426 | 5.533251 | 5.485482 | -0.570943 |
| T6. | 4.567420 | 4.615221 | 4.521243 | -0.046177 |
| T7. | 3.703033 | 3.722713 | 3.682372 | -0.020661 |
| T8. | 3.302551 | 3.330638 | 3.332041 | +0.029490 |
| T9. | 11.733254 | 11.493974 | 11.227138 | -0.506117 |
| T10. | 6.304395 | 6.204059 | 6.214276 | -0.090119 |
| T11. | 7.173520 | 6.711721 | 6.676604 | -0.496916 |
| T12. | 3.854034 | 3.554457 | 3.444755 | -0.409279 |
| T13. | 4.039433 | 4.270639 | 4.052922 | +0.013489 |
| T14. | 3.373468 | 3.049817 | 2.973167 | -0.400302 |
| T15. | 3.579639 | 3.631354 | 3.503775 | -0.075863 |
| T16. | 19.084373 | 18.981902 | 18.837155 | -0.247218 |

The final faster lap contains slower sections: **T2 +0.023379 s, T3 +0.001128 s, T8 +0.029490 s, T13 +0.013489 s**. In particular, T8 loses 0.029490 s while the combined T8–T9 interval gains 0.476626 s. T2 loses 0.023379 s while T1–T2 together gain 0.930626 s. These comparisons demonstrate that the accepted solution does not require every section to improve. They describe the combined outcome; they do not isolate a single parameter as the cause of an adjacent gain.

T10 provides another useful distinction: minimum speed falls from **78.720 to 71.772 km/h**, yet its full section improves by **0.090119 s**. Minimum corner speed alone is therefore an incomplete objective.

## Resulting setup variation

The globally selected values are **Apex shift 0%, Entry width 0%, Exit width 38%, Inside bias −23%, Braking effort 100%, and Throttle commitment 100%**. Entry/exit values describe soft geometric targets before path fitting; the resulting trajectory also reflects the road, car width, curve fit, and neighboring targets.

The following table shows each corner's **effective** parameters after adding its stored adjustment to Global. Braking and throttle caps remain 100% throughout because reducing those caps only contracts the feasible speed envelope in this time-only model.

| Corner | Apex shift. | Entry width. | Exit width. | Inside bias. |
|---|---:|---:|---:|---:|
| T1. | +6% | 0% | 0% | +3% |
| T2. | -35% | 0% | 98% | +1% |
| T3. | +20% | 60% | 60% | -40% |
| T4. | +19% | 9% | 56% | -40% |
| T5. | -3% | 0% | 4% | +3% |
| T6. | -3% | 60% | 81% | -40% |
| T7. | +10% | 23% | 60% | -34% |
| T8. | +19% | 18% | 74% | 0% |
| T9. | -9% | 60% | 47% | -40% |
| T10. | +11% | 31% | 7% | -23% |
| T11. | +3% | 0% | 0% | +1% |
| T12. | -6% | 22% | 92% | -27% |
| T13. | -16% | 52% | 52% | -16% |
| T14. | +16% | 58% | 0% | +1% |
| T15. | +16% | 60% | 62% | -9% |
| T16. | -26% | 40% | 58% | -40% |

Effective apex shifts span −35% to +20%, entry-width targets 0–60%, exit-width targets 0–98%, and inside bias −40% to +3%. Thus the published initialization contains a distinct coupled solution for every corner rather than repeating one static set everywhere.

## Validation

The independent 0.5 m solve gives 92.931599 s and retains a 3.776849 s improvement over its own static reference. The continuous-trajectory audit passed, with 0.536524 m minimum width clearance and 0.9999999996 maximum axle-grip utilization.
