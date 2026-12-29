# Circuit study schema and engine contract

The public TypeScript contract is `schema.ts`. The engine is a deterministic quasi-static point-mass estimate. Its purpose is coherent comparisons of line choices under the same assumptions. It is not calibrated telemetry, an AI racing driver, or a validated prediction of GRID or a real vehicle.

## Portable JSON contracts

The published contracts use JSON Schema 2020-12 and retain stable versioned filenames under `/schema/`.

| Schema | JSON payload |
| --- | --- |
| `track.v1.schema.json` | One complete `TrackDefinition`. |
| `vehicle.v1.schema.json` | One complete `VehicleProfile`. |
| `vehicle-configuration.v1.schema.json` | A named complete, bounded physical-parameter snapshot with its base vehicle ID. |
| `study.v1.schema.json` | The exported preset envelope with `format: "smartrace-study"`, preset metadata, and its `CircuitStudySession`. |
| `result.v1.schema.json` | `{ "format": "smartrace-lap", "schemaVersion": 1, "result": LapResult }`. The nested result is the exact model output, including samples, setup, corners, sections, diagnostics and assumptions. |
| `elevation.v1.schema.json` | One self-contained registered `ElevationProfile`, with canonical stations, vertical datum, registration attestation and source objects. |
| `guides.v1.schema.json` | The raw guide catalog: track ID → `forward` / `reverse` → physical corner ID → `{ entry, apex, exit, gain, sourceIds? }`. |

Model `point-mass-1.1.0` adds steering fields as a backward-compatible extension to the v1 data contracts. Vehicle `wheelbaseM` and `steeringRatio`, result `steeringModel`, and sample `roadWheelDeg` / `steeringWheelDeg` are optional in JSON Schema so older vehicle and lap exports still validate. Every newly computed lap contains both steering channels and resolved metadata. The study envelope and saved vehicle IDs are unchanged. Code that reads an archived lap can use the playback helpers, which reconstruct missing steering with the documented fallback when the archive has no steering metadata.

Model `point-mass-1.3.0` adds optional `cgHeightM`, `staticFrontWeightFraction` and `frontAeroFraction` to vehicle profiles. CG height, wheelbase and static weight distribution jointly enable quasi-static axle traction. Profiles without that combination retain the legacy aggregate driven-grip model. Optional `CircuitStudySession.vehicleConfiguration` embeds a complete snapshot in the existing study JSON and URL state. Its base ID must match `session.vehicleId`. The current configured vehicle applies to both baseline and candidate lines so their delta compares line choices under the same car assumptions. Optional result `vehicleLineFit` records the limited vehicle-aware search; archived results need not contain it.

The study schema exposes reusable `$defs` for line parameters, corner deltas, line setups, direction pairs and sessions. Forward slots require `direction: "forward"`; reverse slots require `direction: "reverse"`. Result direction must match its nested setup direction. Corner deltas have the same bounded spans as the persistence validator: apex ±0.70, entry/exit width ±1.00, line bias ±0.80, and braking/throttle effort approximately ±0.45. Their effective values are still clamped after being added to global values. A study can contain at most 300 corner adjustments per setup, and portable corner keys follow the persistence validator's identifier rules.

The schemas describe canonical exports and reject unknown fields. The app's import validator can normalize some legacy or incomplete metadata before creating a canonical export. Semantic checks remain necessary: sorted centerline coordinates, unique physical corner IDs, apex containment in circular intervals, installed track/vehicle identity, guide source references, and timing/force consistency are not established by JSON shape validation alone.

English and Simplified Chinese are display locales, separate from these portable contracts. `src/i18n` translates canonical English labels, descriptions and assumptions when rendering. Track/corner/vehicle IDs, enum values, units, source URLs, physical parameters and optimization fingerprints are language-independent. Language preference lives in its own browser-storage key rather than the study JSON or shared URL. User-authored names and imported prose are preserved; untranslated content falls back to its source. See the [internationalization extension contract](internationalization-v9.md).

`python tests/validate-schemas.py` uses the already installed Python `jsonschema` package to check all seven contracts, actual app data, forward/reverse lap exports, configured studies and deliberately invalid direction/range examples. It adds no application dependency.

## Track coordinates and provenance

