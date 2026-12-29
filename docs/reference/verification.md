# Vehicle studio and replay verification

[Open Vehicle studio](https://smartrace.xiaotianfanx.com/studio/) · [Review the vehicle references](coachwork.md) · [Review all 17 circuits](../circuit-index.md)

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

* [The camera comparison](registration.md#from-the-car) documents how the elevated Formula lens was adjusted to the Bahrain preview. The [onboard tests](../../tests/onboard.test.ts) project the actual compressed mesh, check sight lines, switch views and verify the lens follows the chassis. [Interior clearance](interior.json) records the steering sweep for each vehicle.

* [On-track images](../screenshots/replay) use the actual Three.js shaders, deployed GLBs, environments, instruments and vehicle rig through native ANGLE WebGL2. The high-resolution documentation images use extra sampling for stills.
* [Mounted view tests](../../scripts/review/viewport.mts) exercise landscape and portrait views, camera and model changes, playback and the fullscreen event flow. [The mounted study](../../scripts/review/app.mts) also runs the bundled worker and covers a deep link, transport, seek, edit and baseline comparison. The test host simulates the browser fullscreen API.
* [Contact checks](contact.json) sample all four tyre centres at every stored station, both directions, for each car and track. [Visibility checks](visibility.json) compare the uncut and indexed scene as RGBA pixels. [Clearance checks](clearance.json) compare the surface to the reference road. These measure consistency within the reconstruction. The road data, visual suspension rates and simulated inputs have different uncertainties from surveyed and recorded telemetry.
* Run `npm test`, `npm run build` and `npm run audit:contact` from the repository root. After deployment, `python3 scripts/verify-deployment.py` checks the production HTML, startup chunks, worker, 3D resources, comparison page and all 24 plates against the local source assets.
