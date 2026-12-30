# Inspect replay data, geometry and materials

## Compare the qualifying chart and 3D readout

Run `node --import tsx --test scripts/review/qualifying.mts` from the repository root after `npm ci`. This check uses the stock lap files and React test renderer. It needs no graphics setup. It selects each available driver, annual field and combined field, follows each channel in the replay, and compares the displayed values at three positions. It checks every sample for missing or invalid numbers and negative zero. Clear wheel readings and gaps remain distinct.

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

`check-views.mjs` uses the stations and car selections in [the 85-view report](../../docs/reference/visibility.json). It renders each view twice with guide markings at 512 × 288 and compares every RGBA byte before encoding. Both runs use the same shadow shapes. The first uses whole meshes. The second selects visible ranges independently per pass and omits bodywork behind the cockpit. Use `CHECK_VISIBILITY=1` with one `native.mts` command to inspect a single angle. A difference returns a nonzero exit code.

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
node --import tsx scripts/review/audioLaps.mts
node --import tsx scripts/review/soundBench.mts
TRACE=1 node --import tsx scripts/review/sound.mts qa/indy.wav aeroFormula indy-sport-historic -1.1 9 onboard
MIX='{"motor":0,"opponent":0}' node --import tsx scripts/review/sound.mts qa/contact.wav touringRWD spa-francorchamps-gp 0 15 driver
```

The first command compares the Vite AudioWorklet on a separate audio thread against the reference kernel at 44.1 and 48 kHz. With `AUDIO_DIST`, the mounted app also checks play, mute, the stereo meters, pitch and the Formula halo. Repeat that command with `AUDIO_LEGACY=1` to exercise the same controls without AudioWorklet. The native Web Audio host cannot validate browser autoplay or iPhone audio routing.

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