`TrackDefinition.centerline` is a closed loop of samples in meters. Store the start point once, at `u = 0`; omit a duplicate endpoint at `u = 1`. Samples must be sorted by canonical `u`. The canonical direction is the documented normal direction. XY coordinates use a mathematical plane, with positive Y up. Rotate or reflect only the display, not the model.

Each sample carries half-widths measured from the centerline, elevation, and banking. Banking is positive when the left edge is lower than the right in canonical travel. A reversal swaps widthLeft/widthRight, negates the signed bank angle and changes signed curvature. Favorable physical banking therefore stays favorable.

`lengthM` defines the track's reference arc-length coordinate and must include the final-to-first segment. If a traced shape is scaled to a published lap length, state that in `modelNotes` and identify the sources. A scale match does not make the trace a survey. Missing elevation/banking must be explicit flat assumptions; approximate widths and elevations must be marked estimated.

Corner IDs identify physical corners: `T3` always identifies the same patch of road. `startU`, `apexU`, and `endU` are normalized canonical arc positions. A start greater than end denotes a corner crossing start/finish. Prefer nonoverlapping corner intervals. The reverse transform swaps start/end and maps every normalized coordinate through `(1 - u) mod 1`; derived corner intervals expose `startM`, `apexM`, `endM` in meters; handedness changes and encounter order is re-sorted.

## Editable racing lines

Each direction has independent base and candidate setups in `CircuitStudySession.setupsByDirection`. Per-corner values in `LineSetup.corners` are **additive adjustments**, keyed by physical ID. The engine adds them to global values and clamps to the public ranges. Braking effort applies on the approach to the corner's apex; throttle commitment applies from its apex toward the next apex, so these controls include their relevant straights.

The runtime policy assigns the exact compatible optimized result to `base` on study creation and restoration in both directions. Fresh candidates receive independent copies; restoring an existing study preserves its candidate experiments. `Reset baseline` restores only the active direction's searched reference. An explicit pinned comparison is session state and is replaced by the canonical result on restoration. Custom physical inputs without a matching record follow the documented generic-reference fallback rather than inheriting a stock search claim. This is an application policy over the existing v1 structure, not a schema migration; see [baseline-policy-v9.md](baseline-policy-v9.md).

| Parameter | Meaning |
| --- | --- |
| apexShift | Fraction of the corner span. Positive moves clipping later in selected travel. |
| entryWidth | Fraction of usable outside half-width to use at entry, from zero to one. |
| exitWidth | Fraction of usable outside half-width to use at exit, from zero to one. |
| lineBias | Small offset toward the physical inside of that corner. |
| brakeUtilization | Fraction of instantaneous available braking force used, 0.55 to 1. |
| throttleUtilization | Fraction of instantaneous available propulsion force used, 0.55 to 1. |

Braking/throttle utilization change force constraints and therefore actual simulated speed, braking onset, and lap time. They are not direct requests for a braking marker or throttle pickup position. `gripScale` is an optional global tire-grip sensitivity multiplier, default 1.

Vehicle half-width and a margin are removed from usable width. Entry, apex and exit anchors define a continuous periodic lateral-offset target. Close anchors from linked corners are blended. A constrained quadratic fit then minimizes discrete path bending while staying close to these targets. This removes artificial steering reversals caused by merely interpolating individual anchors. The fitting variables are lateral offsets; the track and its boundaries are fixed. Anchor positions are soft targets, rather than a promise that the exact clipping point must coincide with a specified coordinate. Editing one corner can affect its neighboring transitions, which is intended. Every new line is measured again: horizontal curvature comes from its XY geometry, while traveled distance integrates the actual XYZ cubic path. A supplied cross-slope changes height when a line moves laterally; the bounded bending fit includes this vertical contribution. The fit remains a geometric family, not a full three-dimensional minimum-time optimizer.

With axle parameters present, a bounded vehicle-aware initialization scores ten nearby families on a 4 m grid using the actual periodic speed solver. Candidates vary apex offset and a quadratic path-length penalty relative to bending; the original geometric fit is included as a reference. Power, mass, drive layout, grip, aero and force limits therefore influence the scored time and can change the selected family. Equal selected families for some configurations are legitimate. The search records its coarse reference/selected times, family parameters and candidate count. Those coarse times are not the final 1 m lap estimate, and the selected family is not claimed to be a global optimum.

