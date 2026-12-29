# Checking the shape against photographs

[Formula in the replay](https://smartrace.xiaotianfanx.com/?view=orbit&track=cota-gp&car=aeroFormula&at=680) · [GT in the replay](https://smartrace.xiaotianfanx.com/?view=orbit&track=cota-gp&car=touringRWD&at=680) · [Compare both generations to scale](https://smartrace.xiaotianfanx.com/studio/)

Wheelbase alone cannot check the length of a wing, the curve of the cockpit protection or the position of a cooling duct. To check those features, I aligned the axle centres and tyre sizes first, fixed the camera and inspected the remaining contours. All the images below are renders of the replay models. Each source link opens the corresponding reference separately.

## Formula

[Side photograph from the AMR23 launch](https://www.f1-fansite.com/wp-content/uploads/2023/02/6_AM23_CAR_2392-TC-scaled.jpg) · [Other launch angles](https://www.f1-fansite.com/f1-wallpaper/2023-aston-martin-amr23-f1-car-launch-photos/) · [Specifications](https://www.astonmartinf1.com/en-GB/AMR23)

![Formula in the fitted side camera](../screenshots/registration/formula-side.jpg)

| Front | Rear |
| --- | --- |
| ![Front wing and radiator openings](../screenshots/registration/formula-front.jpg) | ![Rear returns and exhaust](../screenshots/registration/formula-rear.jpg) |

The 3,600 mm wheelbase and 2,000 mm width set the scale. The **5,616 mm length is an estimate** from the model. With the midpoint of the axles as origin, its most forward surface is 3,141 mm ahead of the origin and its tail is 2,475 mm behind. The forward projection therefore reaches 1,341 mm ahead of the front axle, with less projection at the wing tips. The nose broadens above the suspension, the radiator openings sit closer to the cockpit and the sidepods flare behind them.

The front, side and rear views show different parts of the wing structure. The rear fences turn inward below the mainplane. The beam elements split around the tailpipe. Rays through the centre and 42 mm either side reach the inside of its 112 mm bore. Its outlet sits 557 mm behind the axle. The [2023 FIA rules, article 3.8.2 and Appendix 1 §§19, 21, 27–29](https://www.fia.com/sites/default/files/fia_2023_formula_1_technical_regulations_-_issue_4_-_2022-12-07.pdf) inform the proportions. This visual reconstruction has no compliance certification.

## GT

[On-track photograph](https://www.boutsenclassiccars.com/images/BCC/slide/166_4.jpg) · [Head-on photograph](https://cimg1.ibsrv.net/ibimg/hgm/1920x1080-1/100/704/2020-mercedes-amg-gt3-race-car_100704777.jpg) · [Stationary car](https://img2.51gt3.com/rac/car/202410/3da2d5308ed147c4900f00098744b360.JPG?x-oss-process=style%2F_nhd_en) · [Customer racing specifications, p. 11](https://cdn.sanity.io/files/6qd6a25r/prod/e64bc3b65b061813a1b8754734dce54aa0a9ff63.pdf#page=11)

![GT under the on-track camera projection](../screenshots/registration/gt-race.jpg)

The 2,630 mm wheelbase anchors the side view. The moving car was photographed at 155 mm. I used its arch gaps and sill line for the vertical relationship between the wheels and body. In the 48 mm garage photograph, dollies hold the body higher. That picture is useful for the shape of the door, glass and rear quarter. Moving the replay body up to match it would have changed the ride height.

| Front | Side under wider lens |
| --- | --- |
| ![GT lamps and front clip](../screenshots/registration/gt-front.jpg) | ![GT under the garage camera projection](../screenshots/registration/gt-garage.jpg) |

The leading edge of the extraction channel now follows the back of the front arch. The fender turns back toward the tyre, allowing the lamp to extend farther around the side without making its front face wider. The base of each mirror moved to the door glass. The divider, oval service cover, rear lamp returns, lower corner vents and diffuser follow that same body surface.

## Measurements in the picture plane

Each row uses the coordinate system of its image, measured in pixels from the top left. The targets are hand readings, rounded to whole pixels. The two model columns use the same camera and the actual compressed meshes. **Before** is the [first dimensioned build](https://github.com/XiaoTianFan/smartrace/tree/8b8ad90d7d474c9994dbf92fde820e9baad5f0ea), a later starting point than the original prototype in Vehicle studio.

| View and landmark | Axis | Photograph, approximate | Before | Revised |
| --- | :---: | ---: | ---: | ---: |
| Formula side, inboard front wing | x | 146 | 177 | 151 |
| Formula side, upper edge of halo | y | 121 | 107 | 124 |
| Formula side, rear light housing | x | 1,245 | 1,263 | 1,244 |
| Formula front, width of nose at axle | span | 65 | 53 | 66 |
| GT race, front of side vent | x | 232 | 247 | 234 |
| GT race, bottom of side vent | y | 191 | 176 | 188 |
| GT race, trailing edge of mirror glass | x | 374 | 341 | 375 |
| GT race, outer return of headlight strip | x | 117 | 81 | 113 |
| GT front, outside of light strip | x | 567 | 577 | 566 |

These are selected modelling checks. They helped shape the models, so they cannot serve as an independent accuracy score. The stock colours, graphics, driver and cockpit remain original. Lighting, driver load, tyre deflection, lens distortion and trim differ between photographs.

## Repeat the check

The [camera file](../../scripts/review/poses.json) stores the cropped width and height, principal point and focal length in pixels, the camera centre in metres and a row-major camera-to-world rotation. Right is positive X, up is positive Y and the car points toward negative Z. For the side views, least squares fitted camera position, orientation and focal length to the hub centres and tyre radii, with secondary constraints from the far tyres or wing and lens data when available. The near-side hub centres project within half a pixel of the selected anchors in the three side views. That small residual describes the fit to those anchors only. The front and rear views use a separate approximate fit to tyre, wing and roof landmarks.

[Registration tests](../../tests/vehicle-reference.test.ts) project the GLB vertices through those fixed cameras, check the overhangs and trace the exhaust. The [review script](../../scripts/review/registration.mts) uses the same Three.js meshes with the suspension at rest, a neutral background and fixed lighting. It needs no third-party photographs. See the [render commands](../../scripts/review/README.md#photographic-viewpoints) and [full dimensions](coachwork.md).
