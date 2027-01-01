# Inspect replay data, geometry and materials

## Compare the qualifying chart and 3D readout

Run `node --import tsx --test scripts/review/qualifying.mts` from the repository root after `npm ci`. This check uses the stock lap files and React test renderer. It needs no graphics setup. It selects each available driver, annual field and combined field, then follows each channel in the replay. The audit checks the chart and cockpit at three positions. For time gaps it compares both clocks, the signed difference and the finish reading. It checks every sample for missing or invalid numbers, negative zero and reversed time. Clear wheel readings and gaps remain distinct.

## Test the editor in a browser

From a full checkout, build the site with `npm ci` and `npm run build`. The [mobile editor check](../../tests/check-grand-prix.py) runs against that build on the loopback interface, with the same gzip handling as production for stock laps. In a Python virtual environment run the following commands.

```sh
python -m pip install playwright
python -m playwright install chromium webkit
python tests/check-grand-prix.py
python tests/check-grand-prix.py --browser webkit
```

Pass `--track suzuka-gp` to select one circuit or repeat the flag to check several. To use an existing Chromium installation, supply `--executable /path/to/chromium`. The test uses a 390 × 844 touch viewport. It applies and restores a corner change, a driver fit where available, every retained braking trial and the fastest option on each new forward Formula lap. It reads the actual playback clock, allowing one millisecond for display and record rounding. The 2D browser tests use the real solver worker. The separate mounted tests below cover graphics and audio.

Use `python tests/check-grand-prix.py --pavement` for the Formula maps. It opens all 37 layouts in both directions, checks each lap clock and tests points on **Inputs** and **Line** against the browser’s SVG road fill. The [numerical test](../../tests/mapPath.test.ts) checks each stock sample with all three cars when `ALL_TRACES=1`.

The replay check needs a browser with WebGL 2 or a working CPU renderer, plus Web Audio. On the CPU path it waits for the camera and position stamped on the displayed canvas. It starts in Driver on each selected track and compares the camera station, lap time and pedal values with the replay. On the first track it also changes all four pitches, hides the Formula halo, reloads the page, changes speed and seeks by touch in fullscreen, returns to the initial position and starts playback. It checks that playback advances from the requested station on the first step and requires a signal on both output meters before muting and after restoring sound. On a host that supports both renderers, add `--switch` to change graphics paths and return to Auto at the paused position.

```sh
python tests/check-grand-prix.py --replay --track suzuka-gp --track monaco-gp
python tests/check-grand-prix.py --replay --browser webkit --track madrid-gp --track singapore-gp
```

Run `python tests/check-grand-prix.py --recovery` separately with a Chromium build that supports WebGL 2 and the loss-of-context extension. It checks that switching to CPU after a lost WebGL context or an interrupted model download keeps the car at 1,006 m in Melbourne. It also exercises a missing worker, a blocked raster module and a failed canvas update with WebGL turned off. The last case hides the WebGL driver name and slows the animation callbacks. Auto must switch to CPU as playback progresses and keep the user preference set to Auto. The test holds the worker download, checks that the clock and audio wait at the same station, then verifies the first worker image matches that position before playback and sound resume.

### Measure a map load

