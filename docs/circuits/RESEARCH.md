# Grand Prix circuit catalog: sources, reconstruction, and limits

Research snapshot: **2026-11-16**. This expansion covers the 13 venues requested in the GRID Autosport screenshot through **14 layout records**, including both Yas Marina eras. The three existing Indianapolis study references remain distinct from the newly added 2000–2007 Formula 1 course.

The objective is a reproducible, source-attributed circuit database for comparative line and vehicle simulation. These are reconstructed real-world reference paths, not meshes or telemetry extracted from GRID. A modern venue’s historical Formula 1 association does not establish that its current road configuration matches its last F1 race or the game’s version.

## Reproducible inputs and outputs

Each directory under [data-sources/circuits](../../data-sources/circuits) contains a `manifest.json` and, where applicable, `elevation-source.json`. The manifest records the source coordinates, explicit layout era, normal travel direction, nominal lap length, timing-origin estimate, named physical corner anchors, width assumption, source URLs, and geometry license. Source revisions are pinned where the upstream repository provides version history.

The offline [importer](../../scripts/import-circuits.py) rebuilds [tracks-grandprix.json](../../src/data/tracks-grandprix.json). The generated [import report](import-report.json) records source-path length, applied scale, sample counts, elevation range, maximum modeled grade, and a SHA-256 fingerprint of each manifest. That report is the current numerical record; example values discussed below explain source decisions rather than replace it.

The deployed application exposes `/circuits/source-manifests.json` and `/circuits/tracks.json` for inspecting and reusing the source and derived records. Licensing and credits are in [NOTICE.md](../../src/data/NOTICE.md), also served at `/NOTICE.txt`. Each circuit is an independently attributed member of the collection; there is no single blanket license replacing the individual source licenses.

## Installed layout choices

“Anchors” below means the physical study markers used by the line solver. Where conventional numbering and an operator’s total bend count differ, the distinction is retained instead of forcing the geometry to fit an aggregate count.

| Record | Selected configuration | Nominal length | Normal direction | Anchors | Installed elevation source |
|---|---|---:|---|---:|---|
| `portimao-gp` | Autódromo Internacional do Algarve, actual 2020–2021 F1 route | 4,653 m | Clockwise | 15 | Copernicus GLO-30 surface profile |
| `cota-gp` | Circuit of the Americas, full GP | 5,513 m | Counterclockwise | 20 | Published Formula 1 topography illustration |
| `brands-hatch-gp` | Modern Brands Hatch GP, after the Dingle Dell revision | 3,916 m | Clockwise | 11 | Published TSL altitude illustration |
| `hockenheim-gp` | Hockenheimring GP, 2002–present | 4,574 m | Clockwise | 17 | Published Formula 1 topography illustration |
| `indy-f1-2000` | Indianapolis F1, 2000–2007, with the southern double hairpins | 4,192 m | Clockwise | 13 | Explicit flat assumption; historical profile unavailable |
| `istanbul-gp` | Istanbul Park, full GP | 5,338 m | Counterclockwise | 14 | Copernicus GLO-30 surface profile |
| `jarama-gp` | Jarama full course, after its 1990 extension | 3,850 m | Clockwise | 13 | Integrated operator engineering gradients |
| `mont-tremblant-gp` | Mont-Tremblant full north/south loop, without optional chicane | 4,260 m | Clockwise | 15 | Copernicus GLO-30 surface profile |
| `red-bull-ring-gp` | F1 route without MotoGP chicane; current centerline measurement | 4,326 m | Clockwise | 10 | Published Formula 1 topography illustration |
| `sepang-gp` | Sepang full GP | 5,543 m | Clockwise | 15 | Published Formula 1 topography illustration |
| `silverstone-gp` | Arena GP layout, Hamilton Straight timing origin | 5,891 m | Clockwise | 18 | Published Formula 1 topography illustration |
| `spa-francorchamps-gp` | Spa GP, 2007–present Bus Stop arrangement | 7,004 m | Clockwise | 19 | Published Formula 1 topography illustration |
| `yas-marina-gp` | Yas Marina 2021+ redesign | 5,281 m | Counterclockwise | 16 | Reconstruction transferred from the historical profile on shared segments; rebuilt portions interpolated |
| `yas-marina-gp-2009` | Yas Marina 2009–2020, the relevant GRID era | 5,554 m | Counterclockwise | 21 | Published Formula 1 topography illustration for the old layout |

