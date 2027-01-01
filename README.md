# SmartRace · Circuit study lab

[Inspect the Yas Marina T6 braking zone](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&at=2395&panel=pace&turn=T6&year=2024&channel=wheel) · [Illustrated study (PDF)](public/optimization/SmartRace-Physics-and-Racing-Lines.pdf) · [Vehicle and qualifying data](docs/pace/README.md) · [222 optimized laps](docs/optimization/benchmark-summary.md)

Choose **2025**, **2026** or **2027** in the circuit picker to see the grands prix in calendar order. The [season study](docs/pace/season26/README.md) adds 20 circuits and covers the 2025 and 2026 races plus the announced 2027 schedule. The 2027 entries use the latest available layouts. [Open any of the new laps](docs/pace/season26/results.md), [download the circuit guide](public/optimization/SmartRace-Grand-Prix.pdf) or try the [Monaco tunnel](https://smartrace.xiaotianfanx.com/?view=driver&track=monaco-gp&car=aeroFormula&at=1520) and [Suzuka crossing](https://smartrace.xiaotianfanx.com/?view=driver&track=suzuka-gp&car=aeroFormula&at=2505). Each car has independent forward and reverse solutions. Only the racing direction has real qualifying comparisons.

Select a turn in the Formula replay and use **Turn telemetry** to open a qualifying lap at that corner. The button shows whose lap you will see. On 29 layouts you can compare an individual driver's trace with your line. For the field, open **Model / sources** and choose **Compare by distance**. Pick a corner, scrub through the speed, gear, throttle, brake switch, DRS or steering estimate, then jump to the same point in the replay. The strip underneath shows the car and the asphalt edges. It distinguishes a side favoured in qualifying from a prediction based on the bends. **Inspect track use** is available on routes without a qualifying curve.

On the 20 new circuits, open **Model / sources** and expand **Check this lap against Q2**. Each row shows your time and peak-speed gaps to another set of qualifying laps from that race weekend. These laps stayed out of the search. [See the setup and line checks](docs/pace/season26/results.md#does-the-result-carry-over-to-q2).

At Yas Marina, **Formula · Aero** reaches 330.6 km/h and completes a dry lap in 1:22.064. The reference field of 18 Q3 laps from 2023–25 had a median peak of 328 km/h and a median time of 1:22.894. Use [Model / sources](https://smartrace.xiaotianfanx.com/?track=yas-marina-gp&car=aeroFormula&panel=pace&timing=q3) to compare the car with a particular season. The 2026 data show how the field changed under different regulations.

Use **Follow this channel in 3D** to watch the selected driver or field alongside the car. Both readings use the same roughly 20 m track sections. Select the readout to return to the chart. At [Yas in 2025](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&panel=pace&turn=T6&at=2395&field=q3&year=2025&channel=braking), **Try NOR 2024 fit** applies an earlier driver's inputs without changing the reference year.

**Try the new circuits**

* [Albert Park, Turn 3](https://smartrace.xiaotianfanx.com/?view=map&track=albert-park-gp&car=aeroFormula&panel=pace&turn=T3&at=1105&year=2025&channel=speed). Choose **Try rounder line**. The Formula car carries 130.1 km/h through the corner instead of 117.7 km/h, yet takes 0.401 s longer over the lap. Restore the previous candidate and compare the two approaches with Lando Norris’s qualifying lap.
* [Las Vegas, final chicane](https://smartrace.xiaotianfanx.com/?track=las-vegas-gp&car=aeroFormula&view=map&panel=pace&year=2024&turn=T15&channel=speed). Check Russell’s braking point, then try his editable setup. The table explains when the model assigns a slowdown to the adjacent turn.
* [Suzuka, Degner](https://smartrace.xiaotianfanx.com/?view=onboard&track=suzuka-gp&car=aeroFormula&at=2450). Follow the road under the return leg of the figure eight. Both decks use the same elevation data as the solver.
* [Zandvoort, Hugenholtz](https://smartrace.xiaotianfanx.com/?track=zandvoort-gp&panel=surface&at=850&car=aeroFormula). Inspect the bank under your line and across the road, then choose **View this point in 3D**. The outside edge is nearly 19° here. See the [measurements and limitations](docs/reference/surfaces.md).
* [Madrid, La Monumental](https://smartrace.xiaotianfanx.com/?view=chase&track=madrid-gp&car=aeroFormula&at=2520). Bank into the long right-hander. Madrid’s reference is from 2026. The simulation uses the earlier Formula car.

In **Model / sources**, **Compare the two lines** shows the lap time, use of the track edges and agreement with an onboard lap for the default and quickest verified Formula lines. **Try fastest line** loads the quicker setup. **Apply optimized** returns to the default.

**Experiments with the original circuits**

* [Inspect the straight at Yas](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&at=1880&panel=pace&after=T5&year=2024&channel=wing). The dry Formula default reaches 330.6 km/h. In vehicle configuration, **Wing closed** and **Test on this line** isolate the effect on the same path. You can discard the draft.
* [Take a different arc through T1](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&at=269&panel=pace&turn=T1). **Try rounder line** raises minimum speed here by about 10 km/h and costs 0.23 s per lap. You can also place the car at a specific station and test whether the new line is feasible.
* [Compare GT3 timing at Spa](https://smartrace.xiaotianfanx.com/?track=spa-francorchamps-gp&car=touringRWD&panel=pace&year=2026&session=2&timing=1). Use **Other timing lines** to see why changing a split can change sector times on an identical lap.

[See the Formula wheel at 42°](https://smartrace.xiaotianfanx.com/?view=driver&track=cota-gp&car=aeroFormula&at=680&lens=42) · [Brake uphill at Spa in the GT](https://smartrace.xiaotianfanx.com/?view=driver&track=spa-francorchamps-gp&car=touringRWD&at=914&lens=42) · [Drive the Cup at Yas Marina](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=momentumFWD&at=3700&lens=42)

Press **Play** to hear the car. Use the speaker or **M** to mute, then open the arrow beside the speaker for the [stereo mixer](docs/drive-3d.md#replay-sound). Engine, rolling noise, brake bite, tyre scrub, the crowd and the other car follow the replay.

Open **View and livery** to adjust pitch in any 3D view. **Onboard** looks straight down the centre of the car. In **Driver** and **Onboard**, turn off **Halo** for an unobstructed Formula view. The Driver lens defaults to 59°. The **Graphics** menu lets you choose WebGL for full materials and photos, or CPU for simpler shading on the same track and vehicle meshes. **Auto** detects common software renderers. Camera settings, graphics and audio levels stay in this browser.

[Open the track map](https://smartrace.xiaotianfanx.com/?view=map) · [Ride through Austin](https://smartrace.xiaotianfanx.com/?view=driver&track=cota-gp&car=aeroFormula&at=680) · [Inspect the GT](https://smartrace.xiaotianfanx.com/?view=orbit&track=yas-marina-gp&car=touringRWD&at=4180)

[Try the Formula onboard camera](https://smartrace.xiaotianfanx.com/?view=onboard&track=spa-francorchamps-gp&car=aeroFormula&at=819) or [try the centred GT camera](https://smartrace.xiaotianfanx.com/?view=onboard&track=spa-francorchamps-gp&car=touringRWD&at=819). Both cameras share the lap clock and work in fullscreen.

[Browse the 37 layouts by cockpit view](docs/circuit-index.md) and open each corner in either direction. The index includes chase and orbit views of other parts of each circuit.

[Vehicle measurements and design references](docs/reference/coachwork.md) include pairs of Blender renders at a common scale.

[Check the six photographic viewpoints](docs/reference/registration.md) or [compare overall car proportions](docs/reference/coachwork.md) with matched Blender side views and the dimensions measured on the replay meshes. Try the [Formula profile](https://smartrace.xiaotianfanx.com/?view=orbit&angle=side&track=cota-gp&car=aeroFormula&at=680) and [GT overhead](https://smartrace.xiaotianfanx.com/?view=orbit&angle=top&track=cota-gp&car=touringRWD&at=680).

SmartRace is a persistent, bidirectional circuit study app. It combines reconstructed track geometry and elevation, editable racing lines, a deterministic vehicle model, synchronized map/3D playback and distance-aligned pedal traces.

[![Austin from the Formula cockpit](public/austin-cockpit.jpg)](https://smartrace.xiaotianfanx.com/?view=driver&track=cota-gp&car=aeroFormula&at=680)

This native Three.js render shows the optimized study at 680 m with the virtual line hidden. The web app adds a minimap, pedal meters, timing and playback controls. Try **3D → Driver** to follow the lap or **Orbit** to inspect the car. Use the sliders button for paint, patterns and camera options. Double-click the road to enter fullscreen. With the 3D view focused, press **F** to toggle fullscreen or **Space** to play and pause.

The repository contains [three editable cars and 37 circuit layouts](models), the [Blender build and review tools](tools/README.md), and versioned [web assets](public/drive). See the [replay guide](docs/drive-3d.md) for track sources, model limits, screenshots and measured preparation times.

## Run and build

```sh
npm install
npm run dev
npm test
npm run build
```

Vercel deploys the `master` branch to [smartrace.xiaotianfanx.com](https://smartrace.xiaotianfanx.com/). The build writes `dist`. Fonts and textures are served locally. Study data and named presets stay in the browser. Import or export JSON to move a setup to another device or use a URL-fragment study link. Each domain has its own local storage.

## Architecture

- `src/data/`: track definitions, source provenance and direction-specific corner guides.
- `src/model/schema.ts`: stable TypeScript data contract.
- `src/model/engine.ts`: geometry orientation, bounded line generation, closed-lap speed solving, interpolation and section comparison.
- `src/model/vehicles.ts` holds dry qualifying presets for a one-make hatchback, a front-engine GT3 and a ground-effect Formula car.
- `tools/pace/` and `scripts/pace-search.ts` fit driver behaviour and generate and verify the spatial paths offline.
- `src/lib/persistence.ts`: versioned session validation, safe imports, browser persistence and URL encoding.
- `src/lib/optimizedDefaults.ts`: canonical searched baselines, restored-session normalization and candidate-preserving configuration changes.
- `src/i18n/`: English/Simplified Chinese display translation, language preference and content dictionaries.
- `src/components/`: SVG map, parameter inspector, section timing, playback, telemetry and drawers.
- `public/schema/`: portable JSON Schema contracts for tracks, vehicles, studies, guides and model results.
- `docs/schema.md`: coordinates, direction transforms, units, parameter semantics and dynamics assumptions.
- `src/data/NOTICE.md`: source and licensing attribution.

Track IDs and physical corner IDs remain stable when direction changes. A reverse study swaps left and right, reverses the corner order and solves the entire lap again. Both directions keep independent baseline and candidate setups. Section timing partitions the lap and includes the connector following each corner. This makes exit-speed benefits visible beyond the corner itself.

The map uses metres and positive Y up. It draws the two pavement edges from the widths used by the solver, including changes within each turn. Zoom in to inspect the racing line against them. The car symbol stays the same size on screen for visibility. Wide viewports rotate the map to fill the available space while preserving handedness. Cars share elapsed time. Plots share physical track progress, so traces can be compared at the same location even when the cars complete the lap at different times.

## Included layout references

| Dataset | Reference length | Canonical direction | Physical bend labels |
| --- | ---: | --- | ---: |
| Historic Sport / motorcycle route | 4,218 m | Counterclockwise | 16 |
| Post-2008 GP route | 4,078 m | Clockwise | 13 |
| SCCA Runoffs route | 4,171.413 m | Clockwise | 15, including 6a |
| Indianapolis F1, 2000–2007 | 4,192 m | Clockwise | 13 |
| Autódromo Internacional do Algarve, F1 2020–2021 | 4,653 m | Clockwise | 15 |
| Circuit of the Americas GP | 5,513 m | Counterclockwise | 20 |
| Brands Hatch modern GP | 3,916 m | Clockwise | 9 numbered corners + 2 named bends |
| Hockenheimring GP, 2002 onward | 4,574 m | Clockwise | 17 |
| Istanbul Park GP | 5,338 m | Counterclockwise | 14 |
| Circuito de Madrid Jarama-RACE, modern full circuit | 3,850 m | Clockwise | 13 study bends |
| Circuit Mont-Tremblant full GP | 4,260 m | Clockwise | 15 |
| Red Bull Ring GP | 4,326 m | Clockwise | 10 |
| Sepang International Circuit GP | 5,543 m | Clockwise | 15 |
| Circuit de Spa-Francorchamps GP | 7,004 m | Clockwise | 19 |
| Yas Marina GP, 2021 onward | 5,281 m | Counterclockwise | 16 |
| Yas Marina GP, 2009–2020 | 5,554 m | Counterclockwise | 21 |
| Silverstone GP | 5,891 m | Clockwise | 18 |
| Albert Park Grand Prix Circuit | 5,278 m | Clockwise | 14 |
| Shanghai International Circuit | 5,451 m | Clockwise | 16 |
| Suzuka Circuit | 5,807 m | Clockwise | 18 |
| Bahrain International Circuit | 5,412 m | Clockwise | 15 |
| Jeddah Corniche Circuit | 6,174 m | Counterclockwise | 27 |
| Miami International Autodrome | 5,412 m | Counterclockwise | 19 |
| Autodromo Internazionale Enzo e Dino Ferrari (Imola) | 4,909 m | Counterclockwise | 19 |
| Circuit de Monaco | 3,337 m | Clockwise | 19 |
| Circuit de Barcelona-Catalunya | 4,657 m | Clockwise | 14 |
| Circuit Gilles-Villeneuve | 4,361 m | Clockwise | 14 |
| Hungaroring | 4,381 m | Clockwise | 14 + 2 study bends |
| Circuit Zandvoort | 4,259 m | Clockwise | 14 |
| Autodromo Nazionale Monza | 5,793 m | Clockwise | 11 |
| MADRING (Madrid) | 5,414 m | Clockwise | 22 + 2 study bends |
| Baku City Circuit | 6,003 m | Counterclockwise | 20 |
| Marina Bay Street Circuit | 4,927 m | Counterclockwise | 19 |
| Autódromo Hermanos Rodríguez | 4,304 m | Clockwise | 17 |
| Autódromo José Carlos Pace | 4,309 m | Counterclockwise | 15 |
| Las Vegas Strip Circuit | 6,201 m | Counterclockwise | 17 |
| Lusail International Circuit | 5,419 m | Clockwise | 16 |

The GP dataset follows the 2009 iRacing reference map's 13 physical labels; other documents group the route as 12 turns. The stable ID `indy-gp-historic` is retained for schema compatibility and refers to the post-2008 route, not the 2000–07 F1 double-hairpin route.

Published maps and GPS traces supply the base layouts. Widths and transitions are estimates. The solver and Blender share the same ribbon, including the wider Yas hairpin, the cambered Yas Turn 9 and the Indianapolis oval sections. The 33 non-Indianapolis references include estimated elevation. Indianapolis retains a level centreline. See [circuit research](docs/circuits/RESEARCH.md) and [attribution](src/data/NOTICE.md) for layout eras and source limitations.

## Model interpretation

The periodic lap solve uses actual trajectory length and curvature, wheel power, axle friction circles, longitudinal load transfer, grade and banking. Downforce increases normal load with a diminishing gain in grip. Formula has track-dependent drag reduction. Changes in turn placement can move braking and change the speed reached on a later straight.

The [offline search](docs/optimization/README.md) fits a periodic quintic control polygon for each car and direction. Timing, pedal demand and steering in the replay come from a new dynamics solve. [Qualifying references](docs/pace/README.md) describe a distribution of dry laps. In the 50 cases with a quicker validated alternative, use **Try fastest line** to compare it with the default.

The model omits traffic, slipstream, battery deployment, transient tyre behaviour, shift interruptions and mechanical suspension dynamics. The curves support comparisons within a study. Never use the displayed braking points for real-world driving.

## Optimized baselines

Every compatible track × car configuration × direction uses the current validated optimization result as its canonical baseline (优化基准). A new study starts with separate baseline and candidate copies of that result, so its initial lap delta is zero. Restoring a local session, named preset, shared link or imported study refreshes both searched baselines from the current catalog while preserving candidate experiments. This runs on every restore, including for existing users and future catalog updates.

**Reset baseline** restores the active direction's searched result without changing its candidate or the other direction. **Set as baseline** temporarily pins the candidate for comparison; restoring that study reapplies the canonical searched baseline. **Reset direction** restores the complete candidate seed, while **Reset section** restores only its searched corner adjustment. Custom vehicle physics or imported elevation require an exact matching search to qualify as optimized; otherwise an explicit reset uses the generic reference. The Model drawer retains original/global/joint search comparisons and an **Original parameters** action. See the [baseline policy](docs/baseline-policy-v9.md) for eligibility, custom-study behavior and integration helpers.

## English and Chinese

The header's language control switches the interface between English and Simplified Chinese (简体中文), including track search, driving guidance, telemetry labels, vehicle settings, provenance and validation feedback. The browser remembers an explicit choice; without one, a Chinese primary browser language selects Chinese and other primary languages select English. Language is a display preference: exported schemas, stable IDs, physical data, optimized setups and user-authored names retain their original values.

New UI and dataset prose use canonical English source keys with Chinese display dictionaries. [Internationalization and its extension contract](docs/internationalization-v9.md) describes the provider, dynamic messages, accessible labels, bilingual search and coverage checks.

## Extending the track library

For the 20 calendar additions see the [offline build stages](scripts/pace-calendar.sh), [circuit inputs](data-sources/season26) and [measurement notes](docs/pace/season26/README.md). Their longitudinal coordinates start at each timing line. The starting grid may sit on either side of it.

1. Add a source-backed `TrackDefinition` with a closed, ordered centerline and explicit data quality flags. Do not duplicate the start point at `u = 1`.
2. Add stable physical corner IDs and canonical entry/apex/exit positions. Record a source for layout, length and numbering separately where needed.
3. Optionally add `entry`, `apex`, `exit` and `gain` guidance for both travel directions, clearly distinguishing sourced facts from inferred reverse-driving advice. Otherwise the inspector uses calculated corner metrics and generic geometric advice.
4. Add the definition to the registry. Track length, corner count, orientation and result units are data-driven.
5. Add Chinese display translations for its names, corner labels, guides, provenance and model notes, plus bilingual venue/layout search aliases. Keep the source data and stable IDs unchanged; follow the [locale extension contract](docs/internationalization-v9.md).
6. Validate the definition against the public schema and the geometric invariants in `docs/schema.md`; run the numerical feasibility and translation coverage tests.
7. Follow the [authoring steps](docs/optimization/README.md). Regenerate the road inputs, direction-specific guidance and straight-line windows. Run the optimizer, bake the lap files and check the Blender assets for each affected layout. Production builds reject a stale or incomplete catalog.

The researched import is reproducible from `data-sources/circuits/*/manifest.json` with `python scripts/import-circuits.py` (Python dependencies are pinned in `scripts/requirements-circuits.txt`). The script performs no network requests. It emits the application data, import report and public source/data downloads. Public source wrappers carry their canonical output `trackId` for joining to the track registry. Original raw coordinates, elevation traces, registration assumptions and source licenses are retained. New tracks can use the same schemas and engine without altering playback or UI contracts. Future calibrated vehicle profiles can replace the generic profiles while preserving saved setup structure. Breaking changes require a new schemaVersion and an explicit migration.

## Verification

Numerical tests cover closed-loop consistency, acceleration/braking feasibility, combined grip, boundary clearance, total/section time reconstruction, reverse-coordinate correspondence and actual effects of edits. Persistence tests cover versioned round trips, Unicode names, ranges, unknown IDs and malformed imports. Baseline tests cover all installed combinations, old-session normalization and exact physical eligibility. Locale tests check shipped content, dynamic placeholders, language preference and bilingual track search. Release-specific browser evidence belongs in the QA records; automated coverage does not establish visual fit or live interaction behavior.

See [3D replay, reconstruction sources and benchmark scope](docs/drive-3d.md).
