# Offline asset pipeline

The web build consumes the files in [public/drive](../public/drive). Run these tools only when changing an asset or its physical inputs. Do not run Blender as part of the Vercel build.

## Open a model

Clone the repository before opening a [source file](../models) with Blender 4.3 or newer. Keep the surrounding folders in place. The circuit files refer to the same local textures as the site through paths relative to the .blend, so downloading a circuit in isolation leaves its images unavailable.

Each car has three linked scenes. **Studio** contains four exterior cameras. **Driver** is the view from the seat. **Onboard** uses a fixed camera on the vehicle centreline above the Formula cockpit or between the seats of the GT and Cup. Select the scene in the top bar and switch to camera view with Numpad 0. The views share their meshes. The browser drives the LCD, feedback lamps and mirrors from the running replay.

The [glove model](blender/gloves.py) has a **Release** shape key. Adjust its value between 0 and 1 to inspect the moving fingers. The player uses independent influences for each hand. Each sleeve ends at a measured wrist point. [Two rigid links](../src/three/driverArms.ts) connect that point to the shoulder. The helmet turns on a separate pivot. The `Frame` properties contain the limb lengths and camera mount. [Studio setup](blender/studio.py) reads the same values as the player. Keep the four rolling hubs separate from the steering pivots.

[depth.mjs](blender/depth.mjs) creates a second glTF scene named **Shadows**. It welds and simplifies 16 parts, plus an independent halo on the Formula car. Bodywork, trim, seat, helmet and wheels use a 7 mm error target and are reused for the distant opponent. The static cockpit uses 3.33 mm for Formula and 3.75 mm for the closed cars, the wheel and four arm segments use 3 mm and the two gloves use 2 mm with the Release morph. Painted lettering and covered brake hardware are excluded where the underlying parts already cast shadows.

Production packing runs the [visibility bake](blender/visibility.mjs) against the quantized opaque surfaces. It uses Embree and the compiled [coverage test](blender/visibility.cpp). The [exterior pass](blender/exterior.mjs) groups the triangles hidden across each of six camera volumes into prefixes and suffixes of the original index buffer. It leaves the Driver, Onboard and tilted ranges intact. The last packing step reorders unshared vertices by first use. A draft skips these optimizations.

[Lens bands](blender/lensBands.mjs) refine the existing eye ranges without duplicating indices. The packer groups triangles that lie entirely to one side of the camera for every eye position in the baked box. It records seven horizontal half-angle thresholds as slopes. The [runtime](../src/three/cockpitCull.ts) includes any horizontal crop, yaw and roll before choosing the narrowest safe interval. Wide, very tilted or unrecognized projections keep the conservative ranges. [Visibility tests](../tests/visibility.test.ts) verify the extremal eye position of each rejected vertex in the decoded meshes.

Run `npm run audit:visibility` to test the decoded geometry against an independent BVH. This covers both cockpit mounts, the wider pitch bounds, wheel travel, Chase and five exterior presets. Set `MODEL_FOLDER` to test a candidate directory. Rebuild the ranges after moving a camera, reparenting an opaque part, changing its visibility or editing geometry. See the [stereo replay notes](audio/README.md) for rebuilding the sound engine and contact maps.

After installing the dependencies under `tools`, run `npm run audit:interior` to sweep the production meshes from −450° to +450°. The [audit](blender/clearance.ts) checks each degree and both valid grip modes. It tests the control assembly and the driver’s moving arms against the fixed interior, the left arm against the right, and the sleeves against the wheel. It excludes intentional contact between a hand and its grip. The output locates intersecting triangles in millimetres. To check one car, append `-- aeroFormula`, `-- touringRWD` or `-- momentumFWD`.

Each layout opens looking down the start straight. Look in **05 Cameras** for an orthographic layout camera and one approach to each mapped turn. The cameras follow the physical forward direction. Their `station_m` property records the approximate station. Select a camera and use Ctrl + Numpad 0 to set it active. Use Rendered view to see the PBR maps. The Cycles camera and the real-time WebGL renderer share geometry and lighting assets, with different shading and sampling.

