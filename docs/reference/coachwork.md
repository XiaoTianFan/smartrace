# Measuring the replay cars

[Formula at Austin](https://smartrace.xiaotianfanx.com/?view=orbit&track=cota-gp&car=aeroFormula&at=680) · [GT at Austin](https://smartrace.xiaotianfanx.com/?view=orbit&track=cota-gp&car=touringRWD&at=680) · [Hatch at Silverstone](https://smartrace.xiaotianfanx.com/?view=orbit&track=silverstone-gp&car=momentumFWD&at=3463) · [Camera measurements](registration.md) · [Editable scenes](../../models)

The first bodies took their wheelbase and width from the generic handling presets. The open car ended up short between the axles with a high airbox. The GT had large overhangs, an upright cabin and too much glass. A close, wide orbit lens exaggerated the nearest wheel. More surface detail made those proportions easier to see.

The revised cars have their own hard points in metres. Each axle, tyre, windscreen, eye, steering column and body panel belongs to the same visual coordinate system. The replay uses the authored scale, including on the comparison car. The [handling presets](../../src/model/vehicles.ts) still determine the solved racing line, steering channel, collision margins and lap time. Changing a paint scheme or fitting these cars to the replay leaves saved laps reproducible.

## Four views at a common scale

[Compare both generations in Vehicle studio](https://smartrace.xiaotianfanx.com/studio/?car=aeroFormula&angle=side&split=35). Drag the divider or use the arrow keys. Select **Previous** or **Rebuilt** to inspect a complete car. Copy the address to share a particular angle and split.

At full resolution one pixel equals 5 mm. Side and overhead views span 6.4 m, with the nose on the left. The midpoint of the two axles is fixed 24 pixels to the right of centre. Front and rear views span 3.2 m. The tyre contact line stays at a fixed height in the upright views. Expand each comparison for the overhead, front and rear angles. The old sources are from [revision df68306](https://github.com/XiaoTianFan/smartrace/tree/df6830631befebfb64576a5c1db2dbde994b0b91/models). The [Blender camera script](../../tools/blender/profile.py) uses orthographic projection. In Orbit the camera uses a longer perspective lens and enough room for both overhangs.

### Open single-seater

**Previous**

![Previous Formula body](../../studio/profiles/old-aeroFormula.jpg)

**Rebuilt** · [Inspect the side](https://smartrace.xiaotianfanx.com/?view=orbit&angle=side&track=cota-gp&car=aeroFormula&at=680) · [Inspect the plan](https://smartrace.xiaotianfanx.com/?view=orbit&angle=top&track=cota-gp&car=aeroFormula&at=680)

![Rebuilt Formula body](../../studio/profiles/new-aeroFormula.jpg)

<details>
<summary>Compare Formula width, overhangs, axle spacing and ride height</summary>

**Overhead · previous**

![Previous Formula from above](../../studio/profiles/old-aeroFormula-top.jpg)

**Overhead · rebuilt**

![Rebuilt Formula from above](../../studio/profiles/new-aeroFormula-top.jpg)

| Front · previous | Rear · previous |
| --- | --- |
| ![Previous Formula front](../../studio/profiles/old-aeroFormula-front.jpg) | ![Previous Formula rear](../../studio/profiles/old-aeroFormula-rear.jpg) |
| **Front · rebuilt** | **Rear · rebuilt** |
| ![Rebuilt Formula front](../../studio/profiles/new-aeroFormula-front.jpg) | ![Rebuilt Formula rear](../../studio/profiles/new-aeroFormula-rear.jpg) |

</details>

| Dimension in mm | Previous | Rebuilt |
| --- | ---: | ---: |
| Nose to rear wing | 4,648 | 5,616 |
| Maximum span | 1,943 | 2,000 |
| Axle separation | 3,100 | 3,600 |
| Highest part above road | 1,321 | 1,142 |
| Front tyre width × diameter | 302 × 708 | 305 × 720 |
| Rear tyre width × diameter | 372 × 708 | 405 × 720 |
| Eye longitudinal position from axle midpoint, positive forward | −428 | +225 |

The [AMR23 technical sheet](https://www.astonmartinf1.com/en-GB/AMR23) sets the wheelbase and width. The [Pirelli 18-inch specifications](https://press.pirelli.com/a-look-into-the-future-of-formula-1-with-new-18-inch-tyres-for-2022-cars/) set the nominal tyre sizes. [Launch views](https://www.f1-fansite.com/f1-wallpaper/2023-aston-martin-amr23-f1-car-launch-photos/) and [overhead photography](https://www.gpfans.com/en/f1-news/109716/aston-martin-upgrades-red-bull-floor-f1-canadian-grand-prix/) informed the remaining estimates. The wing tips, camera pod, cockpit and eye point are authored dimensions.

The upper halo rail now sits lower. The driver’s eyes moved from 843 to 776 mm above the road, with a corresponding change to the column, shins and hands. The machined wheel covers have a recessed centre and an outward-facing shoulder. The rear body ends in a hollow 112 mm exhaust. The six [camera studies](registration.md) show which features can be checked in the photographs.

The [monocoque and sidepods](../../tools/blender/formula.py) taper in plan towards the gearbox. The [front wing](../../tools/blender/aero.py) rises from the central section into two rolled endplates. The [2023 FIA reference volumes, Appendix 1 §21](https://www.fia.com/sites/default/files/fia_2023_formula_1_technical_regulations_-_issue_4_-_2022-12-07.pdf#page=151) helped set the relative heights. This is a visual study without a legality check. The front fairings steer with the uprights while the tyres roll underneath. The mirrors use the live rear view in the cockpit and a reflective finish outside.

The [AMR23 side view](https://cdn-2.motorsport.com/images/mgl/0oOX19P0/s1000/aston-martin-amr23-side-canadi-1.jpg) and [rear assembly](https://cdn-8.motorsport.com/images/mgl/0k7gWxo0/s1000/aston-martin-amr23-diffuser-te.jpg) helped locate the raised shoulders, narrow central spine and dark spaces around the exhaust. Each [cooling cover](../../tools/blender/cooling.py) has fourteen louvres. The gold stripe follows the surface across the shoulder. A rolled edge turns back into the duct on each side of the single rear wing support. A three-by-five lamp sits below the tailpipe. These details are estimates from photographs. The earlier [PERRINN open design](https://luke.cfd/2017-perrinn-f1-car/) provided a cross-check on the exposed suspension. Its 2017 body predates the halo.

| Sidepod and upper vents | Exhaust, cooling exits and lamp |
| --- | --- |
| ![Aft edge of the sidepod](../screenshots/replay/sidepod.jpg) | ![Looking into the rear outlets](../screenshots/replay/duct.jpg) |

### Front-engine GT

**Previous**

![Previous GT body](../../studio/profiles/old-touringRWD.jpg)

**Rebuilt** · [Inspect the side](https://smartrace.xiaotianfanx.com/?view=orbit&angle=side&track=cota-gp&car=touringRWD&at=680) · [Inspect the rear](https://smartrace.xiaotianfanx.com/?view=orbit&angle=rear&track=cota-gp&car=touringRWD&at=680)

![Rebuilt GT body](../../studio/profiles/new-touringRWD.jpg)

<details>
<summary>Compare GT width, overhangs, axle spacing and ride height</summary>

**Overhead · previous**

![Previous GT from above](../../studio/profiles/old-touringRWD-top.jpg)

**Overhead · rebuilt**

![Rebuilt GT from above](../../studio/profiles/new-touringRWD-top.jpg)

| Front · previous | Rear · previous |
| --- | --- |
| ![Previous GT front](../../studio/profiles/old-touringRWD-front.jpg) | ![Previous GT rear](../../studio/profiles/old-touringRWD-rear.jpg) |
| **Front · rebuilt** | **Rear · rebuilt** |
| ![Rebuilt GT front](../../studio/profiles/new-touringRWD-front.jpg) | ![Rebuilt GT rear](../../studio/profiles/new-touringRWD-rear.jpg) |

</details>

| Dimension in mm | Previous | Rebuilt |
| --- | ---: | ---: |
| Splitter to rear wing | 5,184 | 4,746 |
| Widest visible part, including mirrors and tyre detail | 2,292 | 2,048 |
| Axle separation | 2,750 | 2,630 |
| Top of glass | 1,327 | 1,213 |
| Highest visible point, including the former aerial | 1,570 | 1,239 |
| Front tyre width × diameter | 282 × 690 | 325 × 680 |
| Rear tyre width × diameter | 282 × 690 | 325 × 705 |

The [Mercedes-AMG customer racing brochure, p. 11](https://cdn.sanity.io/files/6qd6a25r/prod/e64bc3b65b061813a1b8754734dce54aa0a9ff63.pdf#page=11) gives maxima of 4,746 × 2,049 × 1,238 mm. The roof datum is 1,238 mm. The trim sits about 1 mm above it. The original aerial contributed to the previous maximum height, so the top of the glass is a better measure of the change in cabin proportions. The [performance manual, revision 02](https://www.scribd.com/document/972914318/Manual-N-ENG-Performance-R02) gives a 2,630 mm wheelbase, an 897 mm front overhang, a 73.5 mm splitter extension and a 1,024 mm rear body overhang. The shell is therefore 4,551 mm long before aero extensions. Front and rear hub spacing is 1,719 and 1,696 mm. Wheel radii differ by axle, so rear wheel rotation uses its own circumference.

[Profile](https://51gt3.com/en/cardb/details/mercedes-amg-amg-gt3-evo-gt3-2021), [front three-quarter](https://www.motorauthority.com/news/1123722_mercedes-amg-rolls-out-a-sharper-gt3-race-car-for-2020-motorsport-season) and [race photographs](https://www.endurance-info.com/auto/article/81172-12h-bathurst-six-mercedes-amg-gt3-au-depart-dont-trois-evo-2020) helped locate the base of the windscreen, fender shoulders, side ducts and wing supports. The [body sections](../../tools/blender/grandtourer.py), [front clip](../../tools/blender/gt_front.py), [greenhouse](../../tools/blender/gt_canopy.py) and [tail](../../tools/blender/gt_tail.py) share the axle datums. The grille has an actual opening, an inner radiator and curved ribs.

The [manufacturer image](https://www.mercedes-amg.com/media/images/b45047ebe824750aa7f066f69e8991cc1dc985b2-1440x810.jpg), [front detail](https://cimg1.ibsrv.net/ibimg/hgm/1920x1080-1/100/704/2020-mercedes-amg-gt3-race-car_100704777.jpg), [press photograph](https://editorial.pxcrush.net/carsales/general/editorial/mercedes-amg-gt3_4899.jpg?height=682&width=1024) and [vehicle listing](https://img2.51gt3.com/rac/car/202410/3da2d5308ed147c4900f00098744b360.JPG?x-oss-process=style%2F_nhd_en) provided angles for the nose, lamp housing and blade supports. The [vecarz model preview](https://sketchfab.com/3d-models/mercedes-amg-gt3-evo-2020-wwwvecarzcom-39e77243109f4e5cb7134b6f31c8f619) offered an additional silhouette check. Only visual references were used. The meshes, badges and livery are original.

The [grille](../../tools/blender/gt_front.py) has a rolled perimeter, individual curved slats, a mesh and a recessed radiator. Three reflector bowls sit behind each clear headlamp lens. The [swan-neck brackets](../../tools/blender/gt_tail.py) curve over the rear blade. The [geometry tests](../../tests/vehicle-reference.test.ts) cast rays through the feet and pads to check that the joints overlap at both ends.

| Left headlight and intake | Wing supports at the deck and upper surface |
| --- | --- |
| ![GT optical housing](../screenshots/replay/lamp.jpg) | ![GT swan-neck brackets](../screenshots/replay/bracket.jpg) |

### Front-drive cup hatch

**Previous**

![Previous hatch body](../../studio/profiles/old-momentumFWD.jpg)

**Rebuilt** · [Inspect the side](https://smartrace.xiaotianfanx.com/?view=orbit&angle=side&track=silverstone-gp&car=momentumFWD&at=3463) · [Inspect the front](https://smartrace.xiaotianfanx.com/?view=orbit&angle=front&track=silverstone-gp&car=momentumFWD&at=3463)

![Rebuilt cup hatch body](../../studio/profiles/new-momentumFWD.jpg)

<details>
<summary>Compare cup hatch width, overhangs, axle spacing and ride height</summary>

**Overhead · previous**

![Previous cup hatch from above](../../studio/profiles/old-momentumFWD-top.jpg)

**Overhead · rebuilt**

![Rebuilt cup hatch from above](../../studio/profiles/new-momentumFWD-top.jpg)

| Front · previous | Rear · previous |
| --- | --- |
| ![Previous cup hatch front](../../studio/profiles/old-momentumFWD-front.jpg) | ![Previous cup hatch rear](../../studio/profiles/old-momentumFWD-rear.jpg) |
| **Front · rebuilt** | **Rear · rebuilt** |
| ![Rebuilt cup hatch front](../../studio/profiles/new-momentumFWD-front.jpg) | ![Rebuilt cup hatch rear](../../studio/profiles/new-momentumFWD-rear.jpg) |

</details>

| Dimension in mm | Previous | Rebuilt |
| --- | ---: | ---: |
| Overall length | 4,537 | 4,050 |
| Width across mirrors | 2,122 | 1,988 |
| Axle separation | 2,550 | 2,579 |
| Front track | 1,531 | 1,550 |
| Rear track | 1,531 | 1,490 |
| Highest part above road | 1,656 | 1,400 |
| Tyre width × diameter | 225 × 638 | 200 × 610 |

The third vehicle uses the [fifth-generation Clio Cup guidelines, p. 4](https://www.projekt-renault.de/images/pdf/guidelines_clio_cup_2020_v4_eng_.pdf#page=4) for overall size, wheelbase and track. The height includes the air scoop on the new body and the aerial on the old one. The [technical regulations](https://cliocup-bohemia.com/wp-content/uploads/2023/12/Technical-regulatons-Clio-Cup-V.pdf#page=16) list the 20/61–17 slick. The model uses the [road-car front overhang](https://renault.jjjmotor.com/wp-content/uploads/sites/21/2019/08/catalogo-clio-2019_compressed.pdf#page=35) of 830 mm as an estimate. That leaves 641 mm behind the rear axle.

The [side](https://www.dubicars.com/2021-renault-clio-clio-cup-race-car-912838.html), [rear](https://www.racecarsdirect.com/Advert/Details/147206/renault-clio-v-cup) and [track photographs](https://www.gotothegrid.com/en/blog/clio-cup-series-the-clio-5-cup-carrying-on-renaults-great-one-make-legacy) informed the high beltline, short roof extension and rear door handles in the pillars. The [body](../../tools/blender/saloon.py) and [bumper and lamp sections](../../tools/blender/cup_trim.py) share the same cross sections.

## Wheels in motion

Both frames show the same [Austin GT at 680 m](https://smartrace.xiaotianfanx.com/?view=orbit&track=cota-gp&car=touringRWD&at=680). Inspect the front wheel. The blue body and gold hub stay in the same place. The angular distance swept by the spokes and lettering depends on the speed of the car and the radius of each tyre.

| Paused | Moving at the same station |
| --- | --- |
| ![Solid machined spokes and raised sidewall markings](../screenshots/replay/austin-gt-still.jpg) | ![Moving spokes and markings over a 1/360 second exposure](../screenshots/replay/austin-gt-moving.jpg) |

The GT uses 340 and 352.5 mm rolling radii. The larger rear tyre turns more slowly. The hatch has ten straight spokes. Its two axles use the same radius. The Formula keeps its carbon wheel covers. Pausing reveals the modelled tread, bead seat, shoulder and sidewall lettering on all three cars. The [regression test](../../tests/road-exposure.test.ts) checks axle transforms, camera switches, pause and the comparison ghost.

## Driver sightlines

The [Formula](https://smartrace.xiaotianfanx.com/?view=driver&track=cota-gp&car=aeroFormula&at=680) display and LED bar rotate with the handwheel. The two enclosed cars have fixed displays. The [GT](https://smartrace.xiaotianfanx.com/?view=driver&track=spa-francorchamps-gp&car=touringRWD&at=819) has two hand loops, an open upper edge, rotary controls and horizontal rocker switches, following the [AMG cockpit photograph](https://www.mercedes-amg.com/media/images/0d46fb2f8606a98728ace37e4f769ff841e8407e-1440x810.jpg). The [hatch](https://smartrace.xiaotianfanx.com/?view=driver&track=silverstone-gp&car=momentumFWD&at=3463) uses a three-spoke rim, two button pods and a separate centre panel based on the [Cup interior photograph](https://www.goauto.com.au/assets/contents/aee8365bef14c92ecaa23ba6fc7d65cb911f252e.jpg).

The [instrument test](../../tests/instrument-fit.test.ts) traces rays from the model's eye to the speed, steering and pedal readouts with the wheel centred. It verifies the position of the display after turning the wheel. At large angles a glove or spoke can naturally cross a fixed panel. Pedal percentages also remain in the replay overlay. Switches and rotary markings reproduce physical details. They do not add electronic control systems or recorded vehicle telemetry.

## What the numbers mean

The tables use the outer visible surfaces at straight-ahead steering for overall dimensions and the authored nominal sizes for tyres. Tread relief, stripes, bevels and compression can move the visible surface by a millimetre or two. The [prebuild test](../../tests/vehicle-reference.test.ts) measures the shipped GLBs through the same loader and animation hierarchy used in replay. It also checks each contact patch, ride clearance, roundness, the GT roof and obstructions over the front wheel wells. These tolerances check the exported model against its design. They do not establish factory CAD accuracy.

The source meshes, trim, numbers and paint masks were made for SmartRace. No team decals, sponsor liveries or third-party vehicle meshes are bundled. The reference links document the design study. Open **3D → Orbit**, select the sliders and change the three paint channels or the body pattern to customize it.