## Geometry and stationing

Geographic coordinates are projected to the appropriate local UTM zone. The importer checks closed-loop orientation, removes duplicate adjacent vertices, and uses the manifest’s timing-origin location to rotate the lap to `u=0`. Sparse straight chords receive intermediate knots before the periodic cubic fit so a long straight is not allowed to bow merely because its source has few vertices. A 2 m spatial Gaussian filter limits digitization corners; the imported centerline is stored at approximately 5 m spacing. The simulation subsequently evaluates a finer continuous path.

The fitted plan-view curve is uniformly scaled to the cited nominal lap length. The inverse scale and origin are preserved in the georeference transform, allowing local positions to be mapped back to the projected source coordinates. Scaling does not turn a map trace into a survey. The report preserves the pre-fit source length and applied scale rather than concealing disagreements.

Physical corner anchors are registered to the closest modeled centerline station. Entry and exit intervals are estimated from signed curvature and neighboring anchor spacing. The reference anchor identifies a corner; the displayed apex can move when the calculated racing line changes. Long or multi-apex bends may have one official number, and their whole physical arc must not be mistaken for several official turns.

Clockwise/counterclockwise is the canonical real-world direction. Reverse simulation traverses the same physical road in the opposite order and recomputes the line and speed solution. A reverse lap is a study scenario, not an assertion that a venue permits reverse operation or provides suitable reverse-direction barriers, runoff, or signs.

## Elevation treatment

Elevation (高程) and longitudinal grade (纵坡) are separate from banking/crossfall (横坡). Heights along the road centerline cannot determine which edge is lower. No signed banking profile is inferred from a terrain model or from an unsigned crossfall magnitude.

