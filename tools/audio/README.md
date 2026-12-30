# SmartRace audio

Use **Play** in either view. Sound starts only on a user gesture. The [mixer](../../src/components/SoundControls.tsx) saves its five levels and mute state in local storage. The simulator needs no microphone permission, external audio service or streaming decoder.

## Runtime

1. [AudioSession](../../src/audio/session.ts) creates one interactive Web Audio context. An audible play or unmute requests the mixer, its WebAssembly program and the sound bank. The initial page and a cold muted replay do not fetch them. A short gain ramp precedes suspension on pause, mute or page hide.
2. [Microphones](../../src/audio/signal.ts) samples the same point of the lap as the display. Position, direction, speed, brake, throttle, lateral/longitudinal tyre demand and the visible baseline drive the mix. Only the newest pending update survives backpressure. A seek resets shift triggers and old wall reflections.
3. The [AudioWorklet](../../src/audio/mix.processor.ts) renders stereo in 128-sample blocks using [engine.c](engine.c). No memory grows on the audio thread. A WebView without a usable worklet can use the same engine with a 1,024-sample ScriptProcessor buffer on the UI thread. If audio fails altogether, playback remains available and the speaker offers a retry.
4. [Powertrain](../../src/audio/powertrain.ts) estimates gear and RPM from road speed and final drive. Those estimates drive the physical instrument, HUD and sound. Torque cuts, downshift blips, intake, pressure release, overrun and transmission noise modulate the three angular engine loops. Simulated firing orders give the open car, GT and Cup different voices. Playback speed sets the rate of events. RPM sets motor pitch.
5. The contact layer follows both axles, the outside tyre load, the driven axle and brake demand. A tyre leaving the rubbered line picks up coarser rolling noise. White paint, kerb ribs and loose margins depend on tyre overlap. At Indianapolis the front and rear axles reach the seven 130.6 mm brick courses at different instants. Their predicted arrivals use the audio clock, so a short crossing can fit between two video frames.
6. Wall reflection times depend on lateral distance. Occupied risers, the pit wall and bridges contribute to the track ambience. Cabin filtering, wind and exhaust perspective change with the camera. The comparison car has distance roll-off, panning and a Doppler shift. Near coincidence suppresses a duplicate engine.

The mixer normally fades if it receives no new control packet for 420 ms. It allows 560 ms on startup. During a series of slow frames the most recent update interval can extend that limit to 960 ms. Regular updates bring it back down. Pause, mute and page hide fade the master immediately and suspend the audio context independently.

The original effects were generated with Sound and processed for this replay. They include no music or broadcast recordings. The longitudinal solver does not measure transmission, acoustic response or tyre temperature. The mix illustrates a lap and does not affect its timing.

## Packaged resources

* [paddock.srb](../../public/drive/sound/paddock.srb) is the deployment source. The 603,268-byte bank contains 12 mono regions. A little-endian `SRB2` signature and uint32 count precede 12 entries of an eight-byte ASCII name, uint32 rate and uint32 frame count. The first three rates are samples per 720 crank degrees and their data uses signed 16-bit PCM. The other rates are samples per second. The other regions store a sign bit and a seven-bit square-root magnitude, expanded once on initialization.
* [acoustics](../../public/drive/acoustics) contains one `SRF2` per layout. The 20-byte little-endian header gives the magic, section count, forward station count, float32 lap length and number of rubber-map repeats. A 48 × 32 one-byte footprint map comes from the shipped rubber texture. Each 34-byte section stores a position, signed road normal, left and right road boundaries, runoff widths, crest, nearby wall, stand and reflection coefficients, then the dry groove offset in millimetres. Both directions use the same forward coordinates. An unavailable section map leaves engine, grip, wind and baseline audio active.
* [engine.wasm](../../src/audio/engine.wasm) is compiled ahead of time. Run `npm run build` at the repository root to use the packaged resources. Vercel needs neither Zig nor Blender.

## Rebuilding and testing

Rebuild the DSP after editing C. Use Zig 0.14.1, or set `ZIG` to its executable.

```sh
bash tools/audio/build.sh
node --import tsx --test tests/audio*.test.ts tests/resource-pack.test.ts
node --import tsx scripts/review/soundBench.mts
```

Rebuild the section maps if circuit geometry, crowd positions or the rubber texture change. Use the [Blender environment](../README.md) with the station guides and SciPy installed.

```sh
node --import tsx tools/circuits/guides.ts
OPENBLAS_NUM_THREADS=1 blender -b --python-exit-code 2 -P tools/circuits/acoustics.py
```

For sound design changes, [prepare.py](prepare.py) accepts a directory of 48 kHz, 16-bit WAV sources. The original unedited takes are outside the repository. The shipped bank is sufficient for playback, builds and all tests. To author a replacement, provide `formula`, `gt`, `cup`, `scrub`, `rotor`, `road`, `crowd`, `shift`, `overrun`, `air` and `gravel` WAV files. Adjust the take windows and firing bands in `export()` for the new recordings. The script uses NumPy and SciPy for filtering, order tracking, resampling and crossfades.

```sh
python3 tools/audio/prepare.py /path/to/wav-sources --out /tmp/candidate.srb
```

See [native review](../../scripts/review/README.md) for rendering WAVs and testing the bundled processor on a separate audio thread.
