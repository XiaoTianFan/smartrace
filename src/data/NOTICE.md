# Circuit geometry and attribution

The datasets contain reconstructed geographic reference paths for comparative driving study. They are not exports of GRID, iRacing, or any other simulator's track mesh. They do not reproduce the source map artwork.

## Indianapolis GP reference, 2008–2013

Geographic coordinate source: Tomislav Bacinger, `f1-circuits`, `circuits/us-1909.geojson`, https://github.com/bacinger/f1-circuits/blob/master/circuits/us-1909.geojson . The source's metadata says 4.192 km, but its actual coordinate topology uses the post-2008 southern esses, and its raw geographic polyline measures approximately 4.088 km. This reconstruction therefore uses the documented post-2008 GP length of 4.078 km, not the old metadata. This legacy 2008–2013 dataset does not represent the original 2000–2007 F1 route with two southern hairpins. The expanded Grand Prix catalog now supplies that older route separately as `indy-f1-2000`; its F1DB source and license are documented below.

Length and reference width: FIA 2015 circuit catalog, https://www.fia.com/sites/default/files/l10_04_circuits_2015.pdf , printed page 87. Thirteen individual bend labels follow the published Indianapolis Road 2009 map at https://github.com/meowmachine/racing-track-maps-vector/tree/b182cb7faeda236cce740530e52f3774364f3c0b/from-iracing/Oval/indianapolis/134-indianapolis-road . This labels both directions of the southern esses separately.

The coordinate source is distributed under the following MIT license:

Copyright (c) 2019-2025 Tomislav Bacinger

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


## Indianapolis Sport / motorcycle reference, 2008–2013

The factual route geometry was reconstructed from the middle of a published circuit-outline band, with turn labels and the start line cross-checked against corresponding source layers: https://github.com/meowmachine/racing-track-maps-vector/tree/b182cb7faeda236cce740530e52f3774364f3c0b/from-iracing/Oval/indianapolis/135-indianapolis-motogp . The mirror identifies these as iRacing map layers and supplies no explicit license. Original SVG artwork is not included in the application. The reference is scaled to the IMS-documented 4.218 km pre-2014 motorcycle route. This establishes a historical reference topology; it does not establish an exact match to a particular GRID edition.

## Indianapolis SCCA Runoffs reference

The factual route geometry was reconstructed from an AIM RaceStudio3-derived GPS trace published at https://github.com/meowmachine/racing-track-maps-vector/blob/b182cb7faeda236cce740530e52f3774364f3c0b/from-racestudio3/output/Indianapolis%20SCCA%20Runoffs%20Indy%20Runoffs.json . The mirror supplies no explicit license. Original map artwork and ancillary source data are not included. The path is scaled from the trace's approximate 4,110.2 m to the official SCCA 2.592-mile reference length. Source altitude data include invalid values and were not used.

## Interpretation and limitations

The three legacy Indianapolis paths described above are smoothed, resampled, and uniformly scaled. Their original definitions use constant study widths and flat elevation/banking assumptions; an explicitly installed elevation profile can override the original heights. This statement does not describe the expanded Grand Prix catalog below, which includes researched elevation profiles. Always inspect the selected track’s current quality metadata and sources. The actual roads include varying widths, kerbs, crossfall, banking, and surface changes. Corner coordinates are approximate map landmarks, not measured optimal apexes. Both forward and reverse turn guides are independently authored geometric hypotheses, not measured telemetry, guaranteed racing instructions, or quotations from a driver guide.

## Expanded Grand Prix catalog — research snapshot 2026-11-16

The expanded catalog contains 14 layout records covering the 13 requested venues, including separate 2009–2020 and 2021+ Yas Marina configurations. This is a collection of independently attributed circuit datasets; the licenses below apply to their identified data, not indiscriminately to every dataset or to the application code.

The editable source records, coordinates, selected elevation inputs, research URLs, layout epochs, and license metadata are in `data-sources/circuits/<track-id>/`. Reconstructed data and source manifests are available from the deployed application at `/circuits/tracks.json` and `/circuits/source-manifests.json`. The import procedure is `scripts/import-circuits.py`; the research decisions and per-track limitations are in `docs/circuits/RESEARCH.md` and `docs/circuits/import-report.json`.

