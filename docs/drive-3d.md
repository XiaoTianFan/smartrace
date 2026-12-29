# Smartplay driving replay

[Open the driver camera](https://smartrace.xiaotianfanx.com/?view=driver) · [Chase camera](https://smartrace.xiaotianfanx.com/?view=chase) · [Orbit](https://smartrace.xiaotianfanx.com/?view=orbit) · [Track map](https://smartrace.xiaotianfanx.com/?view=map)

Choose **3D**, then **Driver**, **Chase** or **Orbit**. In Orbit, drag to rotate, pinch or use the zoom buttons to move closer. Use the arrow keys and plus or minus with the viewport focused. Home resets the camera. Use the sliders button in the top right to change the lens, reduce camera movement, hide the virtual line, change the telemetry overlay, or adjust the center halo post. To compare setups, show the baseline and edit the candidate. The two cars separate according to elapsed model time. The ghost fades at overlap and at long range.

Use the expand button, double-click the road, or focus the 3D view and press **F** to toggle fullscreen. **Space** starts and pauses playback when the 3D view has focus. In fullscreen, the timeline fades after 2.6 seconds of inactivity while playing. Move the pointer, tap the view or use the keyboard to bring it back. The same expand button or **Escape** returns to the studio. Where native fullscreen is unavailable the view expands within the page.

With camera motion enabled, the driver looks about half a second along the solved line, with a preview distance of 7 to 42 m. Grade and bank are measured relative to the current car pose. The lens and head position also respond to modeled speed, acceleration and steering. Seeking uses the same calculations as uninterrupted playback. Disable motion or enable system reduced motion for a fixed eye point.

The Formula car has a rotating wheel display. The GT and cup hatch have fixed instrument clusters and separate steering controls. Green LEDs indicate throttle and orange-red LEDs indicate braking. The screen reports modeled speed, steering and both pedals. The simulator does not supply a gearbox or engine-speed channel. Each car has six starting color schemes and three editable paint channels. Choose Sweep, Twin stripes or Two-tone. The two additional patterns use coordinates fixed to the bodywork and preserve the original sculpted trim. Paint preferences are saved separately from study data on the current browser origin.

The gloves stay on the grips in ordinary bends. At larger steering angles, as at [Turn 3 in Austria](https://smartrace.xiaotianfanx.com/?view=driver&track=red-bull-ring-gp&car=touringRWD&at=1264), the lower hand releases first, followed by the upper hand. For each additional half turn, the animation checks whether the same steering excursion reaches 144° into that turn. The hands and sleeves return to the same pose when scrubbing across a lap boundary. The animation interprets the simulated steering channel. The wheel and its display rotate by the full modeled angle.

On tall screens the camera reveals the column, suit and knee panels below the wheel. The open car has a recessed carbon tub. In the two enclosed cars, the glass reflects the dashboard and its vents. Blender traces the reflection from the driver's eye. Its strength follows the viewing angle and sun. The reflected shapes stay fixed on the glass, so the map omits the moving controls and hands.

## See a particular corner

The [illustrated circuit index](circuit-index.md) includes links for every installed layout, with two directions and three cameras. Open **Widths** beside a layout to inspect its road, kerbs and runoff or jump to a specific turn. The [complete measurements](reference/sections.csv) cover both sides at entry, apex and exit for 261 mapped bends. They describe the modeled cross sections after local widening, tapering and pit-lane transitions.

Links accept `view`, `track`, `car`, `dir` and `at`. The last value is a distance in metres along the selected direction. Without `dir=reverse`, the link opens the forward lap. Simply following a corner link leaves the last saved study intact. An explicit shared study hash takes precedence. A camera link does not change paint or instrument settings.

For a repeatable exterior view, choose an angle in Orbit or add `angle=side`, `front`, `rear`, `top` or `quarter` to an Orbit link. The view stays relative to the car as you move along the course. The [coachwork notes](reference/coachwork.md) include fixed-scale side views, vehicle dimensions and sources.

[![GT approaching Eau Rouge at Spa](screenshots/replay/spa-cockpit.jpg)](https://smartrace.xiaotianfanx.com/?view=driver&track=spa-francorchamps-gp&car=touringRWD&at=819)

| [Austin · Formula](https://smartrace.xiaotianfanx.com/?view=orbit&track=cota-gp&car=aeroFormula&at=680) | [Yas Marina · GT](https://smartrace.xiaotianfanx.com/?view=orbit&track=yas-marina-gp&car=touringRWD&at=4180) | [Silverstone · Hatch](https://smartrace.xiaotianfanx.com/?view=orbit&track=silverstone-gp&car=momentumFWD&at=3463) |
| --- | --- | --- |
| ![Formula in teal and gold](screenshots/replay/austin-orbit.jpg) | ![GT with twin stripes](screenshots/replay/yas-orbit.jpg) | ![Hatch with two-tone paint](screenshots/replay/silverstone-orbit.jpg) |

These are [native Three.js renders](../scripts/review) from the shipped meshes and replay files, supersampled at 2560 × 1440. They show examples of paint choices. HTML controls, the CSS overlay and virtual guides are omitted.

## What is reconstructed

The 17 installed layouts follow the study's centerlines, available elevations and timing. Driving in reverse keeps scenery in the same world coordinates. Trackside structures, painted areas and kerb dimensions are visual estimates. The cars are original studies of an open single-seater, a rear-drive GT and a compact front-drive hatch. They have distinct bodies, driver positions and suspension or cage detailing.

The 11 venues outside Indianapolis and Yas Marina use [Copernicus GLO-30 elevations](../tools/circuits/elevation-sources.json) and an [ESA WorldCover 2021 Sentinel-2 composite](../tools/circuits/landcover-sources.json) for the distant landscape. The scripts register the terrain to the study, filter the data and transition from the authored circuit to the surrounding land. The measured surface includes buildings and vegetation. Its 30 m scale cannot resolve track edges. Indianapolis and Yas Marina use locally modeled surroundings. See the [data credits](../public/NOTICE.txt).

On the [2000 Indianapolis GP bend](https://smartrace.xiaotianfanx.com/?view=driver&track=indy-f1-2000&car=aeroFormula&at=3470) and the historic GP variant, the road widens to at least 18.29 m and reaches a visual cross-slope of 9°12′. Transition lengths are estimates. The camera, comparison car and guides follow this surface. The archived Indianapolis physics and telemetry still assume level banking. The Sport and SCCA layouts bypass that bend.

The [pit-building study](reference/paddocks.md) records the photographic references and major differences between start straights. The [safety study](../models/scenery/Safety.blend) contains the folded rails, strapped tyre stacks and barrier panels. Cycles bakes the detail into tileable textures before deployment.

The reference notes cover [Europe](reference/europe.md), [the Americas](reference/americas.md) and [Asia](reference/asia.md). These cite circuit operator information, official series material, period photographs, guide frames, aerial views and plans where available. Source coverage varies by sector and historical year. The assets do not establish surveyed dimensions, continuous onboard-video alignment, laser-scan fidelity or real driver telemetry. See also the [track data notice](../src/data/NOTICE.md).

The [clearance report](reference/clearance.json) checks the shipped, compressed road mesh against the one-metre display grid at five lateral positions within the solver's width. It also tests the space above the road for obstructions. The two entries with a visual banking correction have a `displayBankDeg` field. The result measures internal alignment and says nothing about real-world survey accuracy.

## Runtime

The Vite production build needs Node and the root lockfile. No Blender, native geometry tools, database or third-party asset requests are required on Vercel. Content hashes in the output paths let unchanged cars, layouts, replays, probes and textures stay cached across deployments. The app requests the selected car and circuit only in the 3D view. It can render a simplified SVG scene without WebGL 2.

* The [offline tools](../tools/README.md) construct editable Blender files, bake contact shading, export glTF and compress geometry using Meshopt. The browser binds named wheel, sleeve, hand, steering and body nodes. Paired hands and wheels can share geometry while keeping their own animation controls. A shared rear-facing camera feeds the mirrors.
* The [wheel display](../src/three/instrument.ts) uses a single 1024 × 256 glyph sheet. A change in speed, steering or pedal travel updates four numbers in the material, avoiding a redraw and upload of a 320 × 194 RGBA image (248,320 bytes). The physical LEDs remain separate. In fullscreen the hidden section list, setup inspector and charts pause their frame updates and catch up when you return.
* The circuit's distant shadows use [precomputed sunlight](../tools/circuits/sun.py) from the Blender scene. The selected layout needs one field, typically 118 kB. The renderer blends the direct sunlight on the ground with a higher resolution, moving shadow near the car. Sky lighting and reflections are independent. User-imported elevations skip this field because its surface would no longer line up.
* The driver, rear feed and sunlight render separate lists of visible triangles. The racing line refreshes its bounds on edits. In the cockpit, surfaces behind every possible eye position are skipped. Rear wheel detail is also hidden in the cockpit, with the shadow geometry still rolling. Orbit and the ghost still have access to the entire body. Resolution scales during playback and restores detail on pause.
* The web renderer tests the oriented bounds of static interior parts, including the lower suit, against the clip planes. The glass uses the original window mesh with one extra transparent draw in enclosed driver views. The reflection needs no additional scene camera or rendering pass.
* [Packing](../tools/blender/pack.mjs) ambient occlusion into one channel and fabric coordinates into normalized integers reduces the three GLBs from 11,845,532 bytes with standard Meshopt compression to 9,675,432 bytes. A comparison of the decoded models found identical positions, normals, indices and ambient occlusion. Fabric UV rounding moved the sample by at most an eighth of a texel.
* Each vehicle GLB has six simplified shadow casters, derived offline from the original surfaces. They follow the body, steering and wheel rotation. In the Formula cockpit the body and four wheel casters contain 9,727 triangles, down from 164,632 in their source geometry. Simplifying a shadow can change individual shadow pixels. The 1,024-pixel sun map spans 68 m in Driver, 36 m in Chase and 14 m in Orbit. This gives the closest view a 13.7 mm shadow texel at the same texture size.
* A small [ghost](../src/three/ghost.ts) reuses those six meshes in the transparent comparison layer. Glass, lamps, mirrors, wheel spin and steering stay visible. At a 59° vertical angle of view, it switches to the smaller mesh beyond 39 m and restores the full car inside 35 m. The changeover distance increases with zoom. The [Austin test](../tests/visibility.test.ts) at 55 m counted 35,266 triangles across 18 meshes for the GT ghost, compared with 396,866 across 66 meshes up close. The Formula ghost fell from 254,496 to 23,230 triangles and the hatch from 233,606 to 25,134.
* The 102 precomputed files contain the solved trajectory and speed columns for exact stock configurations. The loader checks the model, physical fingerprints, setup, length and integrated time. The live solver and reader share steering, tyre and pedal arithmetic. Custom physics, user elevation or edited lines use the live solver. Files missing or out of date also fall back to that solver.
* The [stock file encoder](../scripts/encode-stock.ts) groups the bytes of second differences before gzip. This reduced the 102 downloads from 32,891,878 to 22,362,658 bytes altogether (32.0%). Comparing the decoded columns with the previous pack recovered all 4,941,780 values bit for bit. One study usually needs just one of these files. The worker keeps its direct memory layout so editing a line incurs no extra encoding step.
* Each file includes the original solver's three iteration counts. Together these add 1,450 bytes to the catalog. The [periodic spline](../src/model/periodicCurve.ts) computes only the 256-station blocks around the current sample. Each block includes one station of padding per iteration on both ends so the Jacobi updates receive the same inputs at the lap seam. An offline comparison of all 1,482,534 second derivatives found identical results. The [spline tests](../tests/replay-spline.test.ts) exercise out-of-order seeks and verify the saved counts.
* Changed settings use one dedicated worker. The worker keeps its last circuit and sends the edited solution and apexes back in a transferable buffer. A new drag supersedes pending edits. For slow searches, completed line fits and solver stages restart a 30-second inactivity timeout. A repeated stage or stalled worker cannot extend that deadline. The last complete trace stays visible until the new calculation is ready. A validated stock lap supplies the initial vehicle line fit, which is reused only under the matching physics and solver options. The original in-page solver covers environments that block workers.
* Identical laps share the chart and map paths. One verification across 494,178 stations checked the displayed step and line values through all 102 lap seams. The four chart traces for those stock comparisons used 16,446,353 SVG path characters against 71,402,622 before compaction. This counts SVG text, independent of network transfer and frame rate. Run `ALL_TRACES=1 node --import tsx --test tests/telemetry-trace.test.ts` to repeat the check.
* A bounded cache reuses identical studies without changing the optimizer or exporting shared editable setup state.
* On a 3D entry the renderer starts loading while React prepares the study. Resource hints name the selected car, circuit, light probe, sky and road surface. Map-only sessions skip these downloads.
* The production build [packs regularly spaced coordinates](../scripts/pack-catalog.ts) into columns of integer differences. Each layout goes through an exact round trip with the [runtime decoder](../src/lib/trackWire.ts). A layout that fails the equality check ships in the original format. In one Vite build these catalog chunks fell from 440.49 kB to 121.85 kB gzipped, including the decoder. The downloadable source datasets are unchanged.

## Surface and light sources

[Poly Haven's CC0 license](https://polyhaven.com/license) covers the following sources. Local conversions are served from [public/drive](../public/drive).

* The sky and fallback probes use [Kloofendal](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) and [Qwantani](https://polyhaven.com/a/qwantani_sunset_puresky). Day and evening radiance comes from [Zwartkops Start Afternoon](https://polyhaven.com/a/zwartkops_start_afternoon) and [Zwartkops Straight Sunset](https://polyhaven.com/a/zwartkops_straight_sunset). These are lighting references shared across layouts.
* Surface textures use [clean asphalt](https://polyhaven.com/a/clean_asphalt), [pit asphalt](https://polyhaven.com/a/asphalt_pit_lane), [limestone gravel](https://polyhaven.com/a/stadium_limestone_gravel_floor), [grass](https://polyhaven.com/a/grass_ground), [dry ground](https://polyhaven.com/a/dry_ground_01) and [concrete](https://polyhaven.com/a/concrete_wall_004).
* Tree cards derive from [fir](https://polyhaven.com/a/fir_tree_01), [pine](https://polyhaven.com/a/pine_tree_01), [island tree](https://polyhaven.com/a/island_tree_01) and [small tree](https://polyhaven.com/a/tree_small_02). The palm foliage and grandstand audience use original Blender Cycles atlases. Individual palms share geometry within the circuit and use a separate transform per tree.

## Verification

The [suit clearance test](../tests/blender-car.test.ts) checks the exported vertices in four-degree increments from −180° to +180° with both grip modes. The closest vertical separation from the wheel, hands and sleeves was 16.3 mm for Formula and 29.8 mm for the GT and hatch. During a grip change, the [hand test](../tests/hand-motion.test.ts) projects the moving fingers and palms onto the axis between the two grips, in one-degree increments from 82° to 151° in both directions. The smallest measured gap was 10.0 mm. These are sampled model checks.

The [visibility comparison](reference/visibility.json) used 68 native 512 × 288 images across all 17 layouts. With the same shadows and guides, drawing the visible ranges produced identical RGBA output to drawing complete meshes. The main camera, shadow and mirror passes submitted 25,766,631 triangles in total, down from 39,139,358 (34.2%). The 34 driver views alone dropped from 21,787,606 to 12,830,014 (41.1%). The counts compare the same set of cameras and shading. They measure submitted geometry, separate from frame rate or loading time. [Repeat the check](../scripts/review).

Run `npm test`, `npm run audit:assets` and `npm run benchmark:replay`. The benchmark compares the original two live solves with loading a local stock file through the first interpolated frame, including the section table and apexes. It measures CPU work on the host, excluding network latency, DOM layout, GPU execution and presentation. Mesh counts are independent of browser frame rates.

### Local preparation measurements

One five-trial run using Node 24.22.3 on Linux produced these per-case medians. The new path includes the file read, gzip decode, sample hydration, baseline comparison, apex retrieval and first interpolated frame. The comparison path solves baseline and candidate from two identical stock setups as the original page did. The benchmark checks equal results. The final column covers a subsequent request that can reuse the in-memory solution.

| Layout and profile | Two live solves | Stock file | Speedup | In memory |
| --- | ---: | ---: | ---: | ---: |
| Indianapolis Sport Historic · Formula | 2,908.92 ms | 65.62 ms | 44.3× | 0.138 ms |
| Austin · GT | 5,351.50 ms | 33.29 ms | 160.7× | 0.183 ms |
| Spa, reverse · Formula | 4,736.06 ms | 40.27 ms | 117.6× | 0.126 ms |
| Yas Marina · Hatch | 4,184.93 ms | 29.09 ms | 143.9× | 0.146 ms |

The four speedup ratios have a median of 130.8× in this run. Results vary with CPU load, runtime warmup, layouts and vehicle settings. This does not establish a 100× improvement across the website. Edited configurations still use the live vehicle model.

Run `python3 scripts/verify-deployment.py` from the repository root to check the public build, 3D chunk and every published asset against the checked-out files. Run it after Vercel has finished deploying that revision.