**Published topography graphics.** The Formula 1 2016 [topography illustrations](https://www.formula1.com/en/latest/article/highs-and-lows-which-f1-track-has-the-most-elevation-changes-.7I9JEcBw3R2AqXbnJ6hyvc.7I9JEcBw3R2AqXbnJ6hyvc) provide corner-labeled longitudinal shapes for several layouts. Their graph coordinates are digitized and registered piecewise to the corresponding numbered geometric anchors. They are stored relative to a local datum because their absolute vertical datum is unspecified. Raster thickness, schematic horizontal placement, and the track-map registration limit the precision of individual crests and braking locations. They are not survey files.

**Geographic surface data.** Copernicus GLO-30 pixels are bilinearly sampled at source positions, including denser points along long sparse straight chords. The denser sampling does not create detail beyond the approximately 30 m source grid. Samples are then registered to the reconstructed centerline and periodically smoothed. Its EGM2008 height reference is retained. GLO-30 is a digital surface model (数字表面模型): vegetation, buildings, grandstands, and nearby embankments can affect the apparent road height. Smoothing can reduce those artifacts but cannot recover a surveyed asphalt profile. The profile metadata states the chosen smoothing distance and source tile.

**Loop closure and normalization.** A published profile may not return to exactly its first height. When a profile includes both lap endpoints, the importer records any residual and removes it linearly before periodic interpolation. Jarama’s engineering reconstruction and the Brands Hatch digitization preserve their uncorrected values as well as the correction. Source station distance and the nominal simulation lap length are distinct when the source itself is inconsistent.

**Unavailable or changed geometry.** A scalar altitude in a GeoJSON property is not a track profile. Modern DEM heights cannot establish the surface of a removed historical road. Indianapolis 2000–2007 therefore remains explicitly flat. For modern Yas Marina, only near-coincident shared road segments inherit the old profile; newly routed pieces use an explicitly estimated connection between shared endpoint heights. The app must not present that transfer as measured 2021+ elevation.

## Circuit-specific research decisions

### Autódromo Internacional do Algarve / Portimão

[Formula 1’s 2021 circuit record](https://www.formula1.com/en/racing/2021/portugal) and the [official ELMS timing map](https://elms.alkamelsystems.com/Results/16_2021/06_AUTODROMO%20DO%20ALGARVE/00_Event_Info/Circuit%20Map.pdf) establish the selected 4.653 km, 15-turn layout. The venue’s general [track specification](https://autodromodoalgarve.com/the-park/racing-track/) also discusses a 4.684 km, 16-turn alternative; that specification is not substituted for the actual 2020–2021 F1 topology.

The timing map distinguishes the finish line from the start grid by 268 m and supplies intermediate distances of 1,616.43 m and 2,977.23 m. Geographic registration of the finish station remains approximate. Constant width is 14 m. Copernicus was preferred over SRTM because SRTM’s 2000 acquisition predates circuit construction. The raw sampled surface spans approximately 95.04–122.83 m before the installed 45 m smoothing.

### Circuit of the Americas

The [Formula 1 circuit record](https://www.formula1.com/en/racing/2026/united-states) supplies the 5,513 m model length. The [official SRO/Alkamel map](https://www.gtamerica.us/documents/notice/1357/1458891346ab3b1c866bbefd3bd1fe.pdf) provides numbered corners and timing geography, but its 5,498.3 m timing figure is a different measurement. The [operator](https://circuitoftheamericas.com/about/) reports a 130 ft overall elevation change, while the selected published longitudinal illustration spans approximately 30.9 m. That disagreement is retained; the graphic is not silently stretched to the operator’s summary range. Local road width and detailed summit shape remain approximations.

### Brands Hatch

The [operator](https://www.brandshatch.co.uk/about/circuit-layouts) specifies 3,916 m and 11 bends, while the [BRSCC event map](https://brscc.co.uk/wp-content/uploads/2018/10/2024-Ginetta-Juniors-Brands-Hatch-GP.pdf) numbers nine primary corners. The familiar T1–T9 numbering is retained, with separate `B0` Brabham and `B6` Dingle Dell study bends. These are additional geometric study anchors, not a verified reconstruction of the operator’s 11-bend counting convention. Clearways is treated as the approach into the continuous final Clark arc; a separately named section does not establish an additional numbered corner. The modern GP loop is selected; the old Dingle Dell chicane of the final F1 era is not reconstructed.

The [TSL/HSCC source](https://hscc.org.uk/wp-content/uploads/2023/04/Brands-Hatch-GP-9-10-July-2022.pdf), PDF page 2, gives finish coordinates 51.36032 N, 0.26032 E and intermediate stations at 1,116 m and 2,928 m. Its embedded altitude chart is 444 × 226 pixels. The digitized line has approximately 10.3 m horizontal sampling and 0.355 m vertical pixels; that is raster resolution, not survey accuracy. The original endpoint mismatch is −2.6596 m, removed linearly for a closed profile.

The horizontal axis is unlabelled. A full clockwise lap from the stated finish line was checked against independently sampled Copernicus terrain: after 40 m smoothing for comparison, unshifted correlation is approximately 0.915. A whole-profile advance of about 61 m improves it to 0.946, but local differences remain. The installed source uses the unshifted interpretation and 25 m smoothing, with explicit station uncertainty rather than a falsely precise global phase correction. Constant 10 m modeled width remains a study assumption.

### Hockenheimring

The 2002+ full GP route uses the operator’s [4,574 m, 17-corner specification](https://www.hockenheimring.de/en/info/hockenheimring/data-facts/) and the [official named circuit map](https://www.hockenheimring.de/wp-content/uploads/2024/02/streckenplan-hockenheimring-2024-1.pdf). This is not the former long forest circuit. The published elevation illustration has only a small overall height excursion; source resolution is too coarse to establish individual kerb, road-crown, or surface effects. FIA sector descriptions were found, but unregistered descriptions are not represented as exact timing stations.

### Indianapolis Formula 1, 2000–2007

The [IMS Formula One history](https://www.indianapolismotorspeedway.com/history/formula-one) identifies the clockwise 13-turn GP route. The [Toyota 2007 circuit reference](https://toyotagazooracing.com/archive/ms/public/en/gp2007/07_usa/index.html) supports the 4,192 m length. A licensed [F1DB layout 2 SVG](https://github.com/f1db/f1db/blob/0e9ea3c3a48d698b1beabd4a23c9efac40a8d4ef/src/assets/circuits/black/indianapolis-2.svg) supplies the historical double-hairpin topology.

That vector diagram is not georeferenced. Timing origin and 14 m width are study estimates. Historical road heights were not established, and the real oval banking is not reconstructed. These omissions are material for handling comparisons, especially the final banked turn, and are explicit in the record.

### Istanbul Park

The [operator](https://tosfedistanbulpark.com/en/the-circuit/) specifies 5,338 m, counterclockwise travel, 14 corners, and a maximum grade of 8.145%. Turn 8 is one officially numbered multi-apex corner; it is not subdivided into invented official turns. The [FIA 2021 preview](https://www.fia.com/sites/default/files/2021_turkish_grand_prix_-_preview.pdf) documents a 208 m start/control-line separation.

Unfiltered Copernicus samples include localized grade spikes exceeding 20%, inconsistent with the operator’s stated maximum. A 65 m Gaussian filter suppresses the surface-grid/infrastructure artifacts. The selected estimate remains terrain-scale information, not proof of the exact grade on the asphalt.

### Circuito de Madrid Jarama-RACE

The [operator layout page](https://www.jarama.org/el-circuito/trazado-del-circuito) and [resurfacing/history article](https://www.jarama.org/actualidad/noticias/el-circuito-del-jarama-race-comienza-el-reasfaltado-de-su-trazado) establish the modern 3,850 m course after the 1989–1990 expansion. This is not the shorter configuration raced by F1. The 9 m minimum width is conservatively held constant. Names follow the official interactive map, with Ascari and Bugatti split into linked study anchors. The 13 study anchors yield seven right and six left bends; the operator’s eight-right/five-left aggregate uses a different grouping convention. No incorrect handedness is imposed to match it.

The [official engineering plan](https://www.jarama.org/jarama/wp-content/uploads/2018/03/RELACION_PLANIMETRICA_PISTA.jpg) provides 37 ordered lengths, radii, transverse-gradient magnitudes, and longitudinal gradients. All rows were transcribed. Their lengths sum to **3,957 m**, although the same drawing states **3,850 m**. The model uses normalized stationing rather than concealing the 107 m discrepancy. Integration yields a **+2.3998 m** closure residual; the closed profile subtracts that residual linearly, equivalent to approximately −0.060647 percentage points of mean grade before nominal-length normalization. The vertical datum is local.

The finish origin is approximately registered at the segment 37→1 boundary, 240 m after the final bend’s exit in the plan. Crossfall magnitudes have no reliable signs and are not imported as banking. The geographic source length is also longer than nominal; the precise projected value and scale are in the import report.

### Circuit Mont-Tremblant

The [operator specifications](https://www.pistemonttremblant.com/en/infos/caracteristique-techniques-circuit/) give the full course as 4.26 km, 15 turns, and 11 m average width. The [2010 event programme](https://www.ticketpro.ca/PDF/HMP_MontT_FINAL.pdf), PDF pages 14–15, provides the numbered map and corroborating dimensions. The OSM route joins the full north and south loops, omitting the optional chicane and short-layout connectors. The northern paddock start/finish is used, not the separate southern loop’s marker.

This is modern mapped road geometry, not an assertion of exact 1968/1970 F1 road edges. Turn 9’s mild kink is retained because the event map numbers it. Copernicus samples span approximately 206.32–241.56 m before 45 m smoothing. Trees and nearby ground can bias the surface samples, particularly around the wooded sections.

### Red Bull Ring

The [operator’s F1 circuit page](https://www.redbullring.com/en/events-tickets/formula-1/formula-1-circuit/) now gives **4,326 m**, following the 2024 centerline remeasurement. The older 4,318 m number describes the earlier measurement convention; it is not a different topology. The selected F1 course excludes the separate MotoGP chicane. The published height illustration is corner-registered as an approximate profile, and constant 12.5 m width is a model simplification. Existing legacy calibration tied to 4,318 m must not be silently treated as the new record’s length.

### Sepang

The full 15-turn, 5,543 m route is checked against the [official timing map](https://www.gt-world-challenge-asia.com/documents/notice/5/Sepang%2BInternational%2BCircuit%2Bv2_1.pdf), [operator safety briefing](https://www.sepangcircuit.com/media/wysiwyg/pdf/Daily_Safety_Briefing.pdf), and [FIA 2017 preview](https://www.fia.com/sites/default/files/2017_malaysian_preview_1.pdf). Timing sectors from another championship are series-specific and are not automatically F1 splits. Constant 16 m width represents a broad-road approximation. Resurfacing and camber changes in 2016, including Turn 15, are not reconstructed as a signed bank-angle profile; the record is not an exact reproduction of the 2014 game surface.

### Silverstone

The Arena GP course is rotated to Hamilton Straight so Abbey is Turn 1, following the [official corner guide](https://www.formula1.com/en/latest/article/explained-how-every-silverstone-corner-got-its-name.idMlxFC2gfN2ApcPmifxN) and [F1 circuit record](https://www.formula1.com/en/racing/2026/great-britain). The raw geographic dataset begins on National Pits Straight; retaining that raw first vertex as the timing origin would misnumber the lap. The manifest’s approximate origin uses the published run toward Abbey, not a surveyed timing-loop coordinate. The corner-registered height illustration and constant 14 m width have independent uncertainties.

### Circuit de Spa-Francorchamps

The current 7,004 m GP route uses F1’s [19-turn numbering](https://www.formula1.com/en/latest/article/explained-how-every-corner-at-the-circuit-de-spa-francorchamps-got-its-name.1o6cyXf5F6q9VFFcgMqTqs), checked against the [operator’s corner descriptions](https://www.spa-francorchamps.be/en/news/96_the-corners-of-the-spa-francorchamps-circuit). Some secondary descriptions count 20 bends; the importer does not add an artificial corner to reconcile them. The post-2007 Bus Stop arrangement is selected. Large-scale height variation is represented by the corner-registered published profile, while exact compressions, vertical radii, runoff, kerbs, and road banking remain unresolved.

### Yas Marina: two explicitly separate eras

The [Honda circuit guide](https://global.honda/en/F1/circuit/yas-marina-circuit/) and [Formula 1 redesign announcement](https://www.formula1.com/en/latest/article/revealed-the-track-changes-aimed-at-improving-overtaking-at-abu-dhabis-yas.rejS8Xxbgoom5yPUInsek) distinguish the 5,554 m, 21-turn old route from the 5,281 m, 16-turn 2021+ route. The old north chicane and southern complex are retained only in `yas-marina-gp-2009`, whose source revision predates the redesign. The modern record has its own numbered anchors; old numbers are not transferred unchanged.

The old route uses its contemporary published height illustration. For the modern route, an estimated transfer accepts only near-coincident shared geometry, with a maximum 15 m position offset and 25° heading difference. Approximately 74.7% of stations are shared; the remaining 25.3%, including rebuilt portions, are interpolated between accepted endpoint heights. The manifest documents this reconstruction. The new banked Turn 9 is known to exist, but its angle is not established by the available centerline profile and is not invented.

## Validation and interpretation

The imported catalog was checked for consistent signed orientation, ordered corner anchors, continuous circular stationing, finite elevations, and nonadjacent centerline chord crossings. All 14 generated plan-view loops have the intended orientation and no detected self-crossings. The approximately 5 m chord representation differs from each nominal length by less than 2 m; the nominal station distance remains the model’s reference. This numerical consistency does not establish survey accuracy or a match to proprietary game assets.

Published timing distances are used only where they are actually registered to the selected timing origin. Otherwise, three equal-distance **study sectors** are explicitly labeled as estimates. Their times are useful for comparing simulations but are not official race split times.

Elevation and route changes alter both forward and reverse lap solutions. Optimized presets therefore need fresh track fingerprints and separate evaluations for every stock vehicle/direction combination. The optimizer minimizes modeled total lap time; it cannot validate the source geography or calibrate tire grip, aerodynamic load, gear shifts, controls, or GRID physics. Reported improvements are within-model comparisons against the corresponding default baseline, not promised gains in the game or a real car.
