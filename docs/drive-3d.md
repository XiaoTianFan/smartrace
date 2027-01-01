# SmartRace driving replay

[Open the driver camera](https://smartrace.xiaotianfanx.com/?view=driver) · [Onboard camera](https://smartrace.xiaotianfanx.com/?view=onboard&track=spa-francorchamps-gp&car=aeroFormula&at=819) · [Chase camera](https://smartrace.xiaotianfanx.com/?view=chase) · [Orbit](https://smartrace.xiaotianfanx.com/?view=orbit) · [Track map](https://smartrace.xiaotianfanx.com/?view=map)

Choose **3D**, then **Driver**, **Onboard**, **Chase** or **Orbit**. The sliders button opens **View and livery**. In Driver, Onboard and Chase, **Pitch** adjusts the view by up to 20° up or down from each camera’s usual aim. Each setting is independent. Large angles can put the road or dashboard outside the frame. Use **Reset camera** to get back to the default.

In Orbit, **Pitch** moves between a low view and a nearly overhead view while keeping the car centred. Drag to rotate, pinch or use the zoom buttons to move closer. With the viewport focused, the arrow keys and plus or minus move the camera. Home resets Orbit.

In the Formula **Driver** and **Onboard** views, switch off **Halo** to hide the entire arch, post and centreline pressure probe. Exterior views and the baseline car retain them. To compare setups, show the baseline and edit the candidate. The two cars separate according to elapsed model time. The ghost fades at overlap and at long range.

**Driver** puts your eyes in the seat. **Onboard** looks along each car’s longitudinal centreline, from above the Formula cockpit or between the seats of the GT and Cup. The fixed lens stays with the body through braking, kerbs and banking. The helmet follows steering and acceleration when camera motion is enabled. Switch cameras while playing, paused or in fullscreen.

In **View and livery → Graphics**, **Auto** uses WebGL 2 on hardware graphics. When the browser identifies its WebGL driver as a software rasterizer, Auto prefers the CPU worker. It also tries the worker if four consecutive advances during visible playback each take over 450 ms, or two in a row each take over 1.2 seconds. That switch lasts only for the current view. The active path appears next to Auto. **WebGL** provides the detailed materials and photo mode. **CPU** keeps the same Blender geometry and instruments with simpler reflections. You can switch at a paused corner or choose another mode from the error panel if a renderer fails. When you change graphics during playback, the clock waits and the sound fades while the new scene loads. The first picture shows the point where playback stopped, then the lap continues automatically.

The browser saves the selected graphics preference, view, pitch, Driver lens, motion, Formula halo, guide and telemetry switches, per-car framing and colours, Orbit angle and zoom, and photo controls. Each circuit also remembers its last manual map position, zoom and rotation. Automatic following leaves that position intact. A link with a particular camera, angle, framing or lens opens with those choices. When storage is unavailable, controls still work for the current session.

| [Formula at Austin](https://smartrace.xiaotianfanx.com/?view=onboard&track=cota-gp&car=aeroFormula&at=680) | [GT at Spa](https://smartrace.xiaotianfanx.com/?view=onboard&track=spa-francorchamps-gp&car=touringRWD&at=819) | [Cup at Spa](https://smartrace.xiaotianfanx.com/?view=onboard&track=spa-francorchamps-gp&car=momentumFWD&at=819) |
| --- | --- | --- |
| ![Formula onboard](screenshots/replay/austin-onboard.jpg) | ![GT onboard](screenshots/replay/spa-onboard.jpg) | ![Cup onboard](screenshots/replay/cup-onboard.jpg) |

Use the expand button, double-click the road, or focus the 3D view and press **F** to toggle fullscreen. **Space** starts and pauses playback when the 3D view has focus. In fullscreen, the timeline fades after 2.6 seconds of inactivity while playing. Move the pointer, tap the view or use the keyboard to bring it back. The same expand button or **Escape** returns to the normal view. Where native fullscreen is unavailable the view expands within the page.

In fullscreen, the driver camera fits the road and instruments above the playback controls. The rest of the cockpit fills the area behind the controls and becomes visible when they fade. The field of view stays steady as the controls reappear.

With camera motion enabled, the driver looks about half a second along the solved line, with a preview distance of 7 to 42 m. Grade and bank are measured relative to the current car pose. The lens and head position also respond to modeled speed, acceleration and steering. Seeking uses the same calculations as uninterrupted playback. Disable motion or enable system reduced motion for a fixed eye point.

The Formula car has a rotating wheel display. The GT and cup hatch have fixed instrument clusters and separate steering controls. Green LEDs indicate throttle and orange-red LEDs indicate braking. The screen reports modeled speed, steering and both pedals. The dashboard and the speed overlay share a gear estimate with the engine sound. Shift lights follow the estimated RPM. Each car has six starting color schemes and three editable paint channels. Choose Sweep, Twin stripes or Two-tone. The two additional patterns use coordinates fixed to the bodywork and preserve the original sculpted trim. The three finishes control the gloss of the clear coat and wear along the sills. **Satin** softens reflections. **Race-worn** adds scuffs and deposits, including a light film on the outside of the glass. The same wear remains in place throughout the lap. The browser remembers colours, pattern and finish separately for each vehicle. **Reset camera** leaves all three alone. **Factory colors** restores the selected car's original livery.

| Gloss | Satin | Race-worn |
| :---: | :---: | :---: |
| ![Gloss paint](screenshots/replay/finish-gloss.jpg) | ![Satin paint](screenshots/replay/finish-satin.jpg) | ![Worn paint](screenshots/replay/finish-worn.jpg) |

Compare the finishes from [the same corner in Austin](https://smartrace.xiaotianfanx.com/?view=orbit&track=cota-gp&car=touringRWD&at=680). Zoom in and look at the reflection on the wheel arch and the edge below the door.

The sleeves bend at the elbows. The wrists follow the wheel and the shoulders advance slightly for a long reach. The gloves stay on the grips in ordinary bends. At larger steering angles, as at [Turn 3 in Austria](https://smartrace.xiaotianfanx.com/?view=driver&track=red-bull-ring-gp&car=touringRWD&at=1264), the lower hand releases first, followed by the upper hand. For each additional half turn, the animation checks whether the same steering excursion reaches 144° into that turn. The hands and sleeves return to the same pose when scrubbing across a lap boundary. The animation interprets the simulated steering channel. The wheel and its display rotate by the full modeled angle.

On tall screens the camera reveals the column, suit and knee panels below the wheel. The open car has a recessed carbon tub and a padded return around the cockpit. The GT has a bank of switches on the sloped transmission tunnel. The Cup has a tall blue sequential lever. Both are fixed details. The lap model has no gear-change input. In the two enclosed cars, the glass reflects the dashboard and its vents. Blender traces the reflection from the driver's eye. Its strength follows the viewing angle and sun. The reflected shapes stay fixed on the glass, so the map omits the moving controls and hands.

The four hubs now follow the rendered road separately. A short history of simulated acceleration drives body pitch and roll. The driver's eyes, mirrors and column ride with the body. The same frame reproduces the same pose after a seek. Turning off motion keeps the wheels on the road and removes the load response. The spring and roll rates in [suspension.ts](../src/three/suspension.ts) are visual estimates.

The [vehicle measurements](reference/coachwork.md) include tyre and glass heights and the dimensions of the reference cars.

In **Onboard**, open **View and livery**. **Wide** shows the wheel, mirrors and road. **Track focus** keeps the camera at its mounting point and narrows the view around the approaching corner. The choice is saved per car. [Try it at Austin Turn 19](https://smartrace.xiaotianfanx.com/?view=onboard&track=cota-gp&car=aeroFormula&at=4900&framing=track). Link to either framing with `framing=wide` or `framing=track` and a car ID.

### Set the driver lens

Open **View and livery** in Driver and move **Lens** toward 42° for a closer look at the hands, displays and pedal bars. The default 59° shows more of the road and mirrors. At 73° you see the widest view. The camera tilts down slightly at tighter settings so the rotating Formula display stays in frame. The tilt follows the turn with motion enabled. The eye point stays attached to the seat. Speed can add up to 3.5° to the chosen angle and tall windows widen the view to keep both grips visible.

| [Austin · Formula](https://smartrace.xiaotianfanx.com/?view=driver&track=cota-gp&car=aeroFormula&at=680&lens=42) | [Spa · GT](https://smartrace.xiaotianfanx.com/?view=driver&track=spa-francorchamps-gp&car=touringRWD&at=914&lens=42) | [Yas Marina · Cup](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=momentumFWD&at=3700&lens=42) |
| --- | --- | --- |
| ![Rotating display and pedal bars at Austin](screenshots/replay/formula-lens42.jpg) | ![Braking uphill at Spa](screenshots/replay/gt-lens42.jpg) | ![Fixed instrument cluster through the wheel at Yas Marina](screenshots/replay/cup-lens42.jpg) |

For a link that opens with a particular driver lens, add `&lens=42` through `&lens=73` in whole degrees. Omit this parameter to keep the viewer's own setting. The [camera check](reference/verification.md#on-track-checks) measures the panel edges even as the car pitches and rolls. At large steering angles a sleeve or rim can briefly block a readout. Leave **Telemetry overlay** on to see those same values in the overlay.

## Replay sound

Press **Play** in Map or 3D to start the sound. Use **M** or the speaker to mute. The arrow beside the speaker opens **Sound mixer**. Set the master volume, then balance **Engine**, **Tyres & brakes**, **Wind & crowd** and **Baseline car**. The two small meters show the left and right output levels while the mixer is open. Volume and mute carry over to the next visit. **Reset mix** restores the initial levels. If a mobile browser pauses audio after an interruption, tap **Retry sound**.

Try the [Indianapolis straight](https://smartrace.xiaotianfanx.com/?view=onboard&track=indy-sport-historic&car=aeroFormula&at=0). Listen for the first upshift, the lift before the braking zone and the rev matching on the way down. Lower **Engine** to isolate pad and tyre noise. The grip sound follows each axle’s load, speed and position in the rubbered groove. The two axles cross the brick strip at different times. Kerbs and gravel sound only when a tyre reaches them. The default studies normally stay on the asphalt.

Switch from the seat to Chase to hear more exhaust and wind. In Orbit the mix changes with the viewing angle. Edit the line or pin a different baseline to hear a second car as it separates. The sound follows relative position and closing speed. Overlapping cars share one voice.

The Formula HUD also shows DRS travel on courses with low-drag windows. Its bar follows the 15 m opening and 20 m closing ramps used by the physics model. Deployment reduces drag and downforce and changes the sprung body's compression. A car configured with both reductions set to zero has no active indicator. See the [observed DRS comparison](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&at=1880&panel=pace&after=T5&channel=wing) for the pre-2026 switch measurements. The 20 new venues also have [trackside activation references](reference/markers.md#activation-lines-and-wing-travel). Select **DRS open** and choose an activation line to approach it in 3D with the selected year or driver’s readings. Madrid has 2026 Straight Mode signs on its speed comparison.

To see the wing move, [start before the Monza straight](https://smartrace.xiaotianfanx.com/?track=monza-gp&view=chase&car=aeroFormula&at=2990). The physical flap, its shadow, the comparison car and its lower-detail model each use the relevant lap’s wing position. The wheel indicator lights at half travel. Scrubbing reconstructs the hinge angle immediately.

The [exported-mesh check](../tools/blender/check-flap.mjs) examines the decoded web model. Across 97 span samples the opening is 11.53–12.30 mm closed and 80.72–83.76 mm deployed. The model targets the shared range in the [2023](https://www.fia.com/sites/default/files/fia_2023_formula_1_technical_regulations_-_issue_4_-_2022-12-07.pdf), [2024](https://api.fia.com/sites/default/files/fia_2024_formula_1_technical_regulations_-_issue_7_-_2024-07-31.pdf) and [2025](https://www.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf) technical regulations, articles 3.10.1 and 3.10.10. Forces use the reduced drag and downforce terms in the vehicle model. The mesh checks cover rigid geometry only.

The [gear model](../src/audio/powertrain.ts) estimates gear and engine speed from vehicle type, speed and the configured maximum. It uses eight forward ratios for Formula, six for GT and five for Cup. The soundtrack is an original simulation. The lap solver supplies no recorded RPM, shift timing or microphone channels. Playback rate changes the pace of events while pitch follows simulated engine speed. Sound and suspension effects leave lap times and pedal traces unchanged. See the [audio build notes](../tools/audio/README.md).

## Photograph a replay

In **Orbit**, choose the camera icon to pause. Rotate or zoom the view, then focus on **Nose**, **Centre** or **Tail**. Use **ƒ/11** to see the whole car clearly. **ƒ/5.6** and **ƒ/2.8** let the background fall out of focus. Choose **Capture** and then **Save PNG**. The export keeps the viewport proportions up to 1,920 pixels on its long edge and roughly two megapixels in total. Close the panel or press Escape to go back to your lap.

The photo omits guides, controls and telemetry. A 35 mm equivalent lens samples the entrance pupil from 16, 24 or 48 positions. Each sample renders from its own perspective to keep the selected plane sharp, including at the edges of the tyres and wing. The renderer adds light in a linear half-float buffer and tone maps once. Only **Capture** starts this work. Moving the camera or cancelling releases the temporary targets. The camera button needs WebGL 2 with floating-point colour targets.

| [Formula at Austin](screenshots/replay/photo-formula.png) | [GT at Spa](screenshots/replay/photo-gt.png) | [Cup at Silverstone](screenshots/replay/photo-cup.png) |
| --- | --- | --- |
| ![Formula front wing at ƒ/2.8](screenshots/replay/photo-formula.png) | ![GT front three-quarter view at ƒ/5.6](screenshots/replay/photo-gt.png) | ![Cup at ƒ/5.6](screenshots/replay/photo-cup.png) |

## See a particular corner

The [illustrated circuit index](circuit-index.md) includes links for every installed layout, with two directions and four cameras. Open **Widths** beside a layout to inspect its road, kerbs and runoff or jump to a specific turn. The [complete measurements](reference/sections.csv) cover both sides at entry, apex and exit for 261 mapped bends. They describe the modeled cross sections after local widening, tapering and pit-lane transitions.

Links accept `view`, `track`, `car`, `dir` and `at`. The last value is a distance in metres along the selected direction. Without `dir=reverse`, the link opens the forward lap. Simply following a corner link leaves the last saved study intact. An explicit shared study hash takes precedence. A camera link does not change paint or instrument settings.

For a repeatable exterior view, choose an angle in Orbit or add `angle=side`, `front`, `rear`, `top` or `quarter` to an Orbit link. The view stays relative to the car as you move along the course. The [coachwork notes](reference/coachwork.md) include fixed-scale side views, vehicle dimensions and sources.

[![GT approaching Eau Rouge at Spa](screenshots/replay/spa-cockpit.jpg)](https://smartrace.xiaotianfanx.com/?view=driver&track=spa-francorchamps-gp&car=touringRWD&at=819)

| [Austin · Formula](https://smartrace.xiaotianfanx.com/?view=orbit&track=cota-gp&car=aeroFormula&at=680) | [Yas Marina · GT](https://smartrace.xiaotianfanx.com/?view=orbit&track=yas-marina-gp&car=touringRWD&at=4180) | [Silverstone · Hatch](https://smartrace.xiaotianfanx.com/?view=orbit&track=silverstone-gp&car=momentumFWD&at=3463) |
| --- | --- | --- |
| ![Formula in teal and gold](screenshots/replay/austin-orbit.jpg) | ![GT with twin stripes](screenshots/replay/yas-orbit.jpg) | ![Hatch with two-tone paint](screenshots/replay/silverstone-orbit.jpg) |

These are [native Three.js renders](../scripts/review) from the shipped meshes and replay files, supersampled at 2560 × 1440. They show examples of paint choices. HTML controls, the CSS overlay and virtual guides are omitted.

## What is reconstructed

The 37 installed layouts follow the study's centerlines, available elevations and timing. Driving in reverse keeps scenery in the same world coordinates. Trackside structures, painted areas and kerb dimensions are visual estimates. The cars are original studies of an open single-seater, a rear-drive GT and a compact front-drive hatch. They have distinct bodies, driver positions and suspension or cage detailing.

The [20 new Grand Prix layouts](pace/season26/README.md) register local relief to the height channel of the qualifying traces. [Melbourne and the Americas](reference/americas26.md), [Europe](reference/europe26.md) and [Asia](reference/asia26.md) document how landmarks, shoulders and sight lines change around each lap. At Suzuka the two roads cross in plan and are separated in height. At Monaco the tunnel changes both the acoustic response and the light. The viewer loads the selected course and uses the road geometry for the camera, comparison car and racing line.

Of the original layouts, the 11 venues outside Indianapolis and Yas Marina use [Copernicus GLO-30 elevations](../tools/circuits/elevation-sources.json) and an [ESA WorldCover 2021 Sentinel-2 composite](../tools/circuits/landcover-sources.json) for the distant landscape. The scripts register the terrain to the study, filter the data and transition from the authored circuit to the surrounding land. The measured surface includes buildings and vegetation. Its 30 m scale cannot resolve track edges. Indianapolis and Yas Marina use locally modeled surroundings. See the [data credits](../public/NOTICE.txt).

On the [2000 Indianapolis GP bend](https://smartrace.xiaotianfanx.com/?view=driver&track=indy-f1-2000&car=aeroFormula&at=3470) and the historic GP variant, the road widens to at least 18.29 m and reaches a visual cross-slope of 9°12′. Transition lengths are estimates. The camera, comparison car and guides follow this surface. The archived Indianapolis physics and telemetry still assume level banking. The Sport and SCCA layouts bypass that bend.

At [Suzuka](https://smartrace.xiaotianfanx.com/?view=onboard&track=suzuka-gp&car=aeroFormula&at=2505), follow the car from Degner 2 to the underpass. Around 2,559 m the route passes below the approach to 130R at 4,932 m. A common ground texture would assign both roads the upper level’s illumination. The baker traces the lower receivers separately, keeps the overhead structure in the light rays and puts the result in a small tile in the same image. The material selects the correct tile by position and height with one texture lookup. A car fitted to an imported elevation profile also picks the road by height.

The [pit-building study](reference/paddocks.md) records the photographic references and major differences between start straights. The [safety study](../models/scenery/Safety.blend) contains the folded rails, strapped tyre stacks and barrier panels. Cycles bakes the detail into tileable textures before deployment.

The reference notes cover [Europe](reference/europe.md), [the Americas](reference/americas.md) and [Asia](reference/asia.md). These cite circuit operator information, official series material, period photographs, guide frames, aerial views and plans where available. Source coverage varies by sector and historical year. The assets do not establish surveyed dimensions, continuous onboard-video alignment, laser-scan fidelity or real driver telemetry. See also the [track data notice](../src/data/NOTICE.md).

The new Grand Prix circuits have separate notes for [Europe](reference/europe26.md), [the Americas and Albert Park](reference/americas26.md) and [Asia](reference/asia26.md). The [onboard examples](reference/markers.md) show how qualifying films inform bridge positions, colours and the numbers, sides and heights of braking boards.

On the map, zoom in near the [Baku castle](https://smartrace.xiaotianfanx.com/?view=map&track=baku-gp&car=aeroFormula&at=2755) to see the road narrow to about 7.6 metres at Turn 8. The [map](../src/lib/mapPath.ts) uses separate left and right widths at each distance. The highlighted section reaches both edges. The car symbol stays legible at whole-lap scale, so use the racing line to judge position and the cross-section to judge clearance.

Open **Model / sources → Road cross-section** for the width and bank at the current position. The diagram looks forward from behind the car. Select an apex or move along the road, then use **View this point in 3D** to pause the replay at that distance. The [driver’s left at Zandvoort T3](https://smartrace.xiaotianfanx.com/?track=zandvoort-gp&car=aeroFormula&at=850&panel=surface) is flatter than the outside line. Timing positions and signs reverse with the chosen direction. [Surface measurements](reference/surfaces.md) lists the sources and uncertain areas.

The [clearance report](reference/clearance.json) checks the shipped, compressed road mesh against the one-metre display grid at five lateral positions within the solver's width. It also tests the space above the road for obstructions. The two entries with a visual banking correction have a `displayBankDeg` field. The result measures internal alignment and says nothing about real-world survey accuracy.

The [kerb profiles](../tools/README.md#kerb-profiles) vary across the lap. The [3,630 readings](reference/sections.csv) cover both sides of each turn at entry, apex and exit. They include 417 raised kerbs, 682 recessed kerbs and 307 low bevels. The remaining 2,224 readings show no distinct kerb at that station. The [clearance audit](reference/clearance.json) checks the surface between readings.

## Runtime

The Vite production build needs Node and the root lockfile. No Blender, native geometry tools, database or third-party asset requests are required on Vercel. Content hashes in the output paths let unchanged cars, layouts, replays, probes and textures stay cached across deployments. The app requests the selected car and circuit only in the 3D view. The [software renderer](../tools/portable/README.md) draws the same cars and circuit on Canvas 2D. The browser loads its WebAssembly module, drawing code and render worker only on demand. One frame can be in flight. A seek replaces a pending view and the next frame uses the latest pose. The loading overlay stays until the first frame of the selected scene has been painted. If both the software and WebGL paths fail, a simplified SVG scene is still available.

The [replay clock](../src/lib/replayClock.ts) discards stale frame timestamps from before Play and each rate change. After a stall the next update advances by at most 100 ms before applying the chosen playback rate. This keeps slow devices from skipping a whole braking zone, so the displayed lap can take longer than wall time.

* [Startup](../src/lib/driveFetch.ts) begins the lap transfer alongside the selected road page. In 3D, the circuit, vehicle and lighting probe can start at the same time. Retrying a suspended view or starting the renderer reuses the pending response. The memory cache holds at most four model files, two probes and one speculative lap. The graphics resources still belong to each live scene. [Tests](../tests/drive-fetch.test.ts) cover HTTP errors, interrupted switches and invalid files.
* The circuit GLBs occupy 130,091,900 bytes across 37 layouts. The median circuit file is 3,406,748 bytes. [Local reflections](../src/three/reflections.ts) use one additional map for the selected layout. The median map is 204,740 bytes. The 37 maps occupy 7,789,518 bytes in total. Two horizon samples follow the car. The upper reflections use the [same panorama](../src/three/horizon.ts), direction of sunlight and cloud cover as the sky in the camera view. The maps approximate the surrounding buildings and road. They do not reflect moving cars. The sky remains available while the local map downloads. No extra camera pass is needed.
* The [offline tools](../tools/README.md) construct editable Blender files, bake contact shading, export glTF and compress geometry using Meshopt. A dedicated preloaded React bundle stays cached when the app or asset list changes. The browser binds named wheel, sleeve, hand, steering and body nodes. Paired hands and wheels can share geometry while keeping their own animation controls. A shared rear-facing camera feeds the mirrors.
* [Road contact](../src/three/roadContact.ts) uses a compressed two-channel visibility field baked from the Blender model, including separate front tyres. It uses the road surface itself, so a detached shadow plane cannot cut through the kerbs. The field follows bank, slope, heading and steering. The directional sun shadow continues to move with the actual suspension. Each car adds 13,914 to 21,880 bytes for the field.
* The [wheel display](../src/three/instrument.ts) uses a single 1024 × 256 glyph sheet. Six numbers drive speed, steering, the two pedal bars, gear and the 15-cell shift light strip. This avoids reuploading an LCD texture each frame. The physical pedal LEDs remain separate. The minimap reuses each projected road point for its braking, coasting and acceleration paths. The telemetry SVG retains fixed axes, grids, turn markers and plotted curves while the live cursor moves. Only the friction graph in the turn inspector subscribes to frame changes. In fullscreen, the hidden section list, setup inspector and charts pause their frame updates and catch up on return.
* The [precomputed sunlight](../tools/circuits/sun.py) field stores both direct sun occlusion and the result of 48 diffuse visibility rays. The median layout needs 147,514 bytes. Both channels use one filtered lookup. At Suzuka, the underpass and bridge deck share map coordinates. The lower roadway uses a separate section of the same image so cars stay in shade beneath the bridge and emerge into daylight at the far edge. Nearby shadows still follow the moving car. Imported elevation profiles skip the field. An analytic [forward scattering term](../src/three/atmosphere.ts) links road haze, foliage and mountains to the sun on the panorama, with no screen-space postprocessing pass.
* At Bahrain, Jeddah, Singapore, Las Vegas and Lusail the third channel stores overlapping light from trackside masts. The moving shadow represents one bank of lights. In gaps under bridges, the baker estimates fill near the pavement from lower fixtures and barrier reflections, fading it toward the verge. All fixtures share the existing ground image, a single batch of lenses and one moving shadow. The player requests that image with the track model and keeps a normal pool of light on the road until the download finishes. The [lighting check](reference/floodlights.csv) samples nine lines across the raceway at one-metre intervals. These coefficients indicate relative shading on a matte road. They are independent of the camera exposure.
* The driver, rear feed and sunlight render separate lists of visible triangles. The racing line refreshes its bounds on edits. The [visibility bake](../tools/blender/visibility.cpp) packs overlapping Driver and Onboard index ranges for the fixed cockpit. A narrow lens can also skip parts to the left and right, after allowing for yaw, roll and the crop of the current screen. A steeply tilted view uses a wider range. Beyond the tested eye, lens or near plane, the renderer falls back to the whole mesh. Front wheel parts inside a closed wheel well are skipped only while suspension travel keeps them behind opaque bodywork. The mirrors share one rear camera and skip its entire pass if all the glass lies outside the view. Chase and the five Orbit presets use [six more camera volumes](../tools/blender/exterior.mjs). The closest point of the body bounds must clear the near plane. In Chase the three cars skip 51,606 to 145,840 hidden triangles with the same draw calls. A free orbit can leave these volumes without switching models. The shadow and ghost passes keep their own geometry.
* The web renderer tests the oriented bounds of static interior parts, including the lower suit, against the clip planes. The glass uses the original window mesh with one extra transparent draw in enclosed driver views. The reflection needs no additional scene camera or rendering pass.
* [Packing](../tools/blender/pack.mjs) stores vehicle ambient occlusion in one channel and fabric coordinates as normalized integers. The three vehicle GLBs total 12,755,988 bytes. Carbon, perforated grips and cloth use one filtered texel for both colour and roughness. Screen resolution adapts to frame time and returns to the full configured detail on pause.
* The complete files contain 491,029 triangles for Formula, 683,517 for GT and 438,577 for Cup. These totals include alternate levels of detail and shadow geometry. Each vehicle GLB includes sixteen [shadow casters](../tools/blender/depth.mjs). Formula has two extra casters for its removable halo and moving rear flap. The 1,024-pixel sun map spans 12 m in Driver and Onboard, 36 m in Chase and 14 m in Orbit. This gives the cockpit an 11.7 mm shadow texel.
* A small [ghost](../src/three/ghost.ts) reuses the exterior casters. Glass, lamps, mirrors, wheel spin and steering stay visible. At a 59° vertical angle of view, it switches to the smaller mesh beyond 39 m and restores the full car inside 35 m. The changeover distance increases with zoom. The [Austin test](../tests/visibility.test.ts) at 55 m counted 40,209 triangles across 20 meshes for the GT ghost, compared with 465,364 across 83 meshes up close. The Formula ghost fell from 387,540 to 27,059 triangles and the hatch from 251,585 to 25,282.
* A 1/360 s [exposure](../src/three/roadExposure.ts) uses speed, heading, slope and path curvature to filter the road texture. [Spoke coverage](../src/three/rimExposure.ts) integrates over the angle turned by the GT or hatch rim. A small [sidewall map](../tools/blender/sidewall.mjs) integrates the raised lettering on each tyre. The selected car needs 2,734 to 8,140 additional bytes. The car and track use the same draw passes in motion as at rest. Playback speed and frame time leave the exposure unchanged. Pausing or enabling reduced motion restores the solid detail.
* The 222 precomputed files contain the solved trajectory and speed columns for exact stock configurations. The loader checks the model, physical fingerprints, setup, length and integrated time. The live solver and reader share steering, tyre and pedal arithmetic. Custom physics, user elevation or edited lines use the live solver. Files missing or out of date also fall back to that solver.
* The [reader](../src/lib/replayFile.ts) retains the typed columns and indexes elapsed time and distance in a single pass. It caches the last 256 requested samples for interpolation. Line drawing and charts share a [compact view](../src/model/lineSeries.ts) of the lap. Opening full diagnostics or exporting individual forces expands the complete sample records on demand. The [asset test](../tests/replay-assets.test.ts) checks all 15 shared values at each of the 1,105,026 stations across the 222 stock laps.
* The [stock file encoder](../scripts/encode-stock.ts) predicts each channel separately before gzip. For example, it takes seven differences for smooth positions and only two for bank. It treats the 64 bits as integers to preserve the exact floating-point values, including negative zero. All 222 compressed files occupy 47,993,771 bytes. A single stock lap requests between 132,363 and 297,164 bytes. Edits made in the worker use the in-memory representation and skip gzip.
* Each file includes the original solver's three iteration counts. The [periodic spline](../src/model/periodicCurve.ts) computes only the 256-station blocks around the current sample. Each block includes one station of padding per iteration on both ends so the Jacobi updates receive the same inputs at the lap seam. An offline comparison of all 3,315,078 second derivatives found identical results. The [spline tests](../tests/replay-spline.test.ts) exercise out-of-order seeks and verify the saved counts.
* Changed settings use one dedicated worker. The worker keeps its last circuit and sends the edited solution and apexes back in a transferable buffer. A new drag supersedes pending edits. For slow searches, completed line fits and solver stages restart a 30-second inactivity timeout. A repeated stage or stalled worker cannot extend that deadline. The last complete trace stays visible until the new calculation is ready. A validated stock lap supplies the initial vehicle line fit, which is reused only under the matching physics and solver options. The original in-page solver covers environments that block workers.
* The [map overview](../src/lib/mapPath.ts) joins short runs of nearly straight pavement or racing line into a single SVG segment. A join must stay within 4 cm of every sample and must preserve every change of pedal colour. Above 1.5 CSS pixels per metre the map draws every sample. Seeking, camera tracking, telemetry and solving always use the original data. [Repeat the checks](../tests/mapPath.test.ts) with `ALL_TRACES=1 node --import tsx --test tests/mapPath.test.ts`.
* Identical laps share the chart and map paths. The full test checked the displayed step and line values across 1,105,026 stations and all 222 lap seams. The four chart traces for those stock comparisons used 35,232,432 SVG path characters against 159,630,294 before compaction. This counts SVG text, independent of network transfer and frame rate. Run `ALL_TRACES=1 node --import tsx --test tests/telemetry-trace.test.ts` to repeat the check.
* On a steep grade, limits on pedal changes can give an incompatible set of forces across a whole metre. If an edited study fails to converge, [one finer solve](../src/lib/solveStudy.ts) tries 0.5 m spacing across the lap. It must pass the force and road checks. The worker sends a structured result for the finer grid. A browser without workers makes the same retry. The Model drawer and the result's assumptions identify the finer spacing.
* A bounded cache reuses identical studies without changing the optimizer or exporting shared editable setup state.
* On a 3D entry the renderer starts loading while React prepares the study. Resource hints name the selected car, circuit, light probe, sky and road surface. Map-only sessions skip these downloads.
* The production build [packs regularly spaced coordinates](../scripts/pack-catalog.ts) into columns of integer differences. Each layout goes through an exact round trip with the [runtime decoder](../src/lib/trackWire.ts). A layout that fails the equality check ships in the original format. The first request needs only the layout names, corners and supporting metadata. The active circuit's centreline, banking and elevation arrive with its six validated racing lines. The app waits for the selected road before applying saved height profiles. A missing or mismatched file leaves the current circuit intact. The downloadable JSON includes the full coordinates.
* The [build](../vite.config.ts) splits Three.js into core, WebGL and loaders. Only the 3D view requests them. Rebuilding with the previous camera code changed the view module but left all three library files identical, totalling 707,079 bytes before compression. They can stay in the browser cache across such updates. A cold visit still downloads these files when opening 3D.

## Surface and light sources

[ambientCG](https://docs.ambientcg.com/license/) provides the CC0 surface masks [Scratches 005](https://ambientcg.com/view?id=Scratches005), [Imperfections 003](https://ambientcg.com/view?id=SurfaceImperfections003), [015](https://ambientcg.com/view?id=SurfaceImperfections015) and [017](https://ambientcg.com/view?id=SurfaceImperfections017). [One 512 × 512 texture](../tools/README.md#paint-and-tyre-shadows) combines these four sources in 135,768 bytes. The colour and livery come from the user settings and the model.

[Poly Haven's CC0 license](https://polyhaven.com/license) covers the following sources. Local conversions are served from [public/drive](../public/drive).

* The sky and fallback probes use [Kloofendal](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) and [Qwantani](https://polyhaven.com/a/qwantani_sunset_puresky). Day and evening radiance comes from [Zwartkops Start Afternoon](https://polyhaven.com/a/zwartkops_start_afternoon) and [Zwartkops Straight Sunset](https://polyhaven.com/a/zwartkops_straight_sunset). These are lighting references shared across layouts.
* Surface textures use [clean asphalt](https://polyhaven.com/a/clean_asphalt), [pit asphalt](https://polyhaven.com/a/asphalt_pit_lane), [limestone gravel](https://polyhaven.com/a/stadium_limestone_gravel_floor), [grass](https://polyhaven.com/a/grass_ground), [dry ground](https://polyhaven.com/a/dry_ground_01) and [concrete](https://polyhaven.com/a/concrete_wall_004).
* The [canopy renderer](../src/three/canopy.ts) blends two of eight Blender views per tree, selected from the bearing of each camera. An independent sun view supplies the shadow. Each trunk rests on the local terrain triangle. The 64 captures cover eight trees from [fir](https://polyhaven.com/a/fir_tree_01), [pine](https://polyhaven.com/a/pine_tree_01), [island tree](https://polyhaven.com/a/island_tree_01) and [small tree](https://polyhaven.com/a/tree_small_02). The palm foliage and grandstand audience use original Blender Cycles atlases. Individual palms share geometry within the circuit and use a separate transform per tree.

## Verification

[Contact shading checks](reference/underbody.json) cover 27 views at 1024 × 576 across all three cars. Enabling the projection darkened 1,995,043 pixels across those frames, with no channel getting brighter by more than one code value. The triangle and draw counts were identical with the projection enabled and disabled. The projection still costs GPU time in the material. [Repeat the tests](../scripts/review#material-checks).

The [tyre contact audit](reference/contact.json) sampled 17,680,416 wheel centres over the 222 stock laps, including three interpolated frames per interval. At the [Austrian crest](https://smartrace.xiaotianfanx.com/?view=orbit&track=red-bull-ring-gp&car=aeroFormula&dir=reverse&at=3053&angle=side) a tangent plane alone was off by up to 80.36 mm on the rear right. Fitting the hubs independently left less than 0.001 mm error at each centre. Additional probes keep the Formula plank and shoulders and GT splitter off the road as they straddle a crest. The smallest sampled underbody gap was 4.64 mm. This is a visual suspension check on the exported surface. Tyre deformation and loads from bottoming out remain unmodeled.

Run `SUBSTEPS=4 npm run --silent audit:contact > contact.json` to regenerate these measurements from the exported geometry. [Verification notes and static layouts](reference/verification.md) explain the renderer, UI checks and limitations.

The [suit clearance test](../tests/blender-car.test.ts) checks the exported vertices in four-degree increments from −180° to +180° with both grip modes. The closest vertical separation from the wheel, hands and sleeves was 16.3 mm for Formula and 29.8 mm for the GT and hatch. During a grip change, the [hand test](../tests/hand-motion.test.ts) projects the moving fingers and palms onto the axis between the two grips, in one-degree increments from 82° to 151° in both directions. The smallest measured gap was 10.0 mm. These are sampled model checks.

[Triangle-level clearance](reference/interior.json) covers 3,861 poses in the three compressed models, including alternate grip states. Between −450° and +450° the [offline audit](../tools/blender/clearance.ts) found zero triangle crossings for the tested pairs at one-degree intervals. It checks moving controls and sleeves against the cabin, opposing arms against one another and sleeves against the wheel. Palm contact with the grips is intentional. The results are discrete checks of this particular rig. They do not measure comfort or certify a physical safety margin.

The [visibility comparison](reference/visibility.json) used 185 native 512 × 288 images across all 37 layouts. With the same shadows and guides, drawing the visible ranges produced identical RGBA output to drawing complete meshes. The main camera, shadow and mirror passes submitted 72,786,738 triangles, down from 137,059,383 (46.9%). The 74 driver views alone dropped from 60,839,650 to 30,021,695 (50.7%). These counts measure submitted geometry. Frame rate and loading time depend on other factors too. [Repeat the check](../scripts/review).

The [three-car comparison](reference/fleet.csv) extends Driver, Onboard and Chase to both directions of every circuit. It reuses 111 frames from the gallery. The 666 pairs of frames matched pixel for pixel. Submitted triangles fell from 474,538,724 to 254,525,641 (46.4% overall). The reductions by camera were 50.9% in Driver, 52.4% in Onboard and 33.6% in Chase.

The independent [vehicle visibility audit](../tools/blender/check-visibility.ts) casts [15,544,116 test rays](reference/vehicle-visibility.csv) through the decoded models, including tilted cockpit views, wheel travel and all six exterior volumes. The audit found no uncovered samples. See [native review](../scripts/review/README.md) for the moving-frame benchmark and audio tests.

The same comparison covered 42 portrait views after packing narrower [lens ranges](../tools/blender/lensBands.mjs). All pixels matched with 12,889,174 submitted triangles instead of 28,796,880. For each row, run both Driver and Onboard at each station for the three car and track pairs below. Set `GUIDES=1 PLAYING=1 CHECK_VISIBILITY=1` with [native.mts](../scripts/review/README.md).

| Viewport | Pitch | Driver lens | Fullscreen controls | Stations (m) |
| --- | ---: | ---: | ---: | --- |
| 390 × 844 | 0° | 59° | 0 px | 0, 645, 480 |
| 552 × 874 | +16° | 59° | 0 px | 280, 1520 |
| 412 × 791 | −8° | 42° | 61 px | 1902, 2520 |

### Checking the map against the road

Across 222 stock laps, 6,156 of 1,105,026 car centres fell outside the pavement implied by the former constant-width stroke. Allowing for half the car width raised the count to 43,900 positions. Both counts use lateral distance from the centreline at the same station. The effect was visible at [Shanghai Turn 14](https://smartrace.xiaotianfanx.com/?view=map&track=shanghai-gp&car=aeroFormula&at=4814), where the available width changes through the hairpin.

The [new map check](../tests/mapPath.test.ts) reconstructs the two contours from their displayed coordinates, including rounding. It measures the gap from the nearer edge to the actual car centre and to both **Line** and **Inputs**, then subtracts half the car width. The smallest drawn gap was 0.225 m. The overview used 458,364 vertices out of 2,966,583 across both contours, both directions and both line modes. The largest movement relative to drawing every vertex was 0.075 CSS pixels at the highest overview scale.

These are checks on a drawing. The [continuous clearance tests](pace/season26/README.md) use the original coordinates, including between stations, and the vehicle body checks also consider yaw and overhang.

### Selecting the visible part of a lap

The map uses the visible part of the racing line to set the distance range on the charts. It now indexes groups of 32 segments when the line changes. A camera move checks each group's bounds before clipping individual segments. The group spanning the finish includes the return to the first sample. When the entire lap is inside the viewport the chart can use the full range immediately.

| Window calculation | Previous | Current | Median paired ratio | Faster layouts |
| --- | ---: | ---: | ---: | ---: |
| Fit and build the index | 2,249.3 µs | 109.7 µs | 19.8× | 37 / 37 |
| Follow the car | 1,124.8 µs | 89.4 µs | 12.8× | 37 / 37 |
| Pan away from the car | 1,225.7 µs | 121.8 µs | 9.9× | 37 / 37 |

The [timing script](../scripts/benchmark-map.mts) compares the same forward Formula laps with the clipper at `9bfcbd23`. It checks all 1,776 selections against the earlier result, including which arc the chart follows when several parts of the circuit are visible. The overview measurement includes building the index. Follow and pan reuse it on a 390 × 340 map, with rotations and zoom from 4× to 18×.

Each [measurement](pace/season26/map-viewport.csv) is the median of five paired trials on Node 24, alternating order. Each trial repeats a set of 16 views for at least 20 ms of main-thread CPU time per version. The table reports the median time per view across layouts and the median of the paired ratios. The measurements exclude page loading, React updates and drawing the map.

### Earlier rendering comparison

For a comparison with [the previous production build](https://github.com/XiaoTianFan/smartrace/commit/665c79f7776cca3c3e27965760771300fb23c5c8), the [draw counter](../scripts/review/draws.mts) recorded all passes with guides enabled. The 72 views included Formula at Indianapolis Sport Historic, GT at Spa and Cup at Brands Hatch, each at 390 × 844, 844 × 390 and 1088 × 660. Driver and Onboard were measured at 0, 480 and 2,789 m, Chase at 0 m and Orbit at 480 m.

In that comparison, the earlier release submitted 31,314,052 triangles in 16,389 draws. The camera and audio update submitted 24,366,854 triangles in 15,959 draws, a reduction of 22.2% and 2.6% respectively. Onboard submitted 28.9% fewer triangles. Chase and Orbit submitted about 1% more draws due to the separate Formula halo. This comparison includes the changes in framing and materials.

### Sound checks

The [full-lap test](../scripts/review/audioLaps.mts) rendered [all 222 stock laps](reference/replay-audio.csv) in stereo at 48 kHz, changing camera every 12 seconds with a second car moving in and out of earshot. Across 23,254 seconds and 9,392 gear changes, the highest sample before master volume was −1.62 dBFS. No complete 200 ms window fell below −25.50 dBFS RMS. The [bundled worklet](../scripts/review/worklet.mts) reproduced the reference processor's samples on a separate audio thread at 44.1 and 48 kHz for all three powertrains.

The [mixer benchmark](../scripts/review/soundBench.mts) feeds 18 seconds of prepared control data to the stereo processor in blocks of 128 frames. On this Linux host, the median of five runs took 11.11 ms of CPU time per second of sound for Formula and GT, and 13.08 ms for Cup. These measurements exclude browser scheduling, packet preparation, output gain, metering and device latency.

### Loading a driving view

A cold start of [Yas Marina at 130 m](https://smartrace.xiaotianfanx.com/?track=yas-marina-gp&car=aeroFormula&view=driver&at=130) tested the [download change](../src/lib/driveFetch.ts) on the 17-layout release. We held every asset fixed, started a fresh browser context and counted successful HTTP requests at the local server. Both runs used a 390 × 844 viewport with touch input, WebGL and immutable responses. The table counts just the vehicle, circuit, lighting probe and lap file.

| Browser on Linux | Earlier requests | Shared requests | Earlier bytes | Shared bytes |
| --- | ---: | ---: | ---: | ---: |
| WebKit 26.5 | 8 | 4 | 20,215,106 | 10,107,553 |
| Chromium 156 | 4 | 4 | 10,107,553 | 10,107,553 |

The Chromium captures matched pixel for pixel. The largest change on WebKit was one level in an eight-bit colour channel. WebKit redownloaded all four files with the original preload links in this environment. Browser caches vary, and these numbers measure file bodies on a cold load. They do not predict frame rate, elapsed startup time or the behaviour of a physical iPhone.

### Replay transfer and decoding

The [paired comparison](pace/season26/replay-bytes.csv) starts with the same solved samples and gzip settings for both file formats. The new format reduced the size of every file by 5.14% to 15.21%. Both formats decoded to identical bytes. The application [can read either version](../src/lib/replayCodec.ts).

| Laps | Earlier format (bytes) | Per-channel format (bytes) | Reduction |
| --- | ---: | ---: | ---: |
| 102 returning laps | 21,786,038 | 19,058,762 | 12.52% |
| 120 additional laps | 31,483,017 | 28,935,009 | 8.09% |
| All 222 | 53,269,055 | 47,993,771 | 9.90% |

Decoding takes extra work. The median paired increase was 1.33 ms of main-thread CPU per file in Node 24.22.3 on Linux x64. The [test](../scripts/benchmark-codec.mts) ran nine interleaved trials per file and format, including gunzip and copies. The change is calculated within each file before taking the median across laps. Device and network performance will vary.

### Startup size

A [matched comparison](pace/season26/startup.csv) with the [17-layout release](https://github.com/XiaoTianFan/smartrace/tree/9bfcbd23f0546f6d5036b6e2219a2f0c0d91abac) counts the HTML, scripts and styles linked at startup, the selected road with its six setups and one stock replay. Each build uses gzip level six for application files. Replay bytes are counted as shipped. Fonts, images, network headers, sound, 3D assets, optional panels and later edits are excluded.

| Map entry | Previous bytes | Current bytes | Reduction |
| --- | ---: | ---: | ---: |
| Entry documents, scripts and styles | 272,733 | 239,118 | 12.3% |
| Yas Marina with road and forward Formula replay | 542,853 | 484,722 | 10.7% |
| Indianapolis Sport Historic with road and forward Formula replay | 442,509 | 405,365 | 8.4% |

The median saving was **10.5%** across the 102 matching entries, ranging from 7.9% to 11.9%. The road pages now contain more data, offset by a smaller shared application and smaller replays. For the 120 new entries the median was 521,996 bytes, ranging from 450,181 to 579,614. These are estimates of transfer size. To reproduce, build the two releases in separate checkouts, then run `python3 scripts/benchmark-entry.py /path/to/previous/dist dist`.

### Opening a circuit on a phone-sized screen

The [browser test](../scripts/benchmark-browser.py) opens a forward Formula map. Each row shows the median of ten visits after warm-up in headless Chromium 156 or WebKit 26.5 on Linux. The viewport is 390 × 844 CSS pixels with touch enabled. The two releases alternate order. Each visit gets a fresh cache and then reloads the same URL. The [240 readings](pace/season26/browser-startup.csv) include lap request times and counts.

The timer starts at navigation. It ends two animation callbacks after the car, lap clock and telemetry curve appear in the document, giving the browser an opportunity to paint. Cold bytes count response bodies from the local server through font loading, including any repeated transfers. The server uses gzip for code, compressed replays and immutable caching under `/assets/`. These measurements exclude public network latency. Suzuka and Singapore first appear in this release.

| Browser and circuit | Previous empty cache | Current empty cache | Previous reload | Current reload | Previous cold bytes | Current cold bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chromium · Austin | 1,466 ms | 1,758 ms | 866 ms | 899 ms | 649,490 | 611,090 |
| Chromium · Yas Marina | 1,513 ms | 1,680 ms | 764 ms | 768 ms | 638,834 | 601,867 |
| Chromium · Suzuka | — | 1,843 ms | — | 828 ms | — | 662,546 |
| Chromium · Singapore | — | 1,611 ms | — | 710 ms | — | 630,416 |
| WebKit · Austin | 1,806 ms | 1,456 ms | 1,068 ms | 728 ms | 922,201 | 610,881 |
| WebKit · Yas Marina | 1,757 ms | 1,398 ms | 844 ms | 813 ms | 901,345 | 601,658 |
| WebKit · Suzuka | — | 1,250 ms | — | 812 ms | — | 662,337 |
| WebKit · Singapore | — | 1,411 ms | — | 688 ms | — | 630,207 |

Each cold visit now fetched one lap. Chromium transferred about 6% fewer bytes at Austin and Yas Marina. Its median cold starts took 292 ms and 167 ms longer respectively, with reloads within 33 ms of the previous build. WebKit fetched one copy instead of two, cutting cold transfers by 33–34%. Its cold medians fell by 350 ms at Austin and about 359 ms at Yas Marina. In the reload test WebKit requested a lap again, while Chromium used its cache. The page preloads the six local fonts used on the map and instruments.

### Playing a replay without a hardware GPU

With a software graphics driver, WebGL can take seconds to draw each frame. The player caps each clock advance at 100 ms, so that delay also slows the lap. The [playback test](../scripts/benchmark-playback.py) compares **WebGL** with **Auto** on the same four-CPU Linux host using the same browser and build, with no other test running. Positions count distinct advances observed in an animation callback before reaching three seconds of simulated driving, including the last one. A shorter elapsed time with fewer positions means the lap progressed faster but showed fewer intermediate pictures.

| Browser | WebGL forced | Auto | Median paired time ratio | Positions with WebGL | Positions with Auto |
| --- | ---: | ---: | ---: | ---: | ---: |
| Chromium | 153.63 s | 3.45 s | 44.4× | 31 | 13 |
| WebKit | 54.05 s | 12.19 s | 4.6× | 30 | 14.5 |

Chromium identified software rendering immediately. WebKit left the graphics driver unnamed, so Auto began in WebGL and showed the first CPU frame 7.46–8.76 seconds after **Play**. The clock holds the car at its current position while the renderer changes. Selecting **CPU** directly skips this detection step. Neither browser consistently produced smooth motion on this machine.

The [16 runs](pace/season26/browser-playback.csv) cover Madrid at 1,440 m and Suzuka at 2,505 m twice each, reversing the order on the second visit. The tables show medians. The ratio uses the two elapsed times in each pair before taking the median. Timing starts at **Play** after the camera is ready, and includes sound activation and any graphics switch. The [measurement notes](../scripts/review/README.md#measure-playback-on-a-software-only-host) explain when each position counts as drawn. These figures describe software rendering on this host. They cannot establish an on-device frame rate or a site-wide speedup.

### Earlier startup measurements

The following table describes the introduction of per-circuit data pages in the [earlier 17-layout release](https://github.com/XiaoTianFan/smartrace/tree/9bfcbd23f0546f6d5036b6e2219a2f0c0d91abac).

A [comparison of the two builds](pace/startup.csv) measures the HTML, every directly linked script and stylesheet, the selected road with its six setups, and one stock replay. The script uses the same level-six gzip encoder for application files in both builds and counts the compressed replay as shipped. It excludes fonts, images, sound, 3D assets, network headers, optional panels and later edits. To repeat it, build the previous [e31305b](https://github.com/XiaoTianFan/smartrace/tree/e31305b) and the 17-layout release in separate checkouts, then run `python3 scripts/benchmark-entry.py /path/to/previous/dist dist`.

| Stock map entry | Previous bytes | New bytes | Reduction |
| --- | ---: | ---: | ---: |
| Entry documents and code before a separate layout request | 365,026 | 272,733 | 25.3% |
| Yas Marina with road and Formula replay, forward | 612,105 | 542,853 | 11.3% |
| Indianapolis Sport Historic with road and Formula replay, forward | 523,518 | 442,509 | 15.5% |

The earlier build included all roads in its initial scripts. A direct comparison includes the selected layout and lap. Across 102 stock cases that total fell by **8.4% to 15.9%**, with a median reduction of **12.7%**. Loading another layout now requires an additional cached file. These are transfer-size estimates. They cannot predict how long a particular connection will take.

### Preparing a stock lap

The [full catalog comparison](pace/season26/replay-cpu.csv) ran five trials per lap in Node 24.22.3 on Linux x64. The first column measures a fresh solve. The second includes reading a local stock file, decoding, validation, an interpolated frame, section and apex data and the plot channels. The last column is the median of the per-lap ratios. Each trial checks that every chart value matches the live solver.

| Laps | Median first solve | Median stock replay with plots | CPU time ratio |
| --- | ---: | ---: | ---: |
| 120 new | 509 ms | 21.3 ms | 23.2× |
| 102 returning | 522 ms | 24.8 ms | 21.8× |
| All 222 | 517 ms | 23.1 ms | 22.2× |

These times measure main-thread CPU work within this build. Both paths start with the layout and the selected controls already available. Loading over the network, DOM layout and GPU rendering are separate costs. This comparison does not measure a site-wide speedup over the previous release. The in-memory timing uses groups of 1,024 frames to reduce sensitivity to the resolution of the CPU timer. Reproduce with `npm run --silent benchmark:replay -- --all --cpu --csv`.

### Local startup compared with the previous release

The [paired benchmark](pace/season26/replay-paired.csv) ran nine timed trials per case in both releases on the same logical CPU. Here the timer measures elapsed time, including stalls, on a shared Linux host. The operation opens a local stock file and prepares the replay and plots.

| Circuit and car | 17 layouts | 37 layouts | Change |
| --- | ---: | ---: | ---: |
| Indianapolis Sport Historic, Formula | 16.29 ms | 21.56 ms | +5.27 ms |
| Austin, GT | 25.76 ms | 15.26 ms | −10.50 ms |
| Spa, Formula, reverse | 15.75 ms | 19.75 ms | +4.00 ms |
| Yas Marina, Cup | 9.38 ms | 10.56 ms | +1.18 ms |

Local preparation took longer in three of these four cases. The smaller downloads come with extra decoding work, and elapsed time varies with the host. The table cannot isolate the effect of the codec. Use the [same-data test](#replay-transfer-and-decoding) for that question. To rerun both versions from a full checkout, run `TRIALS=9 bash scripts/pace-benchmark.sh`.

### Earlier local preparation measurements

The [17-layout release](https://github.com/XiaoTianFan/smartrace/tree/9bfcbd23f0546f6d5036b6e2219a2f0c0d91abac) compared the 2.0 physics model with [its predecessor](https://github.com/XiaoTianFan/smartrace/commit/e31305bc215ec1b27f048b38dba01d2d3b7a831c). Reproduce the comparison by running `bash scripts/pace-benchmark.sh` in a checkout of the 17-layout release. Results below are [nine-trial medians](pace/replay-benchmark.csv) from Node 24.22.3 on Linux, pinned to the same logical CPU on a shared host.

Each pair solves the same setup twice, once for the baseline and once for the candidate. A stock trial reads, decompresses and validates a local replay, prepares a study with sections, apexes and an interpolated frame, then builds all fourteen chart channels. The test compares each sample with a fresh solve. The last column repeats the study from memory. All times are in milliseconds.

| Layout and profile | Previous pair | New pair | Previous stock with charts | New stock with charts | New, in memory |
| --- | ---: | ---: | ---: | ---: | ---: |
| Indianapolis Sport Historic · Formula | 2,286.67 | 557.83 | 26.93 | 25.17 | 0.120 |
| Austin · GT | 4,803.22 | 748.15 | 25.15 | 16.40 | 0.111 |
| Spa, reverse · Formula | 4,445.86 | 881.09 | 24.43 | 23.29 | 0.036 |
| Yas Marina · Cup | 3,054.06 | 403.77 | 17.50 | 17.38 | 0.036 |

The median speedup across the four cases was 5.73× for pairs, 8.02× for a first solve alone and 1.06× for stock studies with charts. With chart preparation excluded, stock loading slowed on Indianapolis and slightly on Spa. Within the new build, reading a stock study with charts was 17.25× faster than a first solve. The test excludes network, SVG drawing, DOM layout, WebGL and presentation. These figures cannot establish a 100× improvement across the website.

After building locally, run `python3 scripts/verify-deployment.py --dist dist` from the repository root to check the public build, 3D chunk and every published asset against the checked-out files. Run it after Vercel has finished deploying that revision.
