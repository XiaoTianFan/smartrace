# GT timing maps and lap origins

SmartRace uses the published sector and speed-trap distances for Shanghai and Suzuka. At Barcelona, Bahrain, Lusail and Interlagos the split distances are printed but the speed-trap distance is estimated from the event diagram. The candidate speed range covers ±40 m. At Imola the two timing origins disagree, so only the reported sector times appear.

The [lap observations](../../../data-sources/season26/series-timing.json) identify each session. The [computed comparisons](class-splits.csv) leave unmatched sensors blank. All distances in this note run forward in metres. A map stripe indicates an approximate location. Numeric gate tables take priority over decorative marks. The uncertainty bands below are judgements about reading the diagrams, not survey tolerances or confidence intervals.

## Estimated speed traps

|Event diagram|Printed I1 / I2|TS scaled to I1|TS scaled to lap|Nearest site station|Estimated station and graphical tolerance|
|---|---:|---:|---:|---:|---|
|[Barcelona Clio 2023](https://files.alkamelcloud.com/racingweekend/results/02_2023/05_BARCELONA/00_Event%20Info/CircuitMap.pdf)|1643 / 3411|654|647|640|~650 ±15|
|[Bahrain WEC 2025](https://files.alkamelcloud.com/wec/results/14_2025/08_BAHRAIN%20INTERNATIONAL%20CIRCUIT/00_Event%20Info/Circuit%20Map.pdf)|1804 / 3562|579|585|592|~585 ±20|
|[Lusail WEC 2025](https://files.alkamelcloud.com/wec/results/14_2025/01_LOSAIL/00_Event%20Info/1_CircuitMap.pdf)|2072 / 3664|509|510|510|~510 ±25|
|[Interlagos WEC 2025](https://files.alkamelcloud.com/wec/results/14_2025/05_SAO%20PAULO/00_Circuit%20Info/Circuit%20Map%20v2.pdf)|1234 / 3155|120|112|136|~120 ±25, lower confidence|
|[Imola WEC 2025](https://files.alkamelcloud.com/wec/results/14_2025/02_IMOLA/00_Event%20Info/Circuit%20Map.pdf) and [Clio 2025](https://files.alkamelcloud.com/elms/results/20_2025/03_IMOLA/00_Event%20Info/Circuit%20Map.pdf)|1214 / 2728|490|497|700|Origin unresolved|

For Lusail the two white lines either side of VMAX project near 489 and 531, so 510 represents the midpoint. The timing map uses 5418 m and a 280 m grid offset, versus the site's 5419 m and 272 m. For Bahrain the printed start offset is 249 m, versus 246 m on site. Interlagos has about 24 m of alignment uncertainty at the finish and its I1 symbol falls roughly 60 m short of the printed distance when scaled to the whole drawing. Use the table for the sector gate.

## Independent origin checks

- **Imola.** The [race director briefing](https://files.alkamelcloud.com/wec/results_noticeboard/13_2025/02_6%20Hours%20of%20Imola/007_Doc%207%20-%20Briefing%20Notes.pdf) confirms the printed distances on page 1, depicts the finish near T21 on page 4 and shows the control gantry on page 17. The WEC and ELMS maps use the same drawing. After fitting the whole lap, the WEC chequered line lands at site station 200, the white start stripe near 508, I1 at 1427, I2 at 2954 and TS at 700. Site zero lies near map pixel (595,214) and its grid station 218 near (510,218). The control line and both intermediates are consistently about 200–225 m downstream of the values one would get from a shared origin. The drawn FL-to-start spacing is about 304 m, despite the table's 218 m. The drawing therefore supports a displacement but does not establish an exact replacement origin. SmartRace leaves the Imola sector and speed comparisons blank for both series.
- **Shanghai.** The [GTWC Asia timing plan](https://www.gt-world-challenge-asia.com/documents/notice/1502/2026+Shanghai+Track+Map.pdf) gives I1 1749, I2 3656 and VMax 4543 on the 5451 m course. The drawn finish projects to about −24 m relative to site zero. The traced arc to VMax is about 4545 m and the fitted mark lands at site 4523. The drawn second gate lands around 3583, illustrating the limitations of the sketch. Keep the printed distances, allow roughly 25–30 m of origin uncertainty and avoid claiming metre-level placement.
- **Suzuka.** The [revised Suzuka 1000km event notes, page 3](https://www.intercontinentalgtchallenge.com/documents/notice/3966/notice-board_rd-event-notes-suzuka-1000km-2026-v2_document-number-67_6aa4aa03cf1c2f8740a107af_12092026-01-25-23.pdf#page=3) list I1 2594, I2 4724, VMax 4748 and a separate 300 m grid offset. The finish agrees with site zero within 4 m and the offset matches. The figure draws one combined I2 plus VMax stroke even though the table separates them by 24 m. The I1 stroke lands about 50 m late and the combined stroke about 100 m late when projected. Use the printed distances.

## How to repeat the measurements

Use the map page rendered at the stated width, with pixel coordinates measured from the top left, x right and y down. WEC images are 1100 × 778, Barcelona 960 × 679 and Shanghai 900 × 637. For Suzuka render page 3 to a 1380 px long edge, then crop from y 75 to y 755. The coordinate basis below is that cropped image. TS is the transverse bar across the driving lane, not the placement of its label.

|Diagram|Finish|TS|I1|I2|FL to TS / FL to I1, pixels|
|---|---|---|---|---|---|
|Barcelona|(495,256)|(324,518)|(155,424)|(453,185)|312.9 / 785.8|
|Bahrain|(158,462)|(171,143)|(499,261)|(334,542)|319.3 / 995.6|
|Lusail|(498,614)|(243.5,612)|(179,277)|(514,246)|254.5 / 1036.8|
|Interlagos|(161,530)|(181.5,602.5)|(538,401)|(392,168)|75.3 / 771.9|
|Imola|(517,216)|(325,205)|(153,396)|(311,403)|193.7 / 479.5|
|Shanghai|(321,390)|(329,526)|(506,141)|(654,326)|Use printed table|
|Suzuka|(620,236)|(413,320), shared|(429,301)|(413,320)|Use printed table|

1. Trace short chords along the main lane, including tight bends and excluding the pit road. Divide the first traced distance by the second and multiply by the reported I1 station. The Imola first trace passes through (486,214), (455,208), (412,201), (387,199) and (351,201) before TS. From TS follow (286,211), (254,220), (246,226), (243,239), (240,248), (198,273), (192,281) and I1. Rounding coordinates to whole pixels moves the result by several metres.
2. Independently trace the entire lane with a periodic cubic spline through the centres of the bends and straights. Parameterize first by chord length, resample at about 0.15 px, integrate the sampled path, then scale cumulative arc to the site lap length. At Suzuka keep the two crossings on separate branches. For this calculation set the drawn finish to zero.
3. To test that origin, fit the track centreline from `src/data/tracks-season26.json` to the full tracing. Use x and negative y to match screen coordinates. Sample equal fractions of the lap, let the cyclic offset vary, and minimize mean squared point distance after a translation, rotation and a single uniform scale. Project each stripe to the nearest resulting site sample. No timing labels, vehicle speeds or split times enter that fit. The resulting whole-track RMS errors in metres were approximately 4.3 Barcelona, 11.1 Bahrain, 8.2 Lusail, 8.6 Interlagos, 7.9 Imola, 9.4 Shanghai and 8.7 Suzuka. These values describe overall shape agreement. Individual markers can deviate farther.