Build [the earlier version](https://github.com/XiaoTianFan/smartrace/tree/9bfcbd23f0546f6d5036b6e2219a2f0c0d91abac) in a separate checkout. Run the [browser benchmark](../benchmark-browser.py) with other tests stopped. A warm-up precedes ten trials. Use the same browser installation for both builds. Add `--track yas-marina-gp` for a smaller run.

```sh
python scripts/benchmark-browser.py /path/to/earlier/dist dist > chromium.csv
python scripts/benchmark-browser.py /path/to/earlier/dist dist --browser webkit > webkit.csv
```

Each trial opens a new touch context, loads an uncached map and reloads in place. On circuits in both releases the two builds alternate which goes first. The clock must agree across all visits to a circuit. `domMs` measures navigation to a map with a car, clock and telemetry path. `frameMs` includes a subsequent rendering opportunity. `lapCount` and `bodies` use Resource Timing, which may include cached and prefetched resources. The local server counts actual replay transfers, response count and body bytes in `lapTransfers`, `responses` and `serverBytes`. That count ends when the map and fonts are ready.

### Measure playback on a software-only host

The [playback benchmark](../benchmark-playback.py) compares Auto with an explicit WebGL selection in the same build. Use the browser setup above. Stop other tests, run one browser at a time and use the same graphics and CPU settings for both modes.

```sh
python scripts/benchmark-playback.py --pairs 4 > playback-chromium.csv
python scripts/benchmark-playback.py --pairs 4 --browser webkit > playback-webkit.csv
```

Each pair starts the same Formula lap at the same marker. The default run uses Madrid at 1,440 m and Suzuka at 2,505 m twice each, reversing which mode goes first. Each opening uses a fresh browser context. The timer starts on Play, after the initial camera is ready. It includes audio activation, any renderer change and the time until the car reaches each requested position. Playback caps any single advance at 100 ms, so a stalled browser takes longer to cover the same part of a lap.

The observer reads the clock and the newest position once per animation callback. For WebGL it uses the position drawn in the layout effect. For CPU it uses the position on the canvas after the worker pixels arrive. The one- and three-second targets use the first replay update at or beyond each threshold. `changedMs` records the first new position in a different renderer. `firstPositions` counts distinct advances up to the first target and `laterPositions` counts those between the two targets. This does not measure physical presentation, GPU completion, device frame rate or network startup.

## Render the scene

For a driver view of the GT or hatch, `CHECK_GLASS=1` renders a second frame with the inner reflection hidden. The check reports the pixel count, mean change, peak channel change and extra triangles before image compression. Use an identical camera pose to compare revisions.

To estimate the download for each reviewed scene, run `TRACE_RESOURCES=1 node scripts/review/check-views.mjs > qa/views.log` after the setup below. Once Vercel has deployed the same revision run `python3 scripts/verify-deployment.py --trace qa/views.log`. The report sums the actual HTTP body sizes for the unique textures, probe, car, track and stock lap requested by the native renderer. It excludes the app shell, fonts, JavaScript, HTTP headers, user-specific edits and any browser cache hits. It estimates a cold scene load independently of any browser timing.

This optional test uses the app's Three.js camera, lighting, instrument and mirror code in a native OpenGL ES 3 context. Run it from the repository root on a supported desktop. The reference machine uses Linux x64, Node 24, ANGLE and the root lockfile. Install the optional renderer separately so its native dependencies never ship on Vercel.

```sh
npm ci
npm ci --prefix scripts/review

# Linux x64 hosts that resolve the native module but cannot find its ANGLE libraries
angle="$PWD/scripts/review/node_modules/@dsafdsaf132/node-gles-webgl2-linux-x64"
if [ -f "$angle/libGLESv2.so" ] && [ -f "$angle/libEGL.so" ]; then
  export LD_LIBRARY_PATH="$angle${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
fi

W=704 H=396 node --import tsx --test scripts/review/viewport.mts
npm run build
W=640 H=360 STUDY_WORKER=$(find dist/assets -name 'solve.worker-*.js') node --import tsx --test scripts/review/app.mts
W=2560 H=1440 SSAA=2 STAMP=austin node --import tsx scripts/review/native.mts cota-gp aeroFormula 0 630 680 680_onboard 680_orbit 680_high 4818_chase
W=1440 H=810 SSAA=2 node --import tsx scripts/review/native.mts cota-gp aeroFormula 680_duct 680_sidepod
W=1440 H=810 SSAA=2 node --import tsx scripts/review/native.mts cota-gp touringRWD 680_lamp 680_bracket
W=2080 H=1170 SSAA=2 STAMP=exposure node --import tsx scripts/review/native.mts cota-gp touringRWD 680_orbit 680_orbit_move 680_side 680_side_move
PATTERN='Twin stripes' W=2560 H=1440 SSAA=2 node --import tsx scripts/review/native.mts yas-marina-gp touringRWD 4190 4415 4180_orbit
W=420 H=752 REVERSE=1 node --import tsx scripts/review/native.mts spa-francorchamps-gp momentumFWD 500 1200_low 1200_profile
node scripts/review/check-views.mjs
```

The `viewport.mts` integration test mounts the React view against native graphics and a small host shim. It checks the WebGL frame buffer, pedal values, orbit gestures, camera changes, paint changes and asset reuse when swapping the car or track. It does not exercise browser layout, native fullscreen or an actual device. Set `W=418 H=738` for portrait optics.

The `app.mts` test mounts the complete React studio. It follows a shared corner link through play, pause, seek, speed change, fullscreen events, a line edit and restart. It runs the production worker in a Node worker thread and checks the GPU frame and network requests. The small host models events and geometry. CSS composition and native fullscreen permissions still need a device or browser check.

`check-views.mjs` uses the stations and car selections in [the 185-view report](../../docs/reference/visibility.json). It renders each view twice with guide markings at 512 × 288 and compares every RGBA byte before encoding. Both runs use the same shadow shapes. The first uses whole meshes. The second selects visible ranges independently per pass and omits bodywork behind the cockpit. Use `CHECK_VISIBILITY=1` with one `native.mts` command to inspect a single angle. A difference returns a nonzero exit code.

Run `node scripts/review/calendar.mjs --render` to refresh the comparison and screenshots from the stock laps. An optional list of layout IDs limits the render. After all 37 layouts have passed, run `node scripts/review/calendar.mjs --publish` to write the 185 results and the guide thumbnails. This reuses each older circuit’s original car and camera stations from the visibility report. The 20 additions take their camera stations from the [calendar shots](../../tools/season26/gallery.json).

For the [full car and direction matrix](../../docs/reference/fleet.csv), run `node scripts/review/fleet.mjs --render --report` after publishing the gallery. The matrix reuses the matching Driver, Onboard and Chase views. It compares the five remaining car and direction combinations at those same physical stations. To split the work, use `--render` with different lists of layout IDs and then run `--report` once. Rerender every affected car and circuit after changing a mesh, stock lap, lighting profile, shader or camera.

For `native.mts`, the last arguments are stations in metres in the selected direction. Suffixes include `_onboard`, `_chase`, `_orbit`, `_profile`, `_high`, `_low`, `_back`, `_zoom` and `_top`. The default is first person. The log reports the output filename under `qa/`, elapsed milliseconds through synchronous readback, GLES error code, main-view draw calls and triangles. Compilation and software rendering overhead make these times unsuitable for estimating device frame rates. The review tool checks shaders and geometry. HTML controls and the CSS overlay require separate UI testing.

Set `GUIDES=1` for racing lines, `HALO=0` to remove the Formula halo in Driver and Onboard, `STILL=1` to disable camera motion or `FOV=63` for a different driver lens. Set `PITCH=-6` to aim six degrees lower in Driver, Onboard or Chase. In Orbit, `ELEVATION=20` looks down 20° at the car. `TRANSPORT_PX=69` reserves 69 CSS pixels for fullscreen playback. Override colors with `PAINT='#152b48,#ef3820,#f7fcfa'`. `SSAA=2` outputs half-size renders after supersampling. For culling comparisons, repeat a run with `DISABLE_TILES=1` and a second `STAMP`. The compared files should have the same pixels.

## Moving frames

Run these commands on the same idle host with the same resolution, lap positions and renderer for both revisions.

```sh
GUIDES=1 W=390 H=844 BENCH_FRAMES=16 node --import tsx scripts/review/native.mts indy-sport-historic aeroFormula 0 0_onboard 645 645_onboard 1059_chase 1350_orbit
PLAYING=1 GUIDES=1 W=844 H=390 PROFILE_DRAWS=1 node --import tsx scripts/review/native.mts spa-francorchamps-gp touringRWD 0 0_onboard 480_chase 480_orbit
```

`BENCH_FRAMES` accepts a multiple of four. Each angle gets four warmup frames followed by a 60 Hz simulated clock and a 15 Hz mirror schedule. Frame times include vehicle positioning, shading, shadows, drawing and GPU completion. They exclude loading, readback, encoding, browser composition, UI and audio. `PROFILE_DRAWS` counts submissions across the main, rear and shadow passes. Add `PROFILE_MESHES=1` for a per-object breakdown. For the independent geometric test, install the dependencies under `tools` and run `npm run audit:visibility`.

## Stereo replay

Run the following from the root after the production build and the optional review install. The test host has no speaker output.

```sh
node --import tsx scripts/review/worklet.mts dist
AUDIO_DIST=dist W=640 H=360 STUDY_WORKER=$(find dist/assets -name 'solve.worker-*.js') node --import tsx --test scripts/review/app.mts
mkdir -p qa
node --import tsx scripts/review/audioLaps.mts > qa/audio.log
# The vehicle check also needs npm ci --prefix tools.
npm run --silent audit:visibility > qa/vehicle.log
node scripts/review/audit-tables.mjs qa/audio.log qa/vehicle.log
node --import tsx scripts/review/soundBench.mts
TRACE=1 node --import tsx scripts/review/sound.mts qa/indy.wav aeroFormula indy-sport-historic -1.1 9 onboard
MIX='{"motor":0,"opponent":0}' node --import tsx scripts/review/sound.mts qa/contact.wav touringRWD spa-francorchamps-gp 0 15 driver
```

The first command compares the Vite AudioWorklet on a separate audio thread against the reference kernel at 44.1 and 48 kHz. With `AUDIO_DIST`, the mounted app also checks play, mute, the stereo meters, pitch and the Formula halo. Repeat that command with `AUDIO_LEGACY=1` to exercise the same controls without AudioWorklet. The native Web Audio host cannot validate browser autoplay or iPhone audio routing.

`audit-tables.mjs` checks the [audio measurements](../../docs/reference/replay-audio.csv) against the approved lap times and checks the [vehicle ray totals](../../docs/reference/vehicle-visibility.csv) for every car and camera. Each audio row gives the simulated lap duration. The measurement continues for half a second after the timing line, rounded up to the next 128-sample block. The quietest interval uses complete, non-overlapping 200 ms windows.

`audioLaps.mts` checks each sample of all stock laps in both directions for invalid values, clipping and silent intervals. Supply a list of circuit IDs to restrict the scan. `soundBench.mts` reports median thread CPU time for 18-second mixes with control packets prepared ahead of time. Pass multiple WASM files to compare builds with the same bank and kernel interface.

`sound.mts` writes a new stereo 16-bit WAV. Arguments are the output path, vehicle ID, layout ID, start and duration in **seconds**, and view. A negative start wraps across the finish. Options include `REVERSE=1`, `RATE=2`, `FPS=30`, `HZ=44100` and `LEAD=.32` to place the second car 320 ms ahead. `TRACE` logs time, speed, gear, RPM, throttle, brake and tyre scrub. The offline export uses the same [DSP and contact maps](../../tools/audio/README.md) as the application.

To reproduce the fullscreen phone framing from the [display check](../../docs/reference/displays.json), run the following. This draws the entire camera image, including the extra area behind the 69 px playback bar. The HTML controls themselves are separate from the WebGL pass.

```sh
W=844 H=390 FOV=59 TRANSPORT_PX=69 REVERSE=1 CHECK_VISIBILITY=1 STAMP=phone node --import tsx scripts/review/native.mts cota-gp aeroFormula 1720 1730
```

## Canvas 2D

The [software checks](../../tools/portable/README.md) use this host with `SOFTWARE=1`. Set `RASTER_WORKER` to the path of the built portable worker to compare the asynchronous and direct paths. Set `SAVE_FRAMES=1` to inspect the generated canvas images.

## Material checks

`CHECK_CONTACT=1` renders each exterior view twice and reports how the [road projection](../../src/three/roadContact.ts) changed the image. It fails if the projection adds draws, increases triangle count, brightens any channel by more than one code value or has no effect. At the first position it also compares the first image with a repeat after the environment map has been filtered. This avoids comparing counters that Three.js resets inside its initial reflection pass.

`CHECK_FINISH=1` cycles the three finishes at fixed camera and paint settings. It requires each finish to change pixels and an exact match on returning to the initial setting. Shader count, draw calls and triangle count must remain unchanged. Use `FINISH=Gloss`, `FINISH=Satin` or `FINISH=Race-worn` for an individual run.

```sh
W=1024 H=576 CHECK_CONTACT=1 node --import tsx scripts/review/native.mts red-bull-ring-gp touringRWD 1268_orbit 1268_low 1268_side 1268_back 1268_over 1268_front
W=1920 H=1080 SSAA=2 CHECK_FINISH=1 node --import tsx scripts/review/native.mts cota-gp touringRWD 680_orbit 680_zoom
```

## Photographic viewpoints

Set `APERTURE` to 2.8, 5.6 or 11 for a paused Orbit exposure. The native renderer writes a PNG next to the regular frame, checks that the camera and render target are intact and fails on GL errors. `CHECK_PHOTO=1` also drives the mounted photo controls through cancellation, a full PNG, exit and a pixel comparison with the original scene.

```sh
W=1152 H=648 APERTURE=2.8 STAMP=exposure node --import tsx scripts/review/native.mts cota-gp aeroFormula 680_low
CHECK_PHOTO=1 W=576 H=324 node --import tsx --test scripts/review/viewport.mts
```

The [six fixed views](../../docs/reference/registration.md) render the web models in the same camera coordinates as the measured features. From the root with the native dependencies above, run

```sh
for pose in formula-side formula-front formula-rear gt-garage gt-race gt-front
do
  SSAA=3 node --import tsx scripts/review/registration.mts "$pose"
done
```

The default input is `public/drive/models` and the output is `qa/registration`. Set `MODEL_FOLDER` or `OUT` to compare a separate build. Each image uses the crop in [poses.json](poses.json), with oversampling capped by a 4,096 px working buffer. The command uses no source photographs. Run `node --import tsx --test tests/vehicle-reference.test.ts` for the geometric checks.

## Ride through the Grand Prix additions

After building every circuit, replay file and audio bank, use the native dependencies above and FFmpeg with libx264. Run from the repository root. The optional tour uses the stock forward Formula laps and the simulator's own stereo engine, tyre and track audio.

```sh
node scripts/review/tour.mjs --render --reuse --assemble
# Render and review a single circuit
node scripts/review/tour.mjs --render --reuse monaco-gp
```

The exported file `qa/calendar/tour/SmartRace.mp4` has one chapter per track in gallery order. Each chapter covers four seconds at normal replay speed. Rendering samples the lap at 30 Hz, updates mirrors at 15 Hz, then downsamples the 1920 × 1080 image to 1280 × 720. For easier comparisons the overlay includes a moving map and the Q3 median at the car's distance. Madrid uses the 2026 reference with a different rule set. The car and its instruments always follow the simulation.

To split up a render, pass a space-separated list of IDs after `--render` for each batch. Run `node scripts/review/tour.mjs --assemble` once all batches finish. The assembler verifies each recording against the current lap, scene, renderer and audio inputs. Use `--reuse` to resume interrupted work. The recording and intermediates stay under `qa/calendar/tour` and add no download to the site.
