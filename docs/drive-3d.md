# Smartplay 3D replay

In **3D**, select Driver or Chase. The upper-right corner expands the scene. Playback, restart, rate and the time slider stay inside the fullscreen surface. Browsers that reject element fullscreen use a viewport-sized panel. Escape and the corner button return to the study. Baseline toggles the same comparison as the map. It fades when the cars overlap or move far apart. Identical laps have no visible separation.

The car, wheel, pedals and speedometer consume the candidate frame. The ghost consumes its own elapsed-time frame and shares the car meshes. Simulated acceleration shifts the view slightly. Reduced-motion preferences remove that displacement and speed-based field-of-view changes. The wheel LED strip reports input magnitude. The model provides neither gears nor engine RPM.

WebGL2 enables the detailed path. Three.js SVG is a simplified fallback without textures, ghost or detailed instruments. Textured sky, lighting probes and surfaces load on demand from this Site. Scenes reuse the currently displayed track grid. Same-direction line edits update typed arrays and apex transforms in place. Resolution adapts during sustained slow playback and recovers when paused. The original solver, saved data, circuit sources and map geometry are unchanged.

## Reconstruction scope

All 17 layouts use their own centerline, available elevation, banking and width. Indianapolis layouts retain the source's flat profile. Buildings, kerbs, foliage, terrain away from the road, light conditions and vehicle shapes are procedural visual estimates. Treat the result as a driving study. Trackside objects do not establish real braking references. Vehicle profiles are generic. These are not scanned replicas.

## Locally packaged assets

[Poly Haven CC0 license](https://polyhaven.com/license). The sky panoramas and reduced lighting maps derive from [Kloofendal](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) and [Qwantani](https://polyhaven.com/a/qwantani_sunset_puresky). Surface maps use [asphalt](https://polyhaven.com/a/asphalt_02), [grass](https://polyhaven.com/a/aerial_grass_rock), [dry ground](https://polyhaven.com/a/dry_ground_01) and [concrete](https://polyhaven.com/a/concrete_wall_004). Tree cards were rendered in Blender from [fir](https://polyhaven.com/a/fir_tree_01), [pine](https://polyhaven.com/a/pine_tree_01), [island tree](https://polyhaven.com/a/island_tree_01) and [small tree](https://polyhaven.com/a/tree_small_02). No runtime asset requests go to third-party hosts.

## Performance evidence

Run `node scripts/benchmark-replay.mjs` with v9 in Git history for the isolated CPU comparison. Run `node --import tsx scripts/audit-drive.ts` for mesh counts. The latter uses Node with no DOM or GPU and excludes the live LCD plane. Visible mesh count is not a GPU draw-call measurement.

Measured on the development machine with Node 24.22.3, Formula Aero forward, alternating the default setup with a 0.16 apex shift. Both laps and apex calculations are ready before timing. Median of nine updates after three warm-ups. V9 rebuilt the road and car on a setup edit. The detailed path retains them and changes the line and apexes.

| Layout | V9 ms | Retained scene ms | Ratio |
|---|---:|---:|---:|
| Indy Sport | 102.13 | 0.832 | 123× |
| Spa | 194.52 | 1.111 | 175× |
| Yas Marina 2009 | 167.81 | 0.881 | 190× |

These sample timings exclude first construction, solver work, DOM updates, texture decoding, GPU execution and presentation. No site-wide speed multiplier or device FPS is implied. Initial high-detail geometry construction can be slower than the original.

After the final mesh changes a second run on the same host measured 108.40 / 0.493 ms for Indy, 206.19 / 1.080 ms for Spa and 170.52 / 0.916 ms for Yas Marina 2009. Run-to-run variance is expected. End-to-end browser performance remains unmeasured.
