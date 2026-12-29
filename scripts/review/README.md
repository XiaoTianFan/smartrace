# Inspect replay geometry and materials

This optional test uses the app's Three.js camera, lighting, instrument and mirror code in a native OpenGL ES 3 context. Run it from the repository root on a supported desktop. The reference machine uses Linux x64, Node 24, ANGLE and the root lockfile. Install the optional renderer separately so its native dependencies never ship on Vercel.

```sh
npm ci
npm ci --prefix scripts/review
W=704 H=396 node --import tsx --test scripts/review/viewport.mts
W=2560 H=1440 SSAA=2 STAMP=austin node --import tsx scripts/review/native.mts cota-gp aeroFormula 0 630 680 680_orbit 680_high 4818_chase
PATTERN='Twin stripes' W=2560 H=1440 SSAA=2 node --import tsx scripts/review/native.mts yas-marina-gp touringRWD 4190 4415 4180_orbit
W=420 H=752 REVERSE=1 node --import tsx scripts/review/native.mts spa-francorchamps-gp momentumFWD 500 1200_low 1200_profile
```

The `viewport.mts` integration test mounts the React view against native graphics and a small host shim. It checks the WebGL frame buffer, pedal values, orbit gestures, camera changes, paint changes and asset reuse when swapping the car or track. It does not exercise browser layout, native fullscreen or an actual device. Set `W=418 H=738` for portrait optics.

For `native.mts`, the last arguments are stations in metres in the selected direction. Suffixes include `_chase`, `_orbit`, `_profile`, `_high`, `_low`, `_back`, `_zoom` and `_top`. The default is first person. The log reports the output filename under `qa/`, elapsed milliseconds through synchronous readback, GLES error code, main-view draw calls and triangles. Compilation and software rendering overhead make these times unsuitable for estimating device frame rates. The review tool checks shaders and geometry. HTML controls and the CSS overlay require separate UI testing.

Set `GUIDES=1` for racing lines, `HALO=0` to remove the middle post, `STILL=1` to disable camera motion or `FOV=63` for a different driver lens. Override colors with `PAINT='#152b48,#ef3820,#f7fcfa'`. `SSAA=2` outputs half-size renders after supersampling. For culling comparisons, repeat a run with `DISABLE_TILES=1` and a second `STAMP`. The compared files should have the same pixels.
