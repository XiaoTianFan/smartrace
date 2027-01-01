# How the pavement changes across a lap

[Inspect Hugenholtz from behind the car](https://smartrace.xiaotianfanx.com/?track=zandvoort-gp&car=aeroFormula&at=850&panel=surface) · [Every apex and each line’s steepest bank](../pace/season26/cross-sections.csv) · [Road edges and timing gates](../pace/season26/road-measurements.md) · [Data credits](../../public/NOTICE.txt)

At 850 m at Zandvoort, the cross slope is about 1.4° at the inside edge, 10.2° at the track datum and 18.5° at the outside. Two cars on different lines can experience quite different banking in the same bend. In **Model / sources**, open **Road cross-section**. Pick an apex or drag the distance control to move one metre at a time. **Steepest bank** looks for the largest absolute tilt along your current line. **View this point in 3D** positions the replay there.

The cross-section drawing uses the same scale vertically and horizontally. Its arrow marks the centre of your car. The dashed horizontal is level with the road under that point. The width is the horizontal distance between the painted limits. The difference in height between the edges is independent of the car.

## How to read the numbers

The [geometry builder](../../tools/season26/roads.py) interpolates the measured controls on a closed lap with shape-preserving cubic curves. The [simulation](../../src/model/engine.ts) samples the same road that the [scene builder](../../tools/circuits) uses. Values below come from that sampled road, after smoothing, every metre in the forward direction. The decimal places help reproduce the calculation. Survey date, fit, resurfacing and the driver’s lane can each make the current road differ from these numbers.

| Circuit | Vertical span | Width | Signed slope at the track datum | Example |
| --- | ---: | ---: | ---: | --- |
| Barcelona | 29.59 m | 11.20–15.10 m | −3.14° to +3.28° | [T1, 845 m](https://smartrace.xiaotianfanx.com/?track=barcelona-gp&car=aeroFormula&panel=surface&at=845) |
| Imola | 34.34 m | 10.00–14.50 m | −1.79° to +3.79° | [Piratella, 2,554 m](https://smartrace.xiaotianfanx.com/?track=imola-gp&car=aeroFormula&panel=surface&at=2554) |
| Monaco | 41.69 m | 7.60–11.80 m | −3.39° to +2.24° | [Casino, 920 m](https://smartrace.xiaotianfanx.com/?track=monaco-gp&car=aeroFormula&panel=surface&at=920) |
| Zandvoort | 8.64 m | 8.80–15.68 m | −16.90° to +10.18° | [Final bend, 3,800 m](https://smartrace.xiaotianfanx.com/?track=zandvoort-gp&car=aeroFormula&panel=surface&at=3800) |
| Miami | 3.52 m | 10.00–15.40 m | −1.35° to +1.95° | [T17, 4,920 m](https://smartrace.xiaotianfanx.com/?track=miami-gp&car=aeroFormula&panel=surface&at=4920) |
| Montréal | 5.24 m | 10.00–13.00 m | −1.53° to +1.02° | [Hairpin, 2,704 m](https://smartrace.xiaotianfanx.com/?track=montreal-gp&car=aeroFormula&panel=surface&at=2704) |
| Interlagos | 42.85 m | 12.10–15.00 m | −5.50° to +8.97° | [T14, 3,698 m](https://smartrace.xiaotianfanx.com/?track=interlagos-gp&car=aeroFormula&panel=surface&at=3698) |

For each row in the CSV, `stationM` is the distance from the timing line in the chosen direction. `offsetLeftM` is the car centre’s displacement towards the driver’s left from the timing path. `rightMinusLeftM` is positive when the right edge is higher. `bankLeftDeg`, `bankRightDeg` and `bankLineDeg` describe the local angle at each edge and under the chosen line. Positive means the pavement falls towards the driver’s left. `peak` marks the maximum absolute angle under that car’s line, including the straights. The other rows use the fixed turn markers for all six car and direction combinations, regardless of where an individual driver clips the inside.

For a displacement $u$, the [surface model](../../src/model/crossfall.ts) uses $h(u)=h_0-u\\tan(b)+gu^2/2$. The effective bank is $\\arctan(\\tan(b)-gu)$. The lateral curvature $g$ is zero outside Zandvoort’s T3 and T14 on the 20 additions. Reversing the lap swaps left and right, negates $u$ and $b$, and preserves $g$ and the actual heights. [The check](../../tools/season26/surfaces.py) tests this symmetry at the datum and both edges of all 101,808 sections. It also checks that the exported lap uses the right road, edge limits and lap time.

## Evidence and limits

The [venue records](../../data-sources/season26) retain the fitted control points, registration notes and sources. The models use relative elevations above the timing line. They omit small bumps, wheel ruts and most local road crowns. Ground maps can sample a bridge or a roof where the car passes underneath. At those locations the estimate must follow the driveable surface.

### Zandvoort

[AHN4](https://service.pdok.nl/rws/actueel-hoogtebestand-nederland/wcs/v1_0?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCapabilities) provides 0.5 m ground cells. The [2024 and 2025 aerial surveys](https://www.beeldmateriaal.nl/dataroom) show both white lines. A translation used only for sampling reduced the median stripe-centre residual at 3,961 cross sections from 0.65 to 0.25 m. The road widens to 15.65 m at 798 m and narrows to 9.11 m by 922 m. Its camber changes across that width. The outer bank peaks at 18.54° at 848 m and reaches 18° in the final bend, consistent with the [published maxima](https://www.formula1.com/en/latest/article/need-to-know-the-most-important-facts-stats-trivia-2024-dutch-grand-prix.46jwdtosESI4DESaTcyo5w). At [T12](https://smartrace.xiaotianfanx.com/?track=zandvoort-gp&car=aeroFormula&panel=surface&at=3200) the 5.9° bank is approximately constant across the road.

### Barcelona

The [ICGC elevation model](https://www.icgc.cat/ca/Geoinformacio-i-mapes/Dades-i-productes/Elevacions/Elevacions-territorial/Models-delevacions) provides 0.5 m cells. A quadratic surface fitted within 2.5 m longitudinally and 4.2 m laterally gives the centre height and gradient. The median fit residual is 1.28 cm RMS. Moving the measurement window 1 m left or right changes the angle by a median 0.07°. Cross-checking [two years of orthophotos](https://geoserveis.icgc.cat/servei/catalunya/orto-territorial/wms?SERVICE=WMS&REQUEST=GetCapabilities) left 4,435 usable width observations after filtering and excluding the ambiguous pit-exit stripes. The model falls right by 3.14° at T1 and left by 2.29° at T2.

### Imola

Two independent Emilia-Romagna surveys cover the course. The [2024 river survey](https://geoportale.regione.emilia-romagna.it/catalogo/dati-cartografici/altimetria/layer-25) captures the road where the [2022 regional grid](https://geoportale.regione.emilia-romagna.it/catalogo/dati-cartografici/altimetria/layer-3) dips at 716–734 m. At 4,156–4,167 m, the 2022 grid supplies the road below a structure seen in 2024. The fitted local height offset between surveys is 0.049 m there. Excluding crossings and their smoothing margins, 95% of repeated height estimates agree to 7 cm. The [circuit drawing](https://www.autodromoimola.it/downloads/Presentazione_MICE_Autodromo_2021_EN.pdf#page=4) gives grades of −9.10% and +9.38%. The peak grade magnitude in the sampled road is 9.40%. Width estimates use painted edges visible in both surveys, subject to the operator’s 10 m minimum. The pit straight retains its own controls.

### Monaco

The [IGN terrain grid](https://www.data.gouv.fr/datasets/mnt-lidar-hd) dates to May–June 2021. Fit the central 6 m at 0.5 m intervals, repeat with 1 m lateral and 2 m longitudinal shifts and exclude large residuals and unstable slopes. This leaves 2,715 usable height observations and 2,563 usable cross slopes. Blend back to the estimated road through both major gaps, 1,450–1,990 and 2,040–2,110 m. A direct reading at 1,741 m would describe the roof of the tunnel.

A separate check used [Norris in 2025](https://www.formula1.com/en/video/onboard-lando-norris-2025-pirelli-pole-position-award-lap-at-the-monaco-grand-prix.1833024466180836753) and [Leclerc in 2024](https://www.formula1.com/en/video/onboard-charles-leclercs-2024-pirelli-pole-position-award-lap-at-the-monaco-grand-prix.1800043316490664475). At 15.4–16.2 s the fixed uprights around Casino suggest the car leans right. Across 896–946 m, the two upper-frame estimates give about −2.1° and −2.5°. The reconstructed road has a median tilt of −1.4° there. The sign agrees, with uncertainty of at least 1–1.5° from camera movement, suspension and perspective. Past 960 m the apparent body tilt recovers sooner than the terrain estimate. At the hairpin exit, inclined wall braces give a false reading of 8–12°. No film measurement sets a bank control. [Later resurfacing](https://api.fia.com/system/files/decision-document/2026_monaco_grand_prix_-_race_directors_competition_notes.pdf#page=8) adds further uncertainty.

### Miami

The [USGS Miami-Dade 1 m terrain model](https://www.sciencebase.gov/catalog/item/69423b62d4be02297efc2c65) indicates a 3.16 m rise between 3,410 and 3,500 m. Position data alone give 2.63 m. With the local correction and the simulator’s smoothing, the replay climbs 3.11 m. At 3,645 m the Turnpike crosses the course and the gridded terrain implies over 16° of banking. Ignore the overlapping layers from 3,510 to 3,680 m and retain a small estimated slope. Near T17 the road falls towards the right at 4,920 m and towards the left at 4,970 m.

### Montréal

[Natural Resources Canada, 2023](https://datacube.services.geo.ca/api/collections/hrdem-lidar/items/QC-600023_52_CMM_2023-1m) covers most of the route. [The 2024 survey](https://datacube.services.geo.ca/api/collections/hrdem-lidar/items/QC-600023_52_CMM_2024-1m) fills missing terrain around T1 and T2. Fit the central 6 m at 0.5 m intervals, narrowing to 4 m at strong changes of crown. Interpolate beneath the bridge between 1,912 and 1,948 m. The [FIA notes, section 22](https://www.fia.com/sites/default/files/decision-document/2024%20Canadian%20Grand%20Prix%20-%20Race%20Director%27s%20Event%20Notes%20V2.pdf#page=6) confirm that the pavement was lowered here. At the hairpin the modeled width opens from 10.00 m at 2,535 m to 12.95 m at 2,704 m. The [2018 survey](https://datacube.services.geo.ca/api/collections/hrdem-lidar/items/QC-Fleuve_St_Laurent_2018-1m) corroborates the modest right-hand slope near the apex.

### Interlagos

The [2017 survey of São Paulo](https://doi.org/10.5069/G9NV9GD1) is a historical guide to the major slopes. Fit local surfaces to 155,455 ground returns, with a centre every 4 m and observations spanning up to 10 m in either longitudinal direction. Fitting coarse and fine returns separately gives a median absolute bank difference of 0.17° and a 95th percentile of 0.75°. This tests sampling sensitivity within one flight. It does not establish the present slope.

A strong positive bank appears on approach to the Senna S and again near the end of the lap. At 3,698 m the fitted value is 7.5° and a simple comparison of height medians on either side gives 7.7°. At 4,031 m both give about 6.2°. The [2024 FIA notes](https://www.fia.com/sites/default/files/decision-document/2024%20S%C3%A3o%20Paulo%20Grand%20Prix%20-%20Race%20Director%27s%20Event%20Notes.pdf#page=7) confirm complete resurfacing. The [2025 notes](https://www.fia.com/system/files/decision-document/2025_sao_paulo_grand_prix_-_race_directors_event_notes_.pdf#page=9) and [2026 notes](https://www.fia.com/system/files/decision-document/2026_sao_paulo_grand_prix_-_race_directors_competition_notes_v2.pdf#page=8) describe further local works.

### Other circuits

The remaining additions use estimated banking, with the relative height profile derived from registered qualifying locations and venue-specific references. At Suzuka, the crossover separates the two branches by about 6.6 m. The [Las Vegas road works](https://www.fia.com/sites/default/files/las_vegas_grand_prix_2023_media_kit_fia_accredited_1.pdf#page=13) postdate the [available ground survey](https://www.sciencebase.gov/catalog/item/65716030d34e952b2273f3f1). At Monza the [recent reconstruction](https://www.monzanet.it/en/the-future-of-f1-starts-from-monza/) limits the usefulness of much older airborne measurements. Neither historic grid supplies those banking curves.