The search uses default line controls. The user's global and corner edits apply afterward, preserving their spatial locality. Its result is cached by track identity, direction, physical vehicle values, grip and geometry options. Manual entry/apex/exit or pedal edits reuse that fit rather than scoring ten candidates per slider event; steering ratio is excluded from the physical cache key. The final shared periodic C2 trajectory, elevation and 1 m default integration remain unchanged. A mechanical brake/throttle utilization edit changes the speed solution while retaining the same path.

## Engine API

```ts
buildTrackGeometry(track, direction, options?) // OrientedTrackGeometry
defaultLineSetup(direction)                 // LineSetup
effectiveParameters(setup, cornerId)       // LineParameters
simulateLap(track, vehicle, setup, options?) // LapResult
compareLaps(track, vehicle, base, candidate, options?) // LapComparison
compareLapResults(memoizedBase, newCandidate) // LapComparison, avoids recomputing the baseline
sampleLapAtProgress(result, progress01)     // LapFrame
sampleLapAtTime(result, elapsedSeconds)     // LapFrame
resolveSteeringParameters(vehicle)         // SteeringModel, resolves explicit legacy defaults
estimateSteering(curvature1pm, parameters) // { roadWheelDeg, steeringWheelDeg }
configurationFromVehicle(vehicle, name?, id?) // complete VehicleConfiguration snapshot
validateVehicleConfiguration(input, profiles?) // canonical snapshot or descriptive error
applyVehicleConfiguration(base, configuration) // immutable profile; keeps the base ID
validateElevationProfile(input, track?)   // ElevationProfile or a descriptive error
applyElevationProfile(track, input)        // cloned TrackDefinition with heights and provenance
createElevationProfileTemplate(track)     // deliberately unverified profile template
elevationAt(profile, canonicalU)            // periodic shape-preserving height interpolation
```

`progress` always means fraction of the oriented reference centerline, so two different lines can be shown at the same physical location. `sM` in each lap sample is actual traveled distance on that particular line. `timeS` is integrated from the same simulated speed trace used for playback. Progress sampling uses track position; time sampling uses elapsed lap time and wraps at the finish line.

Section timing partitions the entire lap from each corner's oriented start to the next corner's start, including the following connector. The section times sum to the lap time. Entry, minimum and exit speeds refer to the physical corner interval. UI playback should share elapsed time between cars to show actual leads; aligned charts should use reference-track progress to compare the same physical locations.

## Vehicle and dynamics model

Vehicle power is wheel power. The engine uses the lower of a low-speed drive-force limit and power divided by speed, plus a driven-wheel grip fraction. Braking uses a mechanical deceleration limit and available combined tire grip. Tire lateral and longitudinal demand share a friction ellipse (a circle in the default aggregate model). Drag and rolling resistance oppose motion; road grade changes the longitudinal gravity component; banking changes lateral demand and normal load. Downforce and drag are proportional to speed squared.

In the axle model, front normal load is the non-aerodynamic normal load times the static front fraction, plus downforce times the front aero fraction, minus net road-contact longitudinal force times `cgHeightM / wheelbaseM`. Rear load is the remainder. Rolling resistance acts at the road plane; drag acts through the CG. These are quasi-static force/moment assumptions, not a pitch simulation. Lateral force is apportioned to satisfy steady yaw equilibrium at the static CG position. Each axle has its own friction circle, so unloading an undriven axle can still constrain propulsion if that axle must carry lateral force. FWD loses front normal load under drive; RWD gains rear normal load. AWD and braking use ideal allocation of available longitudinal grip. `driveGripFraction` represents usable driven-axle residual grip in this mode, not a second estimate of static axle weight.

The force solver finds the feasible propulsion/braking demand while recomputing longitudinal load transfer. The lateral cap also respects both axles. Reported `gripUsage` is the maximum actual axle friction-circle use, and the periodic feasibility checks include the finish seam. No left/right load transfer, tire load sensitivity, slip curves, differential/torque-vectoring calibration, transient suspension, aero stall, or actual ABS/TC controller is modeled. Generic parameter defaults are illustrative, not measured specifications for a GRID car. Independently editable drag and downforce do not imply that a real aero package can change one without the other.

