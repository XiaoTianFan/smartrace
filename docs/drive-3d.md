# Smartplay driving replay

[Open the driver camera](https://smartrace.xiaotianfanx.com/?view=driver) · [Chase camera](https://smartrace.xiaotianfanx.com/?view=chase) · [Track map](https://smartrace.xiaotianfanx.com/?view=map)

Choose **3D**, then **Driver** or **Chase**. Use the sliders button in the top right to change the lens, reduce camera movement, hide the virtual line, change the telemetry overlay, or adjust the center halo post. To compare setups, show the baseline and edit the candidate. The two cars separate according to elapsed model time. The ghost fades at overlap and at long range.

The expand button keeps the playback controls inside the scene. Where native fullscreen is unavailable the same button expands the viewport within the page. The same control or Escape returns to the studio. The lens responds to modeled speed, acceleration and steering. Seeking uses the same camera calculations as uninterrupted playback. System reduced-motion settings override motion effects.

On the wheel, green LEDs indicate throttle and orange-red LEDs indicate braking. The screen reports modeled speed, steering and both pedals. The simulator does not supply a gearbox or engine-speed channel. Each car has six starting color schemes and three individually editable paint channels. Paint preferences are saved separately from study data on the current browser origin.

## What is reconstructed

The 17 installed layouts share the study's physical centerline, width constraints, available elevation, banking and timing. Driving in reverse keeps scenery in the same world coordinates. Trackside structures, painted areas, terrain outside the circuit and kerb dimensions are visual estimates. The Indianapolis profiles retain the underlying flat elevation data. The cars are original studies of an open single-seater, a rear-drive GT and a compact front-drive hatch. They have distinct bodies, driver positions and suspension or cage detailing.

The reference notes cover [Europe](reference/europe.md), [the Americas](reference/americas.md) and [Asia](reference/asia.md). These cite circuit operator information, official series material, period photographs, guide frames, aerial views and plans where available. Source coverage varies by sector and historical year. The assets do not establish surveyed dimensions, continuous onboard-video alignment, laser-scan fidelity or real driver telemetry. See also the [track data notice](../src/data/NOTICE.md).

The [clearance report](reference/clearance.json) checks the shipped, compressed road mesh against the one-metre solver grid at five lateral positions. It also tests the space above the road for obstructions. The measurement is relative to the simulation, independently of real-world survey accuracy.

## Runtime

The Vite production build needs Node and the root lockfile. No Blender, native geometry tools, database or third-party asset requests are required on Vercel. Content hashes in the output paths let unchanged cars, layouts, replays, probes and textures stay cached across deployments. The app requests the selected car and circuit only in the 3D view. It can render a simplified SVG scene without WebGL 2.

* The [offline tools](../tools/README.md) construct editable Blender files, bake contact shading, export glTF and compress geometry using Meshopt. The browser binds named wheel, sleeve, hand, steering and body nodes. A shared rear-facing camera feeds the mirrors.
* Spatial index ranges keep geometry in one vertex buffer per mesh. The camera and the mirror pass choose their own visible ranges. Nearby offscreen occluders still cast shadows. Resolution scales during playback and restores detail on pause.
* The 102 precomputed files contain the solved trajectory and speed columns for exact stock configurations. The loader checks the model, physical fingerprints, setup, length and integrated time. The live solver and reader share steering, tyre and pedal arithmetic. Custom physics, user elevation or edited lines use the live solver. Files missing or out of date also fall back to that solver.
* A bounded cache reuses identical studies without changing the optimizer or exporting shared editable setup state.

## Surface and light sources

[Poly Haven's CC0 license](https://polyhaven.com/license) covers the following sources. Local conversions are served from [public/drive](../public/drive).

* The sky and fallback probes use [Kloofendal](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) and [Qwantani](https://polyhaven.com/a/qwantani_sunset_puresky). Day and evening radiance comes from [Zwartkops Start Afternoon](https://polyhaven.com/a/zwartkops_start_afternoon) and [Zwartkops Straight Sunset](https://polyhaven.com/a/zwartkops_straight_sunset). These are lighting references shared across layouts.
* Surface textures use [clean asphalt](https://polyhaven.com/a/clean_asphalt), [pit asphalt](https://polyhaven.com/a/asphalt_pit_lane), [limestone gravel](https://polyhaven.com/a/stadium_limestone_gravel_floor), [grass](https://polyhaven.com/a/grass_ground), [dry ground](https://polyhaven.com/a/dry_ground_01) and [concrete](https://polyhaven.com/a/concrete_wall_004).
* Tree cards derive from [fir](https://polyhaven.com/a/fir_tree_01), [pine](https://polyhaven.com/a/pine_tree_01), [island tree](https://polyhaven.com/a/island_tree_01) and [small tree](https://polyhaven.com/a/tree_small_02). The grandstand audience is an original Blender Cycles atlas.

## Verification

Run `npm test`, `npm run audit:assets` and `npm run benchmark:replay`. The benchmark compares the original two live solves with loading a local stock file through the first interpolated frame, including the section table and apexes. It measures CPU work on the host, excluding network latency, DOM layout, GPU execution and presentation. Mesh counts are independent of browser frame rates.
