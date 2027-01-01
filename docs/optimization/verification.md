# Verifying the SmartRace Grand Prix release

The [calendar audit](../pace/season26/calendar.md) matches the races held in 2025 and 2026 and the announced schedule for 2027. The latest available layouts stand in for 2027. The replay, [case records](cases), [benchmark](benchmark-summary.md) and [download](../../public/optimization/results.json) use the same 222 defaults.

## How close are the simulated laps?

| Question | Evidence | Result |
| --- | --- | --- |
| How much does the line save? | [Same car, setup, road, direction and solver](results.csv) with a neutral starting line. | All 120 additions improved, by 10.033 s or 8.71% on average. Across all 222 defaults the mean saving was 10.403 s or 9.24%. |
| How close is the Formula model to qualifying? | [199 Q3 laps](../pace/season26/laps.csv) from the reference years. Compare against the median at each of 19 circuits. | Mean absolute difference 0.640 s. Fifteen were within one second. This comparison uses calibration data. Madrid has only a 2026 reference and is reported separately. |
| Does the result carry over to another session? | [295 Q2 laps from 50 meetings under the earlier rules](../pace/season26/q2-check.csv) held outside the setup and line search. | [Mean absolute error](../pace/season26/q2-paired.csv) fell from 3.529 to 1.127 s per meeting. Mean speed error fell from 12.729 to 9.011 km/h. These sessions can share drivers, conditions and distance registration with Q3. |
| Which changes explain that improvement? | [Replay a fixed pilot line](../pace/season26/q2-stages.csv) with progressively more specific settings, then solve again. | Setup selection accounts for most of the timing improvement. Re-solving made the simulated laps faster, but absolute Q2 timing error rose from 1.004 to 1.127 s on average. |
| How well do the distance clocks align? | [Exclude the driver being tested](../pace/season26/position-validation.csv) when estimating the position correction between timing loops. | Mean absolute disagreement fell from 5.15 m to 3.79 m across 187,323 interpolated points. It improved on 348 of 368 laps. The test measures along-track distance. |
| What evidence applies to GT and Cup? | [Class-specific timing sheets](../pace/season26/class-comparisons.csv) with 367 GT3 and 184 Cup entries. | Mean absolute difference from the field median was 3.63% for GT3 on 12 circuits and 2.23% for Cup on five. The other class and reverse-direction laps are model estimates. |

The [study](../pace/season26/README.md) describes the role of each driver and year. The [circuit results](../pace/season26/results.md) separate 2026 comparisons and include cases where an input or lane choice differs from a qualifying lap. The [original vehicle study](../pace/README.md) covers the 17 returning layouts and their limits.

## Geometry and numerical checks

* **Sampling.** The [original](../pace/refinement.csv) and [additional](../pace/season26/refinement.csv) quarter-metre checks cover 222 defaults and 127 initial time alternatives. All 349 passed. Mean absolute change from 0.5 m to 0.25 m on the defaults was 0.065 s. The largest was 0.130 s.
* **Track limits.** The [continuous bound](../pace/season26/edge-clearance.csv) covers 1,888 paths at each of two resolutions. The check split each curve at changes in width and at the polynomial knots to cover 32,820,775 pieces. All 3,776 cases kept at least 0.25 m after subtracting half the vehicle width. This is a lateral margin at the car centre.
* **Body clearance.** [Centre and body samples](../pace/footprint.csv) cover 378 default, time and driver setups at 1 m. At 0.5 m, the smallest sampled clearance at a body extremity was 0.080 m in [1,746 default and corner checks](../pace/arc-bodies.csv) and 0.221 m in the [15 extra time trials](../pace/time-bodies.csv). The body model samples a yawed rectangle at 16 sections. These distances apply only to the reconstructed road.
* **Optional lines.** The [radius search](../pace/corner-arcs.csv) produced 1,524 verified corner alternatives from 2,288 proposals. A [sweep](../pace/radius-sweep.csv) of 6,096 partial and full changes found [15 additional improvements](../pace/time-trials.csv) that held at 1 m, 0.5 m and 0.25 m. Of the 136 combinations with a **Try fastest line** option, 79 are on new layouts. Every forward Formula addition has the option.

## Delivery checks

* **Carryover.** An [independent reader](../../scripts/verify-carryover.mts) compared all 102 returning setups against the 17-layout build. The 494,178 stored stations matched byte for byte after decoding. All 654 corner options and ten driver trials also matched. The replay downloads went from 21,786,038 to 19,058,762 bytes.
* **Application pages.** The [bundle check](../../scripts/verify-pages.mjs) compared 37 lazy-loaded circuits, 222 setups, 127 search alternatives, eight chart tables and 30 telemetry pages with the sources. It also checked 67 single-season fields on 26 layouts, 521 lap clocks on 30 layouts and 1,428 shared and 867 circuit-specific translations. Additional time trials are separate from the search alternatives.
* **Telemetry.** The [mounted chart audit](../../scripts/review/qualifying.mts) covered 50 reference tables, 179 source selections and 1,201 channel choices. It compared 3,782 chart and cockpit positions, including the finish of each of the 179 time-gap traces. Across 311,124 sampled positions, 3,228 missing readings stayed blank or showed a dash. Another 244 jumps to wing activation approaches preserved the selected source and station.
* **3D and sound.** [Vehicle and replay checks](../reference/verification.md) cover contact, view framing, rendering, audio and mounted playback. The [circuit gallery](../circuit-index.md) shows the geometry. The [startup and solver measurements](../drive-3d.md#startup-size) separate download costs, CPU work and submitted geometry.

## Reproduction

Use a full checkout with the root lockfile. The [test list](test-results.txt) records the automated release checks. The test limits concurrency on shared hosts. Set `ALL_TRACES` to check all 222 sets of chart paths.

```sh
npm ci
ALL_TRACES=1 node --import tsx --test --test-concurrency=3 tests/*.test.ts
node --import tsx --test scripts/review/qualifying.mts
python3 tests/validate-schemas.py
npm run build
npm run check:pages
npm run audit:assets
```

A complete build uses the offline source files to verify search identities. A deployment omits the Blender and research trees and still validates model version, vehicle, geometry, setup and coverage. The [graphics and audio instructions](../../scripts/review/README.md) cover native tests including the built worker and audio worklet. The [startup and solver measurements](../drive-3d.md#startup-size) report separate byte counts and CPU times.

For a published version, `python3 scripts/verify-deployment.py --dist dist` compares the public downloads, compressed lap resources, renderer files and compiled JavaScript against the active domain. The check also verifies that the retired dimension comparison page is unavailable.