The parameter catalog supplies names, units, UI steps and hard numerical bounds. Standalone configuration snapshots require all 16 numeric parameters plus drivetrain; non-finite, missing or out-of-range values are rejected. Wheelbase changes load transfer and steering; steering ratio changes only the displayed handwheel angle. Width reserves the road corridor; it does not automatically change the independently specified drag area. The brake input is the maximum mechanical wheel force divided by mass in m/s², not a pedal percentage or a guaranteed deceleration.

Technical references for the model assumptions are MathWorks [Vehicle Body](https://www.mathworks.com/help/sdl/ref/vehiclebody.html), which documents longitudinal balance and quasi-static axle normal loads with CG geometry and slope, and NASA [Modern Drag Equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/modern-drag-equation/), which gives the quadratic aerodynamic drag relation. The combined axle friction-circle approximation and bounded line-family search are this application's simplifications, not claims to reproduce those products' full vehicle/tire models.

The speed envelope is solved on a closed lap. Starting at local lateral limits, forward propulsion and backward braking passes monotonically reduce infeasible speeds until the finish/start junction and every segment meet the same constraints. Segment time is `2 * segmentLength / (startSpeed + endSpeed)`; lap time is the sum. Pedal estimates are reconstructed from required tire force after subtracting drag, rolling resistance and gravity. Thus coasting and maintaining speed can have different throttle values, and a downhill constant-speed segment can require brakes.

## Steering estimate

Steering is derived from the fitted racing line with a no-slip kinematic bicycle model:

\[
\delta = \arctan(L\kappa), \qquad \theta = i\delta.
\]

Here `L` is the resolved wheelbase in meters, `κ` is signed fitted path curvature in inverse meters, `δ` is the equivalent front road-wheel angle, and `i` is the steering ratio. The returned `roadWheelDeg` and `steeringWheelDeg` convert these angles to degrees. Positive values mean left in the selected travel direction; negative values mean right. The estimate is not clamped to an invented steering lock. The path is treated as a rear-axle-equivalent bicycle trajectory for this visualization; it does not resolve separate left/right front wheel angles.

| Generic profile | Wheelbase | Steering ratio |
| --- | ---: | ---: |
| Touring · RWD | 2.75 m | 14:1 |
| Momentum · FWD | 2.55 m | 15:1 |
| Formula · Aero | 3.10 m | 12:1 |

These values are declared illustrative assumptions, not specifications of a particular car. A missing vehicle field uses an explicit generic fallback: 2.70 m wheelbase or a 14:1 ratio. The lap's `steeringModel` records the actual resolved values, the method and sign convention, and whether any fallback was used. Steering ratio changes the displayed estimate only. With the new axle parameters present, wheelbase additionally changes physical longitudinal load transfer and can therefore change the speed solution and fitted line.

Playback calculates steering from its interpolated curvature, rather than interpolating an unrelated wheel animation. The telemetry plot and live wheel indicator therefore share the same physical progress/time cursor and sign. A screen coordinate system that rotates clockwise for positive CSS angles should render wheel rotation as `-steeringWheelDeg`.

This is a geometric steering estimate. Real steering also reflects tire slip angles, understeer/oversteer, chassis compliance, transient yaw response, and the driver's corrections; those are outside this model. Steering values can be useful for comparing the tightness and reversal of the selected paths, but they are not measured handwheel telemetry.

`DEFAULT_VEHICLE_ID` is `aeroFormula` for new/default sessions. This helper does not reorder the vehicle catalog or replace the explicit vehicle choice in a saved preset or shared study.

Model `point-mass-1.2.0` uses approximately 1-meter trajectory stations by default, with periodic C2 cubic interpolation. Map headings and 3D car orientation use its analytic tangent, including pitch. Five-point Gaussian integration measures each curved XYZ segment; time playback inverts its arc length. The bounded lateral fit stays on a physical approximately 4-meter grid, so increasing trajectory density does not weaken or amplify the fit. Curvature is estimated with a local quadratic geometry fit spanning approximately 16 meters independently of trajectory density. This prevents sub-meter trace/interpolation noise from being interpreted as distinct steering demands. The speed solver and pedals are then computed from that geometry; their signals are not cosmetically smoothed.

The model assumes dry constant grip, no traffic, no gearshift interruption and no thermal evolution. Version 1.3 resolves quasi-static front/rear normal loads and axle friction-circle limits; it does not model tire slip dynamics, oversteer, left/right load transfer, transient load transfer, actual ABS/TC control strategies, fuel use, suspension motion, detailed aero maps, or pedal slew rates. The resulting minimum-time point-mass controls can switch instantaneously and produce short throttle/brake pulses. Those brief pulses are idealized optimization artifacts, not literal pedal coaching. The useful interpretation is the broad acceleration/braking regions and comparative line/vehicle behavior. Vertical-curvature loading is optional and off by default because traced elevation rarely supports credible crest/dip forces. UI labels should call outputs **model estimates**, and numerical deltas should be compared only within the same model/vehicle/direction.

## Meaningful validation

Tests must check closed-loop continuity and feasible acceleration/braking, finite positive segment/lap times, lateral/combined grip bounds, reconstruction of total lap time, and actual changes after a per-corner edit. Reverse geometry tests compare corresponding physical points, widths and signed banking and check that corner IDs survive. Do not use hard-coded lap times as correctness claims.


## Elevation import and coordinate registration

`ElevationProfile` is separate from the lap result and preserves the existing v1 session/track contracts through optional additions. A profile is tied to `trackId` and `canonicalLengthM`, and its stations follow the exact layout's canonical `u`, independently of driving direction. `metadata.datum` identifies orthometric, ellipsoidal or local heights and names the reference. `metadata.registration` records the alignment method, the importer's `verified` attestation and notes. The software validates structure and plausibility; it does not independently certify alignment or survey accuracy.

A profile must contain self-contained `sources` objects supporting elevation, at least eight strictly ordered finite stations beginning at zero, no duplicate endpoint at one, no interval larger than 20% of a lap, and no interval steeper than 35% grade. Track identity and length must match. These guards catch mismatched layouts, missing units and broken closing seams; they do not turn uncertain measurements into a survey. Optional `resolutionM` and `verticalAccuracyM` retain source limitations. Vertical units are always meters, and heights must stay within −12000 to 12000 m to reject unit/datum errors and unsafe rendering magnitudes.

`applyElevationProfile` is immutable. It evaluates periodic shape-preserving heights onto the centerline, attaches the full profile, merges its sources and updates elevation quality. It replaces obsolete flat-elevation notes while preserving the separate banking assumption. `buildTrackGeometry` evaluates attached profile stations directly before its symmetric physical smoothing. Reversing direction preserves the same physical heights and changes the sign of longitudinal grade. `includeElevation:false` flattens road heights for controlled sensitivity comparisons. Grade changes gravity, available grip and the projected horizontal speed used for lateral demand; measured XYZ distance changes traveled length and timing. Optional vertical-curvature loading remains disabled by default.

The template exporter deliberately sets `registration.verified:false` and has no sources. Populate and register its heights before import; an unchanged flat placeholder is rejected. Reference layouts whose geographic registration is uncertain stay explicitly flat, even when regional DEM coverage exists. A DEM describing bare earth is also not automatically a surveyed paved racing surface, bridge deck or curb.

`TrackDefinition.georeference` is an optional future DEM registration contract: named horizontal CRS, affine local-to-projected coefficients `[a,b,c,d,tx,ty]`, registration quality, source IDs and optional accuracy. It means `easting=a*x+b*y+tx` and `northing=c*x+d*y+ty`. An affine registration is a declared transform; it is not inferred from a track name or nominal length. Vertical datum conversion and exact historical-layout registration must be resolved before creating an importable elevation profile.

## Distance board contract

`TrackDefinition.distanceBoards` is optional. Omission requests conventional modeled approach boards, while an empty array explicitly requests none. Authored boards carry a stable ID, physical corner ID, travel direction, displayed distance in meters, quality and optional source IDs. `side` is left or right in selected travel. Optional `canonicalU` records an exact observed physical board location; otherwise its distance is measured upstream from the oriented corner entry. An authored array is direction-specific and is never mirrored as if opposite-direction boards had been surveyed. Modeled placements remain labeled as modeled in provenance.

## Timing-sector contract

Optional `TrackDefinition.timingSectors` defines one to 32 timing sectors independently of the existing per-corner analysis sections. Each stores a stable physical ID, label, canonical `startU` and `endU`, quality and optional source IDs/note. Endpoints lie in `[0,1)`; zero can close a lap, and a start greater than end wraps over the finish seam. Runtime validation requires a contiguous non-overlapping full-lap partition and unique IDs. Reversal keeps physical sector IDs, swaps their endpoints and reverses encounter order. An estimated study split must retain its label/provenance; it is not an assertion about official timing loops. Sector elapsed/completed times use the existing continuous lap interpolation, and map/minimap division lines use these same physical stations.

## Friction-circle telemetry

Model `point-mass-1.3.1` adds optional `LapSample.friction`, inherited by `LapFrame`, without changing the numerical speed solver or line fitting. Newly calculated laps include `FrictionSnapshot`; old v1 exports remain valid when it is absent. `frictionAtFrame(frame)` returns the snapshot or `null` for historical data that cannot support a faithful reconstruction. The snapshot is held for the current integration segment, exactly like the reconstructed pedal commands. Time playback, progress scrubbing, pause and direction changes therefore share the same force state.

Each `FrictionCircleDemand` contains normalized longitudinal and lateral tyre-force components and their Euclidean magnitude, `utilization`. The normalization is `Fx / (μFz)` and `Fy / (μFz)` for the selected total/front/rear circle. Positive longitudinal means driving and negative means braking; positive lateral means left in the selected travel direction. A radius of one uses the model's current grip capacity. Values above one are retained for diagnostics instead of being silently clipped.

The whole-car force readouts are `tireLongitudinalMps2`, `tireLateralMps2` and `availableGripMps2`, meaning force divided by total vehicle mass. Divide by 9.80665 for G units. Longitudinal tyre force is reconstructed as net vehicle acceleration plus aerodynamic drag, rolling resistance and grade gravity. Consequently, holding constant speed uphill still requires positive longitudinal tyre force. Lateral tyre force includes the road-bank support term and need not equal the uncorrected kinematic lateral acceleration.

For axle-enabled profiles, front/rear normal loads include the actual longitudinal tyre demand. FWD or RWD places positive drive force on its driven axle; braking and AWD use the same ideal available-grip allocation as the solver's grip diagnostic. Snapshot `utilization` equals the maximum axle utilization and the existing sample `gripUsage`; `total.utilization` can be smaller when one axle is already saturated. The total vector is the combined force envelope, not a claim that spare total grip is transferable to the driven axle. Profiles that omit axle parameters produce a new aggregate snapshot with only the total circle.

This visualizes the application's idealized tyre-force budget. It does not estimate slip angle, drift angle or actual combined-slip tyre behavior. The distinction is discussed in Brach and Brach's primary research paper, [The Tire-Force Ellipse (Friction Ellipse) and Tire Characteristics](https://saemobilus.sae.org/papers/tire-force-ellipse-friction-ellipse-tire-characteristics-2011-01-0094), SAE 2011-01-0094: idealized circles are useful for explaining combined force limits, while nonlinear tyre behavior depends on slip variables absent from this model.


## Optimized setup catalog (v1)

`optimized-setups.v1.schema.json` defines a versioned per-track, per-stock-car, per-direction catalog. Each record carries exact physical input fingerprints, original/global/joint setups and times, a separately labeled historical-model reference, search budgets/counts, and fine-grid plus continuous trajectory acceptance. Fingerprints invalidate cached results when physical track or vehicle data change; model and optimizer versions identify solver/search changes. They are deterministic cache identities, not authentication signatures.

The build automatically runs `scripts/optimize-tracks.ts` for missing or stale combinations. The runtime imports only the generated seeds and metadata, so no long optimization runs in a visitor's browser. The existing study schema already represents the resulting Global values and additive Section adjustments. `LapResult.curvatureMethod` is optional for old archives and distinguishes `trajectory` from `legacy-fitted` results.

## Reading earlier sessions

SmartRace writes new studies, vehicle configurations and elevation profiles under the `smartrace-` prefix. Version 1 files exported before the rename still pass through the same validators. The reader checks existing browser preferences on this origin if a key has no current value. Changes save under the new name and leave the earlier entries intact. Study links still use the original URL structure. A different origin cannot read another site's browser storage.
