# Friction circle and calculated apex verification

## Scope

The inspector turn title toggles between turn detail and a live tyre friction circle. Total/front/rear vectors and axle meters read the same solver-owned snapshot as the currently displayed lap frame. A short history trail uses the same lap clock, so scrubbing remains deterministic. Inspector mode persists locally.

Calculated apexes minimize lateral clearance from the car center to the inside road edge within the oriented corner interval. The main map, 3D minimap, 3D road rings and turn selection share one cached computation. Markers sample the same continuous C2 trajectory as the moving car. Refinement resolution does not increase the accuracy of the underlying reference track trace.

## Automated verification

- `npm test`: 76/76 tests passed. New coverage includes axle/aggregate tyre-force consistency, grade/drag/banking demand, both-direction geometric apexes, local/global edits, finish-spanning variable-width turns, 3D surface pose and software-render ordering/disposal.
- `node node_modules/typescript/bin/tsc --noEmit`: passed.
- `python3 tests/validate-schemas.py`: 7 schemas and 45 payload/semantic checks passed. Friction telemetry is optional for archived result compatibility.
- Existing speed-solver outputs and line-fit numerical behavior remain unchanged by the added force reporting.

## Browser verification

- Desktop at 1363 × 936: toggled turn title in both directions, inspected Total and Rear, played and paused, and verified changing force readings.
- SCCA Formula CW T6: increasing local Apex shift from +5% to +35% moved the derived marker from progress 0.368228119 to 0.375747871. The model lap changed from 86.986 s to 87.434 s; this is an observed example, not a recommendation to use a later apex. Reset restored the baseline.
- Clicking the marker now seeks to its calculated station. A previously empty region between marker and label was given an invisible hit target after browser QA detected a click falling through to a nearby line position.
- 3D rendered all 15 SCCA apex rings. At a manual seek, both the chase viewport and friction panel reported progress 0.365700. The circle ahead of the car aligned with the racing line. Native WebGL was unavailable in the cloud browser; the procedural 3D software fallback was inspected. Mesh pose/order/disposal is also covered by automated tests.
- Phone-sized 390 × 844 iframe: inspected the responsive friction panel and controls. Panel width and scroll width both measured 375 px; no internal horizontal overflow. All line controls remain accessible below telemetry.
- [Apex and phone views in the original screenshot archive](https://github.com/XiaoTianFan/smartrace/tree/5ae2df8999dc8a420cac98a7cdeb17bd0d620090/docs/screenshots).

## Modeling boundaries

The display is normalized tyre-force demand, not a measured drift/slip angle or a raw acceleration g-meter. The outer circle is the current model's ideal combined-force capacity. Front or rear can reach its limit before the normalized whole-car total. Physical tyre transients, temperature, wear and load-sensitive nonlinear slip curves are outside this model. Existing Indianapolis geometry and flat elevation are still documented reference approximations.
