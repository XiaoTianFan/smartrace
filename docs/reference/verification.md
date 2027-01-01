# Vehicle studio and replay verification

[Review the vehicle references](coachwork.md) · [Review all 37 layouts](../circuit-index.md)

The comparison page is now an offline reference. The production build omits its HTML, scripts, styles and plates.

## Vehicle comparison

The [design reference](../screenshots/studio/design.jpg) set the layout, colours and copy. The page uses matched orthographic images from the Blender vehicles. The reference artwork is separate from the running site. Both sides use SmartRace lettering. The earlier car uses the geometry from [df68306](https://github.com/XiaoTianFan/smartrace/tree/df68306/tools/blender), rendered at the same scale as the new car.

[Desktop, 1,344 px](../screenshots/studio/formula-en-1344.png) · [GT, 390 px](../screenshots/studio/gt-en-390.png) · [Formula front, 390 px](../screenshots/studio/front-en-390.png) · [Cup in Chinese, 320 px](../screenshots/studio/cup-zh-CN-320.png)

![Vehicle comparison print proof](../screenshots/studio/formula-en-1344.png)

I inspected the concept and the rendered proofs with `view_image`. The desktop reference and implementation agree on these features.

* The SmartRace wordmark, vertical divider and Vehicle studio label share a header with the language control and lime Open replay link.
* The three vehicle options sit on the left, the four angles on the right. Lime rules identify the two current choices.
* The side photo spans the page. Previous is on the left, Rebuilt on the right. The white divider starts at 35%.
* The ruler runs from 0 to 6 m under the side image, with even 1 m intervals. The shorter front and rear plates carry a 3 m ruler.
* The figures follow Length, Width, Wheelbase and Height. Each pair reads from the former dimension to the rebuilt one, in millimetres.
* The axle alignment sentence and Reference notes link end the comparison. The default English labels match the concept. The rebuilt Formula length now reads 5,616 mm following the front wing and tail revisions. The car numbers and lettering are part of the custom paint.

The former nose and front axle sit farther back than the illustrative concept. This is intentional. Both images use the actual vehicle meshes, the same 5 mm per pixel scale and the same axle midpoint. In Chinese the labels are translated. On narrow screens the selectors wrap, the measurements use two columns and the controls sit above the image. This keeps the Cup's wing visible and leaves the divider's full travel available. The revised rules keep the Rear button in view and improve arrow contrast.

The proofs use React static markup, WeasyPrint and Poppler at 96 dpi. For this print check, container units and breakpoints were evaluated for each width. The proof substitutes a fixed clip at the default split for the native range input and omits hover styling. These proofs verify the design in static layout. They do not establish browser-specific behaviour. The cloud browser failed to start its sandbox. No external browser or real-device FPS test was run.

The [interaction tests](../../tests/studio.test.ts) check all 24 image sizes, the selected pair, URL handling, switching car and angle, moving the divider, language selection and the link into the corresponding replay. The studio uses a separate Vite entry. It imports no 3D renderer or lap files.

## On-track checks

### Earlier fullscreen instrument layout

[Open the Austin driver view](https://smartrace.xiaotianfanx.com/?view=driver&track=cota-gp&car=aeroFormula&at=680&lens=42) · [1,280 × 720](../screenshots/replay/hud-1280.png) · [844 × 390](../screenshots/replay/hud-844.png) · [390 × 844](../screenshots/replay/hud-390.png)

At 680 m the Formula display and the telemetry overlay both read 72 km/h, 26° left, 0% brake and 55% throttle. The timeline has 48 px of vertical space on desktop. The phone checks include 21 and 34 additional pixels for the safe area. The narrow pedal panel is 100 px wide to fit the full throttle label and a three-digit percentage.

These static layout proofs predate the centred cameras, shift lights and sound controls. The [current cockpit and onboard images](../drive-3d.md) show the updated vehicle frames. Each uses the mounted React view, the native WebGL framebuffer and a static print of the controls with WeasyPrint and Poppler. The print pass resolves breakpoints, intrinsic control widths, SVG colours and the safe area at each size. It substitutes a simple line for the system slider. It cannot verify touch targets in a mobile browser, the browser fullscreen prompt or motion during the fade.

![Static layout proof of the Formula cockpit, pedal readings and fullscreen controls](../screenshots/replay/hud-1280.png)

### Browser checks

The [mobile editor test](../../tests/check-grand-prix.py) drives the built application. It compares the playback clock with the offline records after applying each change and again after restoring the default. A one-millisecond allowance covers rounding in the table and on the display. For each engine this covered 72 changes and 72 restores.

| New forward Formula laps | Chromium 156 | WebKit 26.5 |
| --- | ---: | ---: |
| Alternative corner | 20 | 20 |
| Named driver setup | 19 | 19 |
| Single braking zone | 13 | 13 |
| Fastest line | 20 | 20 |

In Madrid the test switches between Norris and the 2026 Q3 field. The chart uses the same sign at 1,440 m while the stop moves between labels T5 and T5a. It checks that changing the reference preserves the candidate time. [Instructions for both engines](../../scripts/review/README.md#test-the-editor-in-a-browser) use a mobile viewport with touch input.

Additional checks on the production build covered calendar order, opening a particular turn, changing the car while a lap loads, back and forward history and retrying a custom-car link after a simulated outage. The 2025, 2026 and 2027 selectors showed 24, 23 and 24 entries. The 20 qualifying links opened the indicated driver and section, including a run through the picker with Chinese controls.

In the 3D viewport we checked that the signed time gap in Shanghai matched the chart and that the channel stayed pinned through a switch to the Madrid cockpit. [Braking board links](markers.md) in Melbourne, Imola, Budapest and Madrid opened within one scrubber step of their intended approach. That checks internal alignment. The locations themselves are estimated. Zandvoort's 850 m cross-section opened at the same place on the return lap at 3,409 m with the slope reversed.

On the full Jeddah map the T1 and T2 apexes were only 5.1 CSS pixels apart at phone width. Both engines selected them individually by the point and by the offset number. The map kept the selected turn after a drag. We used a two-contact pinch in Chromium and tapped the zoom controls in WebKit. Opening the comparison and closing it by keyboard returned focus to the trigger.

We used both WebGL and the CPU renderer to open a Formula cockpit on each new circuit. On the CPU path we waited for the car position and camera reported by the displayed canvas. The [playback test](../../tests/check-grand-prix.py) checked all four camera angles, pitch, Formula halo, saved settings, fullscreen, playback speed and seeking by touch. It also checked that the first step after Play moved the car forward, both stereo output meters showed a signal before muting and after unmuting, and changing graphics modes kept the same position.

At [390 px wide](../screenshots/replay/singapore-mobile-scrub.png) the fullscreen seek control measured 170 × 36 px in Chromium. At [320 px with Chinese labels](../screenshots/replay/singapore-zh-full.png) it measured 100 × 36 px. The speed menu previously squeezed it to a width of 32 px. Selecting the CPU option when Auto already used the CPU kept the original canvas. The preference survived reloads and a switch from Singapore to Monaco.

The recovery test induced WebGL context loss and separately blocked the first attempt to load the Melbourne models. Switching to CPU brought back the requested frame at 1,006 m in both cases. With WebGL unavailable, the app also recovered from a blocked worker by drawing on the main thread. When the raster module or canvas update failed, the simplified vector view opened at the same position.

In a separate check we hid the WebGL renderer name and delayed the animation callbacks. The car continued past 1,006 m on the CPU canvas and the saved choice stayed on Auto. We also observed the automatic change during the WebKit test at Madrid without injecting any delay. For a manual override, choose **View and livery → Graphics**.

These were Linux browser runs with simulated touch input. The main phone viewport was 390 × 844 CSS pixels. The checks also included a tablet layout and desktop controls. WebGL testing here used software graphics. These results measure behaviour and alignment. They do not predict performance on a physical phone.

### Replay checks

* The [stereo render](../../scripts/review/audioLaps.mts) checks the three cars on [37 layouts in both directions](replay-audio.csv). The 48 kHz pass processed 2,232,380,160 channel samples, including 9,392 gear changes. The highest sample was −1.62 dBFS before master volume. The quietest 200 ms window measured −25.50 dBFS RMS. These are checks for numerical validity, clipping and gaps. The soundtrack uses original effects and estimated shift points.
* The [application test](../../scripts/review/app.mts) changes pitch, switches off the halo, restores the original frame, seeks in fullscreen and checks that the telemetry catches up. With the built audio bundle it also checks the meters, mute and resume on a single audio graph. These tests use mounted components, native ANGLE and a separate audio thread. They do not measure Safari layout, gesture policy or device frame rate.

* [Driver camera framing](displays.json) covers 110,616 positions sampled every 10 m across all 222 stock laps. The [projection check](../../scripts/audit-displays.mts) uses the deployed instrument anchors, live steering, suspension, viewing direction and four corners of the 140 × 85 mm panel. At the default pitch, the check tested 56,635,392 views with 32 lens settings, two motion settings, four normal windows and four fullscreen layouts. In fullscreen the check uses the space above the playback bar. The bar reserves 48 px at 1,920 × 1,080 and 640 × 360, 69 px at 844 × 390 and 82 px at 390 × 844. No display corner crossed the frame edge or entered that reserved area. The closest margin in landscape was 2.564% of the frame dimension at [Zandvoort, reverse, 3,410 m](https://smartrace.xiaotianfanx.com/?view=driver&track=zandvoort-gp&car=aeroFormula&dir=reverse&at=3410&lens=59). The smallest portrait margin was 25.866%. These margins are relative to the unobstructed viewing area. The physical wheel or arm can still pass in front of a readout. The HUD also shows the modeled speed, steering angle and pedal values.
* Run `npm run --silent audit:displays > displays.json` to repeat the sweep. For a single circuit use `npm run audit:displays -- spa-francorchamps-gp`. The script also records how much of the screen lies above the car's projected forward direction. This is a local direction on a slope. Hills, trackside structures or a turn may obscure the distant road.
* [Pit windows and distance boards](paddocks.md#seeing-into-the-paddock) have separate geometry checks. The [software drawing checks](../../tools/portable/README.md) use the same mounted viewport and compare direct drawing with the packaged WebAssembly module running on a worker.

* [The camera comparison](registration.md#from-the-car) documents how the elevated Formula lens was adjusted to the Bahrain preview. The [onboard tests](../../tests/onboard.test.ts) project the actual compressed mesh, check sight lines, switch views and verify the lens follows the chassis. [Interior clearance](interior.json) records the steering sweep for each vehicle.

* [On-track images](../screenshots/replay) use the actual Three.js shaders, deployed GLBs, environments, instruments and vehicle rig through native ANGLE WebGL2. The high-resolution documentation images use extra sampling for stills.
* [Mounted view tests](../../scripts/review/viewport.mts) exercise landscape and portrait views, camera and model changes, playback and the fullscreen event flow. [The mounted study](../../scripts/review/app.mts) also runs the bundled worker and covers a deep link, transport, seek, edit and baseline comparison. The test host simulates the browser fullscreen API. It checks the 42° link, changes to 59° and back, enters fullscreen, seeks without resetting the camera, switches modes and exits. Each car also runs through the frame with the largest steering angle in the selected lap.
* [Contact checks](contact.json) sample all four tyre centres at each stored station and three intermediate frames, both directions, for each car and track. [Visibility checks](visibility.json) compare the uncut and indexed scene as RGBA pixels. [Clearance checks](clearance.json) compare the surface to the reconstructed road. The [chase camera test](chase.json) checked five rays at each of 1,105,026 frames. All 5,525,130 rays had a clear view of their targets. These measure consistency within the reconstruction. The road data, visual suspension rates and simulated inputs have different uncertainties from surveyed and recorded telemetry.
* Run `npm test`, `npm run build` and `SUBSTEPS=4 npm run audit:contact` from the repository root. After deployment, `python3 scripts/verify-deployment.py` checks the production HTML, startup chunks, worker, 3D resources and lap files against the local source assets. Add `--dist dist` to compare the exact paths and bytes of the build outputs, including all fonts and both workers.
