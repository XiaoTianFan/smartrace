# Vehicle configuration, sector timing and navigation update

Verified 16 November 2026 against the retained SmartRace project.

## Delivered behavior

- The inspector follows the continuous occupied corner interval. On a connecting straight it prepares the next corner in travel order. Clicking a corner seeks the car to that corner, keeping selection and playback coherent.
- Circuit search accepts full names, familiar short names and multiple keywords. All three Indianapolis options retain their stable IDs and now record the full Indianapolis Motor Speedway names. Keyboard selection, repeated typing after a selection, Escape and pointer selection are supported.
- The heading-up minimap uses a continuous distance window, a speed-responsive scale bounded to 0.16–0.36 SVG pixels per meter and 0.55-second logarithmic zoom easing. Passing an apex cannot trigger a hard two-corner fit. Easing continues after paused seeks; the lap clock remains shared with the main view.
- Timing sectors use independent physical boundaries. The map shows current elapsed/total sector time. Driving view flashes the completed split for three wall-clock seconds after a playback crossing. Explicit seek/restart, track/direction/car changes and restored studies invalidate crossing history. Both maps draw sector division lines.
- The vehicle modal stages 16 numeric parameters and drivetrain, with Apply, Save & apply, Reset to base, named browser storage, JSON export/import and a scrollable phone layout. Study JSON and study links include the complete optional configuration snapshot. Legacy studies still load.
- The point-mass-1.3.0 model adds quasi-static axle loads and driven-axle grip. A cached ten-candidate bounded line search scores the vehicle's starting line family, while the final trajectory retains approximately one-meter sampling. Both comparison lines use the same current vehicle.

## Study sector provenance

These are useful study partitions of the traced layouts, not claims about official timing-loop locations. IDs remain attached to physical track portions in reverse.

| Layout | S1 | S2 | S3 |
| --- | --- | --- | --- |
| Historic Sport / Motorcycle | Start/finish → T6 entry | T6 entry → T12 entry | T12 entry → start/finish |
| Grand Prix | Start/finish → T5 entry | T5 entry → T8 entry | T8 entry → start/finish |
| SCCA Runoffs | Start/finish → T6 entry | T6 entry → T12 entry | T12 entry → start/finish |

The track schema also supports sourced/surveyed boundaries. Missing or invalid timing partitions produce no misleading overlay.

## Verification

- **65 automated tests passed**, including all occupied/entry/exit corner intervals on all three layouts in both directions, finish-seam cases, timing partitions/crossings, minimap bounds/easing, configuration persistence, validation, physics cause/effect and line sensitivity at identical vehicle clearance.
- **7 JSON schemas / 41 payload and semantic checks passed.** TypeScript and whitespace checks passed.
- Browser checks covered typed circuit filtering, keyboard Enter/Escape and starting another query without leaving the field; map selection/automatic inspector focus; reverse S3 timing at the finish; 3D completed-sector display and minimap sector lines; local vehicle save/reload; JSON export/import; invalid mass rejection; and reset/apply.
- The named QA configuration with 850 kg and 240 kW survived reload and JSON roundtrip. The default 720 kg / 330 kW GP estimate was 1:22.900; the changed configuration estimated 1:28.131 with unchanged line controls. These are model outputs, not measured laps.
- The 390 × 844 responsive harness showed a compact two-row header and a bounded, internally scrollable vehicle dialog. The lowest aero parameter remained editable with the footer actions visible. No new dependencies were added.

[Vehicle setup and sectors in the original screenshot archive](https://github.com/XiaoTianFan/smartrace/tree/5ae2df8999dc8a420cac98a7cdeb17bd0d620090/docs/screenshots).

## Practical limits

The QA browser used the existing SVG software 3D fallback because WebGL was unavailable. Native GPU rendering was not re-certified in this environment. Browser extension metadata warnings were unrelated to application behavior.

Vehicle values and track geometry remain illustrative references without GRID calibration. The axle model assumes ideal braking/AWD force allocation, constant tyre friction, and no transient suspension or tyre dynamics. The line search is a limited family search, not a guarantee of the global fastest line. Exact formulas, units, cache behavior and primary technical references are documented in `schema.md` and the in-app Model / sources drawer.