## Reproduce the editable geometry

The reference environment uses Linux, Node 24, Blender 4.3.2, a C++17 compiler with OpenMP, Embree 4 headers and runtime, libwebp, Liberation Sans Bold Italic, NumPy and SciPy. The system Blender must be able to import both Python packages. On Debian with a matching Blender package, install `blender python3-numpy python3-scipy python3-gdal curl fonts-liberation libembree-dev libwebp7 g++`. If you use another Blender distribution, supply the Python dependencies in that distribution's Python environment. The bake helper links to the Linux Embree 4 soname.

```sh
npm ci
npm ci --prefix tools
blender -t 1 -b --python-exit-code 2 -P tools/blender/tread.py
tools/blender/build.sh
blender -t 3 -b --python-exit-code 2 -P tools/blender/terrace.py
blender -t 3 -b --python-exit-code 2 -P tools/blender/fronds.py
blender -t 3 -b --python-exit-code 2 -P tools/blender/safety.py
python3 tools/circuits/texture_fields.py
/usr/bin/python3 tools/circuits/elevation.py
/usr/bin/python3 tools/circuits/landcover.py
SAVE_BLEND=1 tools/circuits/build.sh
OPENBLAS_NUM_THREADS=1 blender -t 1 -b --python-exit-code 2 -P tools/circuits/sections.py
OPENBLAS_NUM_THREADS=1 blender -t 1 -b --python-exit-code 2 -P tools/circuits/acoustics.py
OPENBLAS_NUM_THREADS=1 blender -t 2 -b --python-exit-code 2 -P tools/circuits/sun.py
OPENBLAS_NUM_THREADS=1 blender -t 2 -b --python-exit-code 2 -P tools/circuits/probes.py
blender -b --python-exit-code 2 -P tools/blender/check_scenes.py
npm run audit:assets
npm run audit:clearance
```

The two GDAL steps require network access on the first run and cache the rasters under `qa/relief`. They accept an optional list of eligible layout IDs. For example, pass `cota-gp` to each command before an Austin-only rebuild. [Elevation tile hashes](circuits/elevation-sources.json) and [WorldCover crop hashes](circuits/landcover-sources.json) pin the source data. Leave the manifests intact unless deliberately updating the inputs. The digital surface model has a 30 m sampling grid. [relief.py](circuits/relief.py) joins a simplified mesh to the near-field scenery, outside the road, and derives one 1536 × 1536 WebP for each eligible venue. Indianapolis and Yas Marina keep local scenery. See the [attribution](../src/data/NOTICE.md).

[sections.py](circuits/sections.py) rebuilds the [cross sections](../docs/reference/sections.csv) and [per-layout tables](../docs/reference/sections) without exporting new assets. To run it separately, create the station guides first with `mkdir -p qa/guides && node --import tsx tools/circuits/guides.ts`. The script checks that every band is nonnegative and the five bands sum to the edge distance over each full layout.

The CSV covers the left and right sides in the forward direction. Each record has a target station and the nearest mesh sample. Band widths use lateral coordinates in metres before vertex quantization. `edge_to_end_m` measures from the edge of the driving surface to the outside of the verge. `pit_blend` goes from 0 on normal sections to 1 across the pit area. `crest_mm` is the signed height of the kerb ridge or trough relative to the local pavement plane. It includes the 2 mm apron offset. Hex values describe the sampled base paints before weathering, outer teeth and lighting. The mesh and solver have different purposes. Changes to surface bands alone have no effect on lap time.

To edit one item, pass its ID, for example `tools/blender/build.sh aeroFormula` or `SAVE_BLEND=1 tools/circuits/build.sh spa-francorchamps-gp`. The first run refreshes the station guides for all layouts. Use `GUIDES=keep` only when those guides and the underlying geometry and dynamics have not changed. Set `DRAFT=1` to skip the offline ray bake during modeling. Rebuild the final files without that flag. Set `PROOF=1` for optional car angles in `qa/render`.