### MIT geographic centerlines — Tomislav Bacinger

The plan-view geographic geometry for Autódromo Internacional do Algarve, Circuit of the Americas, Hockenheimring, Istanbul Park, Red Bull Ring, Sepang, Silverstone, Spa-Francorchamps, and both Yas Marina layouts is adapted from Tomislav Bacinger’s `f1-circuits` dataset. Copyright (c) 2019–2025 Tomislav Bacinger. The MIT license reproduced above applies to these source geometries and their adaptations.

Source: https://github.com/bacinger/f1-circuits . License: https://github.com/bacinger/f1-circuits/blob/master/LICENSE.md . Individual manifest URLs pin the exact source revision, including the earlier revision used for Yas Marina’s 2009–2020 route. Changes include projection, orientation, start/finish registration, interpolation, smoothing, scaling to the published lap length, and additional sourced corner/elevation metadata. A scalar `altitude` field in the source GeoJSON is not treated as a longitudinal height profile.

### OpenStreetMap derivative databases — Brands Hatch, Jarama, Mont-Tremblant

© OpenStreetMap contributors. OpenStreetMap data is available under the Open Data Commons Open Database License (ODbL) version 1.0: https://opendatacommons.org/licenses/odbl/1-0/ . Attribution and source information: https://www.openstreetmap.org/copyright . Individual database contents are subject to the Database Contents License: https://opendatacommons.org/licenses/dbcl/1-0/ .

The OpenStreetMap-derived geometry databases for `brands-hatch-gp`, `jarama-gp`, and `mont-tremblant-gp` are made available under ODbL 1.0. Their corresponding raw coordinates, selected way identifiers, transformations, and resulting circuit records are supplied in the source-manifest and track-data downloads above. The other independently sourced members of this collection retain their respective licenses. This notice does not relicense unrelated source material or the application’s code under ODbL.

The source snapshot was retrieved from the OpenStreetMap API on 2026-11-16. The adaptation selects and joins the full Grand Prix route, excludes pit lanes and short-layout connectors, projects coordinates, registers the timing origin, smooths/resamples the path, and scales it to the cited nominal length. Brands Hatch uses 25 connected raceway ways; Jarama uses ways 15732824 and 1558812389; Mont-Tremblant uses ways 176774725, 1285316413, 1285316412, 1285316409, 1285316410, 1285316411, and 1285316414. The optional Mont-Tremblant chicane is excluded. Complete source IDs and coordinates remain in the downloadable manifests.

### CC BY 4.0 diagram geometry — Indianapolis Formula 1, 2000–2007

`indy-f1-2000` adapts the Indianapolis layout 2 SVG by F1DB contributors, licensed under Creative Commons Attribution 4.0 International (CC BY 4.0): https://creativecommons.org/licenses/by/4.0/ . Source and revision: https://github.com/f1db/f1db/blob/0e9ea3c3a48d698b1beabd4a23c9efac40a8d4ef/src/assets/circuits/black/indianapolis-2.svg . Project license: https://github.com/f1db/f1db/blob/0e9ea3c3a48d698b1beabd4a23c9efac40a8d4ef/LICENSE .

Changes: the vector centerline was sampled, oriented, smoothed, and scaled to the published 4,192 m lap distance; approximate start/finish and corner anchors were added. The resulting diagram-derived geometry remains attributed to F1DB contributors and is supplied under CC BY 4.0. It is not a georeferenced survey. No endorsement by F1DB, Formula 1, IMS, or any source publisher is implied.

### Surrounding terrain and colour

The scenery at Brands Hatch, COTA, Hockenheim, Istanbul Park, Jarama, Mont-Tremblant, Portimão, the Red Bull Ring, Sepang, Silverstone and Spa uses modified Copernicus DEM GLO-30 surface heights under the attribution below. We registered the tiles to local coordinates, aligned their vertical datum to the track, filtered them and fit a triangulated surface outside the road.

© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. The WorldCover Sentinel-2 annual RGB and near-infrared composite was cropped, projected, averaged and colour-corrected to derive the scenery textures and vegetation cues. Source and licence are at https://esa-worldcover.org/en/data-access and https://creativecommons.org/licenses/by/4.0/ . See tools/circuits/landcover-sources.json and tools/circuits/elevation-sources.json in the source repository for exact tile URLs and digests.

### Copernicus DEM GLO-30 elevation adaptations

The installed terrain-derived elevation profiles for Algarve, Istanbul Park, and Mont-Tremblant were sampled from Copernicus DEM GLO-30. A separate Brands Hatch sample was used to check the published TSL altitude illustration. These profiles are altered/derived products: bilinear samples are registered to the circuit, filtered, and resampled. They describe an approximate surface/terrain profile and do not constitute surveyed asphalt elevations, banking, or kerb geometry.

Required adapted-product attribution:

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

EO data provided under COPERNICUS by the European Union and ESA.

Dataset, license, and attribution instructions: https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM . DOI: https://doi.org/10.5270/ESA-c5d3d65 . Public COG distribution: https://registry.opendata.aws/copernicus-dem/ . Exact tile URLs, raster metadata, and raw sampled heights are preserved with the elevation inputs. The vertical reference is EGM2008; the nominal 30 m surface grid can include vegetation and structures.

### Official diagrams, factual annotations, and elevation illustrations

Official circuit/operator, FIA, Formula 1, race-organizer, timing-provider, and event-programme sources are cited in each track manifest. Their original map/chart artwork remains with its respective publisher and is not bundled as the application’s rendered track artwork. Numeric facts and reconstructed profiles are identified as traced or estimated, with their derivation and disagreements recorded. The Formula 1 2016 topography illustrations, TSL Brands Hatch altitude illustration, and Jarama engineering-grade table are not represented as surveyed digital elevation datasets.

### Limits of the reconstructed catalog

Modern Grand Prix configurations are preferred, but historical F1 status does not imply that the present layout equals the one raced by Formula 1. Yas Marina’s two epochs are separate; the modern Jarama and Brands Hatch routes differ from their final historical F1 layouts. Heights, widths, corner reference points, timing origins, and normalized lap stations have different levels of source precision. Banking is not inferred from centerline elevation. The data is for comparative simulation and study; generated lap estimates are not measured GRID telemetry or calibrated real-car predictions.

## 2025 and 2026 Formula 1 calendar expansion

The 20 additional plan-view paths adapt Tomislav Bacinger’s f1-circuits data at https://github.com/bacinger/f1-circuits/tree/fda4a2f74728fa033c81ba8d3b628966a4a095d2/circuits . Copyright (c) 2019-2025 Tomislav Bacinger. The MIT notice and permission above apply to these paths. The source files and mapping are in data-sources/season26. Each circuit lists its individual file in Model / sources. The changes include local projection, smoothing, correction against FIA drawings, length scaling, a control-line origin, turn references and estimated profiles for width, banking and relative height.

The new circuits cover Melbourne, Shanghai, Suzuka, Sakhir, Jeddah, Miami, Imola, Monaco, Barcelona, Montréal, Budapest, Zandvoort, Monza, Madrid, Baku, Singapore, Mexico City, São Paulo, Las Vegas and Lusail. The 2027 list uses the published schedule for browsing. It does not predict the exact configuration of future events.

Qualifying statistics are calculations from OpenF1 (https://openf1.org/docs/), F1Archive (https://f1archive.org/docs), FIA timing maps and the linked championship results. Video observations refer to the original qualifying onboards published by Formula 1. The browser presents numeric summaries, coarse lane estimates and links to the original footage. Separate sessions are identified in docs/pace/season26. The films, map artwork, photographs, timekeeping sheets and logos remain with their respective publishers.

Copernicus DEM and ESA WorldCover credits above also apply to the surrounding terrain here. The road surface and structures are independent reconstructions. The designs, estimates and timing simulations are unofficial and unsuitable for real driving guidance. SmartRace is unaffiliated with the FIA, Formula 1, teams, drivers and venues.
