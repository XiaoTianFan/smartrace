# Rendering SmartRace with Canvas 2D

WebGL 2 is the default. If creating that context fails, the app can still draw the Blender geometry into a 2D canvas. Only this path loads [the software renderer](../../src/three/portableRenderer.ts), the [render worker](../../src/three/portable.worker.ts) and [portable.wasm](../../src/three/portable.wasm). A 2D context or WebAssembly failure leaves the lightweight SVG camera available.

## Running the checks

The prebuilt module has no imports. It does not need a compiler on Vercel. To rebuild from [draw.c](draw.c), use Zig 0.14.1. From the repository root run the following.

```sh
ZIG=/path/to/zig tools/portable/build.sh
git diff --exit-code src/three/portable.wasm
node --import tsx --test tests/portable.test.ts
```

The [review host](../../scripts/review) supplies the same React driving view used for WebGL. After installing those optional dependencies and running `npm run build`, compare the measured frames. The second command runs a separate worker thread using the actual Vite worker. The host supplies Canvas 2D, an animation clock, resize and fullscreen events. It does not measure speed on the user's device.

```sh
SOFTWARE=1 W=760 H=428 node --import tsx --test scripts/review/viewport.mts > direct.log
SOFTWARE=1 W=760 H=428 RASTER_WORKER=$(find dist/assets -name 'portable.worker-*.js') \
    node --import tsx --test scripts/review/viewport.mts > threaded.log
diff <(grep -E '^(cota|yas)' direct.log) <(grep -E '^(cota|yas)' threaded.log)
```

Set `SAVE_FRAMES=1` to retain the 2D canvas frames in `qa/`. The mounted test checks instrument values in the React view separately. At 760 × 428, all ten RGBA frame hashes matched. The views include a moving steering wheel, an elevated onboard camera, a close exterior shot, car and circuit changes and custom paint.

## What the fallback renders

* It reuses the camera poses, track visibility, tyres, suspension, driver, ghost, steering and mirrors. The rasterizer clips triangles crossing the near plane, interpolates attributes in perspective and applies mipmaps, sunlight, a depth buffer, atmospheric fog, simplified reflections and a 512 × 512 local shadow map. The instrument cluster uses a small canvas texture.
* Each large mesh has boxes for sequential groups of 64 triangles. A group outside the camera or hidden behind previously drawn opaque surfaces skips vertex processing. Buffer edits, including moving grip shapes, regenerate the affected bounds.
* A [command buffer](../../src/three/portableCommands.ts) sends geometry and texture data when they change. The worker holds the scene between frames. When it is busy, the next draw uses the latest requested position. One frame can be in flight. The software canvas reports the most recent time from submission through presentation in `data-raster-ms`.
* On hosts without Worker support the same module runs on the calling thread. The linear memory has a 256 MiB maximum. A free list reuses allocations after cars, tracks and textures are disposed. A failed allocation switches to the smaller vector scene.
* The moving view uses at most about 315,000 pixels and pause restores up to 1.44 million. The WebGL path has finer highlights, surface detail, reflections and window effects, and supports the lens and photo controls. Software playback can be slower, especially at the first draw of a track or after a car change.