* [cars.py](blender/cars.py) defines the measured visual hard points. [formula.py](blender/formula.py), [grandtourer.py](blender/grandtourer.py) and [saloon.py](blender/saloon.py) use them to build the bodies. [chassis.py](blender/chassis.py), [glazing.py](blender/glazing.py), [driver.py](blender/driver.py) and [livery.py](blender/livery.py) provide surface tools, glass, working pivots, labels and paint. The driver camera reads the eye point from the `Frame` empty. Keep the named transforms and paint materials intact when editing the Blender files.
* Run `blender -b models/aeroFormula.blend --python-exit-code 2 -P tools/blender/profile.py` for a true side view. Use `PROFILE_VIEWS=side,top,front,rear PROFILE_WIDTH=1280 PROFILE_SAMPLES=14 PROFILE_DENOISE=1` with a Blender build that includes OpenImageDenoise to reproduce the viewpoints in the [studio comparisons](../docs/reference/coachwork.md). The [dimension tests](../tests/vehicle-reference.test.ts) run before building the web app.
* [pack.mjs](blender/pack.mjs) stores neutral baked occlusion as a single normalized component when the source channels agree. The [web loader](../src/three/vehicleAsset.ts) restores the RGB vertex attribute once per unique geometry. Repeating textiles use 512 integer steps per repeat. The same scale is stored on the frame and restored on the textures. The tyre, swept rim and instrument UVs use separate coordinates.
* [sidewall.mjs](blender/sidewall.mjs) projects the raised sidewall triangles from each wheel onto 64 radial rows and 800 angular bins with fourfold supersampling in each axis. It saves the cumulative coverage with periodic padding as a lossless WebP. This allows the app to average the markings between two angles using two texture reads. The GT and Cup also include a hidden **RimMotion** surface in their Blender files. It follows the measured radius and inset of the spoke sections. Keep it hidden for still renders. The exporter enables it after saving the source file so the runtime can integrate the angular width of each spoke during playback.
* [aero.py](blender/aero.py) models the airbox, front and rear wing sections and their slot gaps. [cabin.py](blender/cabin.py) defines the dashboard, door trim and pillar mounts for the closed cars. [cup_trim.py](blender/cup_trim.py) shapes the small hatch's lights, grille and bumper trim. [tread.py](blender/tread.py) bakes the rolling tyre atlas for albedo, roughness and relief. The Blender sources pack the atlas and the site reuses one version across all three cars. Regenerate the atlas only when changing the rubber surface itself.
* [footwell.py](blender/footwell.py) defines the recessed tub, column attachments, seat liner, lap belts and fitted suit. The suit belongs to the driver's interior. Test changes at full lock with `node --import tsx --test tests/blender-car.test.ts tests/hand-motion.test.ts`. The tests sample the actual compressed meshes with the grip morphs enabled.
* For the GT and hatch, [laminate.py](blender/laminate.py) renders the dashboard reflected in the original curved glass. It uses the Blender driver's eye and a 36 mm sensor with an 11.25 mm lens. The [runtime material](../src/three/windscreen.ts) uses the same projection. After editing a glass surface, driver eye or dashboard, rebuild that car. To refresh just its reflection run `blender -t 3 -b models/touringRWD.blend --python-exit-code 2 -P tools/blender/laminate.py`. The script exits without saving the temporary lighting setup.
* [layouts.py](circuits/layouts.py) contains estimated kerb widths, colors, pit and stand stations and corner-by-corner runoff parameters. [road.py](circuits/road.py) lofts the surface and limits overlapping aprons at tight corners. [structures.py](circuits/structures.py), [landmarks.py](circuits/landmarks.py) and [landscape.py](circuits/landscape.py) build the architecture, terrain and tree placements. See the [reference notes](../docs/reference).
* [bake.cpp](blender/bake.cpp) and [occlusion.py](blender/occlusion.py) trace contact occlusion into vertex tint. [pack.mjs](circuits/pack.mjs) uses a common millimetre grid for adjacent meshes, then welds and reorders the geometry. [tiles.mjs](circuits/tiles.mjs) indexes it for camera culling. The first UV layer is material space. The second road UV layer follows the dry racing line.
* [fronds.py](blender/fronds.py) renders folded leaflets with Cycles. A linked pair of trunk and crown meshes in Blender lets the individual trees keep their placement, height and yaw. [instancing.mjs](circuits/instancing.mjs) exports these in spatial batches with `EXT_mesh_gpu_instancing` for the two Yas layouts and Sepang.
* [clearance.ts](circuits/clearance.ts) reads the final compressed files, tests five positions per metre and writes `qa/clearance-report.json`. Review the report and update [the published snapshot](../docs/reference/clearance.json) after track changes. The asset audit also tests that every indexed triangle stays inside its culling volume.

