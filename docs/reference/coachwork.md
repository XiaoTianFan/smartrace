# Measuring the replay cars

[Formula at Austin](https://smartrace.xiaotianfanx.com/?view=orbit&track=cota-gp&car=aeroFormula&at=680) · [GT at Austin](https://smartrace.xiaotianfanx.com/?view=orbit&track=cota-gp&car=touringRWD&at=680) · [Editable scenes](../../models)

The first bodies took their wheelbase and width from the generic handling presets. The open car ended up short between the axles with a high airbox. The GT had large overhangs, an upright cabin and too much glass. A close, wide orbit lens exaggerated the nearest wheel. More surface detail made those proportions easier to see.

The revised cars have their own hard points in metres. Each axle, tyre, windscreen, eye, steering column and body panel belongs to the same visual coordinate system. The replay uses the authored scale, including on the comparison car. The [handling presets](../../src/model/vehicles.ts) still determine the solved racing line, steering channel, collision margins and lap time. Changing a paint scheme or fitting these cars to the replay leaves saved laps reproducible.

## Side views at a common scale

Every image below spans exactly 6.4 m horizontally. Both cameras look straight across the axles from the left. The front faces left, the tyre contact line is fixed and the midpoint of the two axles stays at the same image coordinate. The old sources are from [revision df68306](https://github.com/XiaoTianFan/smartrace/tree/df6830631befebfb64576a5c1db2dbde994b0b91/models). The [Blender camera script](../../tools/blender/profile.py) uses orthographic projection. In Orbit the camera uses a longer perspective lens and enough room for both overhangs.

### Open single-seater

**Previous**

![Previous Formula body](../screenshots/profile/old-aeroFormula.jpg)

**Rebuilt** · [Inspect the side](https://smartrace.xiaotianfanx.com/?view=orbit&angle=side&track=cota-gp&car=aeroFormula&at=680) · [Inspect the plan](https://smartrace.xiaotianfanx.com/?view=orbit&angle=top&track=cota-gp&car=aeroFormula&at=680)

![Rebuilt Formula body](../screenshots/profile/new-aeroFormula.jpg)

| Dimension in mm | Previous | Rebuilt |
| --- | ---: | ---: |
| Nose to rear wing | 4,648 | 5,562 |
| Maximum span | 1,943 | 2,000 |
| Axle separation | 3,100 | 3,600 |
| Highest part above road | 1,321 | 1,142 |
| Front tyre width × diameter | 302 × 708 | 305 × 720 |
| Rear tyre width × diameter | 372 × 708 | 405 × 720 |
| Eye longitudinal position from axle midpoint, positive forward | −428 | +225 |

The [AMR23 technical sheet](https://www.astonmartinf1.com/en-GB/AMR23) sets the wheelbase and width. The [Pirelli 18-inch specifications](https://press.pirelli.com/a-look-into-the-future-of-formula-1-with-new-18-inch-tyres-for-2022-cars/) set the nominal tyre sizes. [Launch views](https://www.f1-fansite.com/f1-wallpaper/2023-aston-martin-amr23-f1-car-launch-photos/) and [overhead photography](https://www.gpfans.com/en/f1-news/109716/aston-martin-upgrades-red-bull-floor-f1-canadian-grand-prix/) informed the remaining estimates. The wing tips, camera pod, cockpit and eye point are authored dimensions.

The [monocoque and sidepods](../../tools/blender/formula.py) taper in plan towards the gearbox. The [wing sections](../../tools/blender/aero.py) have distinct leading edges, slot gaps and endplate transitions. The front fairings steer with the uprights while the tyres roll underneath. The mirrors use the live rear view in the cockpit and a reflective finish outside.

### Front-engine GT

**Previous**

![Previous GT body](../screenshots/profile/old-touringRWD.jpg)

**Rebuilt** · [Inspect the side](https://smartrace.xiaotianfanx.com/?view=orbit&angle=side&track=cota-gp&car=touringRWD&at=680) · [Inspect the rear](https://smartrace.xiaotianfanx.com/?view=orbit&angle=rear&track=cota-gp&car=touringRWD&at=680)

![Rebuilt GT body](../screenshots/profile/new-touringRWD.jpg)

| Dimension in mm | Previous | Rebuilt |
| --- | ---: | ---: |
| Splitter to rear wing | 5,184 | 4,746 |
| Widest visible part, including mirrors and tyre detail | 2,292 | 2,048 |
| Axle separation | 2,750 | 2,630 |
| Top of glass | 1,327 | 1,213 |
| Front tyre width × diameter | 282 × 690 | 325 × 680 |
| Rear tyre width × diameter | 282 × 690 | 325 × 705 |

The [Mercedes-AMG customer racing brochure, p. 11](https://cdn.sanity.io/files/6qd6a25r/prod/e64bc3b65b061813a1b8754734dce54aa0a9ff63.pdf#page=11) gives maxima of 4,746 × 2,049 × 1,238 mm. The model uses a roof datum of 1,238 mm. The [performance manual, revision 02](https://www.scribd.com/document/972914318/Manual-N-ENG-Performance-R02) gives a 2,630 mm wheelbase, an 897 mm front overhang, a 73.5 mm splitter extension and a 1,024 mm rear body overhang. The shell is therefore 4,551 mm long before aero extensions. Front and rear hub spacing is 1,719 and 1,696 mm. Wheel radii differ by axle, so rear wheel rotation uses its own circumference.

[Profile](https://51gt3.com/en/cardb/details/mercedes-amg-amg-gt3-evo-gt3-2021), [front three-quarter](https://www.motorauthority.com/news/1123722_mercedes-amg-rolls-out-a-sharper-gt3-race-car-for-2020-motorsport-season) and [race photographs](https://www.endurance-info.com/auto/article/81172-12h-bathurst-six-mercedes-amg-gt3-au-depart-dont-trois-evo-2020) helped locate the base of the windscreen, fender shoulders, side ducts and wing supports. The [body sections](../../tools/blender/grandtourer.py), [front clip](../../tools/blender/gt_front.py), [greenhouse](../../tools/blender/gt_canopy.py) and [tail](../../tools/blender/gt_tail.py) share the axle datums. The grille has an actual opening, an inner radiator and curved ribs.

## What the numbers mean

The tables use the outer visible surfaces at straight-ahead steering for overall dimensions and the authored nominal sizes for tyres. Tread relief, stripes, bevels and compression can move the visible surface by a millimetre or two. The [prebuild test](../../tests/vehicle-reference.test.ts) measures the shipped GLBs through the same loader and animation hierarchy used in replay. It also checks each contact patch, ride clearance, roundness, the GT roof and obstructions over the front wheel wells. These tolerances check the exported model against its design. They do not establish factory CAD accuracy.

The source meshes, trim, numbers and paint masks were made for Smartplay. No team decals, sponsor liveries or third-party vehicle meshes are bundled. The reference links document the design study. Open **3D → Orbit**, select the sliders and change the three paint channels or the body pattern to customize it.