The [car stage](blender/studio.py) and [track stage](circuits/studio.py) run after exporting the geometry. Regeneration overwrites the selected generated sources. Save hand edits on a separate branch or copy before rebuilding. Run [the native review tool](../scripts/review) for images from the web geometry and shaders.

## Kerb profiles

The visual model uses three cross sections. The [FIA circuit drawing requirements, page 6](https://www.fia.com/sites/default/files/list_of_requirements_for_the_circuit_drawing_06_10_2017.pdf#page=6) distinguish raised and recessed kerbs. The [FIM circuit standards, page 22](https://www.fim-moto.com/fileadmin/user_upload/Documents/2023/Circuit_Standards_2023.pdf?t=1739823017#page=22) illustrate a panel for shared-use circuits. These references inform the shapes. They cannot establish the installed profile at any particular corner.

| CSV value | Nominal relief relative to the apron | Visual treatment |
| --- | ---: | --- |
| raised | +50 mm | A 25 mm ramp repeats at about 0.8 m along the apex. |
| low | +25 mm | A continuous bevel covers low sections and wide double strips. |
| recessed | −25 mm | A shallow trough with a 24 mm return follows the exit. |

[road.py](circuits/road.py) tapers the relief as the kerb narrows and clips each section against the available verge. The inner rail meets the original road vertices. A fan of triangles connects each ridge to its rails without moving the driving surface. The ridges are part of the editable mesh. The shader adds wear and filters the seams as the car moves away. The [exporter](circuits/pack.mjs) verifies the planar texture mapping before removing derived UVs, then packs the panel coordinates at 16 bits per component. Blender keeps both UV layers.

## Paint and tyre shadows

The production vehicle build runs [contact.py](blender/contact.py) in Blender and [contact.mjs](blender/contact.mjs) in Node. The Embree sampler uses 192 cosine-weighted directions per point. A four by eight metre field stores the body and rear tyres in red and the steered pair in green. Each texel covers 15.625 mm in both axes. The origin is at road height midway between the axles. Check the two masks again after moving a hub or changing the floor. To rebuild one field from a saved vehicle, run the following commands at the repository root.

```sh
tools/blender/bake.sh
blender -t 3 -b models/aeroFormula.blend --python-exit-code 2 -P tools/blender/contact.py
node tools/blender/contact.mjs aeroFormula
```

The finish texture is a local conversion of four [ambientCG CC0 materials](https://docs.ambientcg.com/license/). To regenerate the shared mask, download the 1K JPG archives and extract the colour images. [finish.mjs](blender/finish.mjs) verifies the four SHA-256 digests. The three output channels represent wipe marks, fine scratches and rubber flecks, and dust. [surfaceFinish.ts](../src/three/surfaceFinish.ts) samples them in vehicle space. The selected paint supplies the actual colour.

```sh
mkdir -p qa/finish
for asset in Scratches005 SurfaceImperfections003 SurfaceImperfections015 SurfaceImperfections017
do
    curl --fail --location "https://ambientcg.com/get?file=${asset}_1K-JPG.zip" -o "qa/finish/${asset}.zip"
    unzip -jo "qa/finish/${asset}.zip" '*_Color.jpg' -d qa/finish
done
node tools/blender/finish.mjs qa/finish
```

## Lighting and telemetry

[safety.py](blender/safety.py) produces [Safety.blend](../models/scenery/Safety.blend) with three orthographic cameras. Its 4.08 m modules tile along the length of the barriers. [paddock.py](circuits/paddock.py) defines the pit terraces, projecting balconies, gallery roofs and other site-specific details. See [reference photographs](../docs/reference/paddocks.md).

The [lighting profiles](../src/three/lighting.json) use degrees of azimuth east toward south and degrees of elevation above the horizon. They set direct sunlight, sky balance and fog. The Blender stage shares the sun direction, color, power and environment strength. The web renderer snaps the moving shadow in the light's local coordinates. When changing only the lighting of a layout, reopen its clean `qa/<layout>.blend` and rerun [studio.py](circuits/studio.py).

When geometry, sun azimuth or elevation changes, run [sun.py](circuits/sun.py) after saving the edited circuit. Append `-- cota-gp` to the command above to bake just Austin. [sun.cpp](blender/sun.cpp) traces rays toward the sun from the ground in each saved Blender scene, including cutouts in the tree canopy. The build scripts compile this helper via [bake.sh](blender/bake.sh). Keep the resulting [WebP fields](../public/drive/light) and their [coordinates and light directions](../src/three/sunlight.json) together. The production build checks them against the lighting profiles.

At Suzuka, keep the two decks separate when editing the crossing. The light bake finds the intersection of the two branches using the road samples and appends an 80 × 80 patch for the underpass. The lower road receives its own illumination. The shadow rays still see the bridge. See the [lookup](../src/three/groundLight.ts) for the height decision and the edge clamp.

For floodlit layouts, the six values per mast are the position and aim in Blender coordinates. Regenerate the ground image after changing a mast. After exporting the [solver roads](../scripts/pace-input.ts), run `python tools/circuits/check_lights.py > docs/reference/floodlights.csv`. That check samples the published WebP from right to left across nine paths. It combines 74% key light with 26% diffuse fill for a relative contrast test and flags a four-metre stretch below 0.35. It includes the lap seam. The coefficients approximate a matte surface for regression testing and have no physical units.

[probes.py](circuits/probes.py) and [probes.cpp](blender/probes.cpp) bake local reflections after a circuit edit, using the same world coordinates, sun, alpha cutouts and editable Blender geometry. Rebuild the guide first if the dry line changes. Append `-- cota-gp` to the probe command for Austin alone. The [browser shader](../src/three/reflections.ts) blends neighbouring samples by the canonical station, including when driving backwards. The rough lighting field follows the reference line. It approximates the reflected colour of the nearby landscape, buildings and kerbs. It cannot reproduce the exact parallax of a wet surface or the reflection of a moving car.

The converted texture assets are included. To regenerate the two reflection probes, download the 1K HDR files named in [probes.mjs](circuits/probes.mjs) to `qa/ibl` and run the converter.

```sh
mkdir -p qa/ibl
for name in zwartkops_start_afternoon zwartkops_straight_sunset
do
    curl --fail --location "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/${name}_1k.hdr" -o "qa/ibl/${name}.hdr"
done
node tools/circuits/probes.mjs
```

Run `npm run bake:replays` after updating the optimized setups, solver, tracks or vehicle definitions. Each gzip-compressed `.slp` stores a versioned header, a corner table and ten double-precision columns per station. The bake script decodes each output and checks every sample against the solver before writing it. A stale stock replay falls back to the live solver. To regenerate one layout use `npm run bake:replays -- cota-gp`.

The solver worker uses the `SLAP` layout with aligned double-precision columns. For publication the [encoder](../scripts/encode-stock.ts) predicts each channel independently. It differences the raw bit patterns modulo 2⁶⁴, ZigZag encodes the residuals and groups the bytes by significance. The `SLD3` signature fixes the order for each of the ten [channels](../src/lib/replayCodec.ts). Changing those orders requires a new signature. The section table and corner IDs stay in the original format. The player reconstructs each word using paired 32-bit additions, so even a negative zero survives exactly. It also reads older `SLD2` files.

Run `node --import tsx --test tests/replay-codec.test.ts tests/replay-assets.test.ts` to compare the representations. Run `node --import tsx scripts/benchmark-codec.mts > docs/pace/season26/replay-bytes.csv` for a paired benchmark. Both encoders receive identical solver data and gzip settings. The script verifies bit equality, alternates decode order and records the median time including decompression. These timings characterize the local Node process. They do not measure browser startup or frame rate.

To verify the website, run `npm test` and `npm run build` from the repository root. The page requires HTTP hosting. Vite adds content-based paths for all assets in production.

## Tree captures

The web scene needs one [WebP atlas](../public/drive/canopy) for the tree species on the selected circuit. [canopy.py](circuits/canopy.py) renders the individual trees in Cycles. [foliage.mjs](circuits/foliage.mjs) verifies the silhouettes and packs the 64 views. [The renderer](../src/three/canopy.ts) keeps the position and yaw of each tree as the car passes. The single-view textures in `public/drive` remain available for offline circuit editing and lighting.

Download the 1k glTF files and their linked buffers and textures from Poly Haven for [fir](https://polyhaven.com/a/fir_tree_01), [pine](https://polyhaven.com/a/pine_tree_01), [island tree](https://polyhaven.com/a/island_tree_01) and [small tree](https://polyhaven.com/a/tree_small_02). Each directory under `TREE_SOURCE` uses the asset ID below. Name its main file `model.gltf`, preserving the relative paths to the binary and textures. The largest pack has over 17 million triangles, so the command imports one tree at a time. Use Blender 4.3.2 and the root npm dependencies.

```sh
set -e
export TREE_SOURCE=/path/to/gltf-packs
for tree in fir_tree_01 pine_tree_01 island_tree_01 tree_small_02
do
  case "$tree" in
    fir*|pine*) individuals="0 1 2" ;;
    *) individuals=0 ;;
  esac
  for index in $individuals
  do
    blender -b --threads 1 --python-exit-code 2 -P tools/circuits/canopy.py -- "$tree" "$index"
  done
  node tools/circuits/foliage.mjs "$tree"
done
```

## Windows and distance boards

[Hospitality.blend](../models/architecture/Hospitality.blend) has four scenes with an entrance camera in each. To reconstruct all four, run these commands at the repository root with Blender 4.3.2 and FFmpeg with libwebp. The order places Club and Timing above Workshop and Gallery. Preserve this order for the [glass material](../src/three/windowBay.ts).

```sh
blender -t 2 -b --python-exit-code 2 -P tools/circuits/rooms.py
ffmpeg -v error -y -threads 1 -i qa/interiors/Club.png -i qa/interiors/Timing.png \
  -i qa/interiors/Workshop.png -i qa/interiors/Gallery.png \
  -filter_complex_threads 1 -filter_complex '[0:v][1:v]hstack=inputs=2[a];[2:v][3:v]hstack=inputs=2[b];[a][b]vstack=inputs=2[c]' \
  -map '[c]' -c:v libwebp -quality 91 public/drive/interiors.webp
node --import tsx --test tests/buildings.test.ts
```

When a circuit or board moves, regenerate the clearance table and the [inventory of forward signs](../docs/reference/boards.csv) and verify both against the exported meshes. See the [film notes](../docs/reference/markers.md) for the distinction between filmed and generic study sequences. Omit the first command to check the existing table.

```sh
node --import tsx tools/circuits/boards.ts --write
node --import tsx tools/circuits/boards.ts
```
