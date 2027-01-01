# Apparent steering in the European pole laps

[The measurements](../../data-sources/season26/wheels-europe.json) follow visible marks on the upper steering-wheel panel in the original Formula 1 onboards. The quantity is **rotation in the broadcast image**, measured relative to a visually centred panel. The 2024 Dutch film also needs camera roll correction, described below. Turning the wheel anticlockwise as viewed by the driver gives positive degrees. Each sample is rounded to a whole degree. The display precision does not establish one-degree accuracy.

## Source clips and clocks

The [guide manifest](../../data-sources/season26/reference.json) links the 2025 films and the Madrid 2026 film. Their start offsets come from [the lap annotations](../../data-sources/season26/lanes.json). The [comparison manifest](../../data-sources/season26/validation-europe.json) links the separate 2024 clips and their offsets. Frame zero of each array is lap time zero. Sample `i` is read directly at video frame `round(50 × (clock + 0.1 × i))` up to the last sample before the lap duration. The camera view can be checked by adding its offset to the lap clock.

The 13 laps contain 5,260 visible readings out of 9,720 time slots (54.1%). Of these readings, 2,053 have absolute angles of 10° or more.

| Official onboard | Driver | Start in video (s) | Lap (s) | Visible / slots | At least 10° |
| --- | --- | ---: | ---: | ---: | ---: |
| [Barcelona 2025](https://www.formula1.com/en/video/onboard-oscar-piastris-2025-pirelli-pole-position-award-lap-at-the-spanish-grand-prix.1833652472965466207) | PIA | 2.0 | 71.546 | 525 / 716 | 272 |
| [Barcelona 2024](https://www.formula1.com/en/video/onboard-lando-norris-2024-pirelli-pole-position-award-lap-at-the-spanish-grand-prix.1802578408075358819) | NOR | 5.2 | 71.383 | 430 / 714 | 170 |
| [Hungaroring 2025](https://www.formula1.com/en/video/onboard-charles-leclerc-s-2025-pirelli-pole-position-award-lap-at-the-hungarian-grand-prix.1839361608146339201) | LEC | 5.8 | 75.372 | 283 / 754 | 120 |
| [Hungaroring 2024](https://www.formula1.com/en/video/onboard-lando-norris-s-2024-pirelli-pole-position-award-lap-at-the-hungarian-grand-prix.1805119721813511583) | NOR | 5.6 | 75.227 | 320 / 753 | 110 |
| [Imola 2025](https://www.formula1.com/en/video/onboard-oscar-piastri-s-2025-pirelli-pole-position-award-lap-at-the-emilia-romagna-grand-prix.1832390709404891664) | PIA | 3.8 | 74.670 | 393 / 747 | 150 |
| [Imola 2024](https://www.formula1.com/en/video/onboard-max-verstappen-s-2024-pirelli-pole-position-award-lap-at-the-emilia-romagna-grand-prix.1799408399436062405) | VER | 5.2 | 74.746 | 484 / 748 | 151 |
| [Madrid 2026](https://www.formula1.com/en/video/onboard-norris-2026-pirelli-pole-position-award-lap-at-the-spanish-grand-prix.1876144464772606408) | NOR | 2.2 | 91.824 | 559 / 919 | 290 |
| [Monaco 2025](https://www.formula1.com/en/video/onboard-lando-norris-2025-pirelli-pole-position-award-lap-at-the-monaco-grand-prix.1833024466180836753) | NOR | 2.0 | 69.954 | 353 / 700 | 155 |
| [Monaco 2024](https://www.formula1.com/en/video/onboard-charles-leclercs-2024-pirelli-pole-position-award-lap-at-the-monaco-grand-prix.1800043316490664475) | LEC | 5.2 | 70.270 | 300 / 703 | 146 |
| [Monza 2025](https://www.formula1.com/en/video/onboard-verstappen-s-record-breaking-2025-pirelli-pole-position-award-lap-at-monza.1842533699043908444) | VER | 4.8 | 78.792 | 473 / 788 | 89 |
| [Monza 2024](https://www.formula1.com/en/video/onboard-lando-norris-2024-pirelli-pole-position-award-lap-at-the-italian-grand-prix.1808919989852209304) | NOR | 5.2 | 79.327 | 472 / 794 | 56 |
| [Zandvoort 2025](https://www.formula1.com/en/video/onboard-oscar-piastri-s-2025-pirelli-pole-position-award-lap-at-the-dutch-grand-prix.1841895943599747694) | PIA | 5.8 | 68.662 | 369 / 687 | 208 |
| [Zandvoort 2024](https://www.formula1.com/en/video/onboard-lando-norris-s-2024-pirelli-pole-position-award-lap-at-the-dutch-grand-prix.1808283938804672784) | NOR | 5.9 | 69.673 | 299 / 697 | 136 |

## How a measurement is made

1. Crop the 168 × 116 cockpit region from the 640 × 360, 50 fps frame. The upper panel carries an orange centre stripe with white flanking marks on the later McLarens, a grey ridge with a central tab on the earlier McLarens, or a light wordmark on the Red Bull and Ferrari wheels. Reference frames were selected visually for an approximately level panel in different light. Taking the pixelwise median limits the influence of reflections. Each clip has its own approximate marker centre, projected radius and reference times.
2. Convert luminance with a square root to retain shadow detail. Unwrap a band around the apparent steering hub. Normalised template correlation searches this band for a rotation and a small radial displacement. A quadratic fit refines the maximum between pixels.
3. Use that match to look again at each half of the panel separately in a local tangent frame. The line between the matched patch centres gives the final angle after projecting back to image coordinates. This second pass can reject an apparent match to a glove, helmet, chassis or glare. Both passes use the same image and cannot independently establish absolute steering lock.
4. The complete strip must score at least 0.55 and beat any competing peak at least about 17° away by 0.08. Both patches must score at least 0.53. In each 13 × 13 pixel neighbourhood, the standard deviation must reach 6 grey levels on the original 8-bit scale. The radial shift is limited to 6 pixels. The two halves must agree within 7°. Searches at 71° and above in either direction are discarded. A retained frame must be part of three successive valid observations. Each step must be below 23° and their second difference below 16° in absolute value. Temporal checks only discard values. They never change an accepted angle.
5. Monaco in 2025 has a second template with two extra reference frames from the tunnel. The 2024 Hungaroring film has a second crop of the same broad grey ridge, with a slightly shifted centre and different patch width. Each template is screened independently. A second match can supply a direct measurement where the first was unreadable. If both pass and differ by more than 7°, the sample is discarded. Otherwise the first match takes priority.

### Broadcast roll at Zandvoort

The 2024 Dutch feed pans and rolls the onboard picture on the banking. The measurement there uses the car as the reference. Before searching for the steering panel, the extractor registers the fixed halo foot against its position at lap time zero. It scans a bank of rotated templates, then checks the car's fixed decals on either side to refine the alignment. The centre and at least one side must pass. Frames that fail this check are masked. Calibration uses no map, road banking value or vehicle telemetry.

The pair of oval decals provides a manual roll check. Their centres are approximately (44, 10) and (113, 6) in the original lap-zero crop. At 46.0 s the pair is near (31, 9) and (99, 15). At 62.0 s it is near (13, 7) and (78, 28). Relative to the first frame, their slopes imply about −8° and −21° of camera roll. Image registration found −9.1° and −22.5°. This comparison checks the reference frame alone. For this film only, the wheel coordinates in the table below refer to the aligned crop.

## Visual checks and limitations

On 66 selected frames where both readings were available, the median absolute difference was 2.4° and the largest was 8.2°. These checks cover both directions, small corrections, larger visible turns, changing exposure and partly hidden wheels. Frames were deliberately chosen for visual review. Both readings use the same footage. The differences cannot establish accuracy against a steering sensor. The largest discrepancy came at 67.0 s in Hungary 2024. The short segment tracked on a curved grey strip was steeper than the longer line picked by eye.

In the checks below, the manual angle uses two points on the same stripe, rim ridge or wordmark in an enlarged frame without the tracking overlay. Coordinates are original crop pixels, relative to (280, 226) in the full frame, with x increasing to the right and y down. The angle in degrees is `atan2(y₁ − y₂, x₂ − x₁)`. The one decimal place records the calculation from the selected pixels. Moving an endpoint a couple of pixels can change it by several degrees. An em dash means no manual line was recorded. A masked reading can occur even when a manual line is visible, since the algorithm also tests neighbouring frames and alternative matches.

<details>
<summary>Frame checks by lap clock and crop pixels</summary>

| Onboard | Lap (s) | Left to right | Manual | Extracted |
| --- | ---: | --- | ---: | ---: |
| Barcelona 2025 | 4.0 | (63, 56) → (108, 56) | +0.0° | +0° |
| Barcelona 2025 | 12.0 | (45, 74) → (75, 40) | +48.6° | +51° |
| Barcelona 2025 | 18.0 | (80, 51) → (125, 72) | -25.0° | -22° |
| Barcelona 2025 | 32.0 | (40, 72) → (87, 50) | +25.1° | +29° |
| Barcelona 2025 | 38.0 | (43, 82) → (62, 52) | +57.7° | +64° |
| Barcelona 2025 | 60.0 | — | — | masked |
| Barcelona 2024 | 4.0 | (60, 53) → (125, 53) | +0.0° | +0° |
| Barcelona 2024 | 12.0 | (54, 72) → (104, 35) | +36.5° | +39° |
| Barcelona 2024 | 14.0 | (85, 36) → (130, 66) | -33.7° | -34° |
| Barcelona 2024 | 18.0 | (70, 41) → (126, 63) | -21.4° | -20° |
| Barcelona 2024 | 28.0 | (48, 60) → (123, 49) | +8.3° | +8° |
| Barcelona 2024 | 30.0 | — | — | masked |
| Hungaroring 2025 | 0.0 | (62, 14) → (101, 15) | -1.5° | +0° |
| Hungaroring 2025 | 14.0 | (72, 11) → (109, 18) | -10.7° | -10° |
| Hungaroring 2025 | 16.5 | (44, 27) → (77, 11) | +25.9° | masked |
| Hungaroring 2025 | 17.2 | (33, 43) → (57, 15) | +49.4° | +49° |
| Hungaroring 2025 | 20.1 | (34, 38) → (61, 13) | +42.8° | +41° |
| Hungaroring 2025 | 45.0 | — | — | masked |
| Hungaroring 2025 | 47.5 | (77, 10) → (110, 22) | -20.0° | -18° |
| Hungaroring 2025 | 49.5 | (42, 28) → (75, 12) | +25.9° | masked |
| Hungaroring 2025 | 50.2 | (47, 22) → (84, 11) | +16.6° | +18° |
| Hungaroring 2024 | 10.8 | (68, 41) → (124, 63) | -21.4° | -19° |
| Hungaroring 2024 | 21.7 | (81, 29) → (126, 69) | -41.6° | -43° |
| Hungaroring 2024 | 22.9 | (72, 39) → (130, 69) | -27.3° | masked |
| Hungaroring 2024 | 40.6 | (33, 70) → (102, 41) | +22.8° | +25° |
| Hungaroring 2024 | 46.7 | (68, 37) → (115, 60) | -26.1° | masked |
| Hungaroring 2024 | 48.1 | (32, 63) → (110, 46) | +12.3° | +14° |
| Hungaroring 2024 | 48.5 | (35, 65) → (101, 42) | +19.2° | +23° |
| Hungaroring 2024 | 49.0 | (42, 70) → (96, 39) | +29.9° | +37° |
| Hungaroring 2024 | 60.0 | (53, 49) → (121, 65) | -13.2° | -17° |
| Hungaroring 2024 | 67.0 | (44, 60) → (116, 41) | +14.8° | +23° |
| Imola 2025 | 12.6 | (68, 31) → (123, 74) | -38.0° | -41° |
| Imola 2025 | 21.7 | (84, 36) → (121, 75) | -46.5° | -50° |
| Imola 2025 | 24.9 | (43, 62) → (100, 48) | +13.8° | +18° |
| Imola 2025 | 28.1 | (33, 80) → (80, 43) | +38.2° | masked |
| Imola 2025 | 50.8 | (46, 52) → (112, 55) | -2.6° | +0° |
| Imola 2025 | 64.9 | (41, 84) → (66, 39) | +60.9° | +68° |
| Imola 2024 | 12.2 | (91, 43) → (136, 75) | -35.4° | -41° |
| Imola 2024 | 24.9 | (46, 79) → (82, 49) | +39.8° | +39° |
| Imola 2024 | 36.5 | (38, 97) → (56, 61) | +63.4° | +68° |
| Imola 2024 | 62.3 | (88, 51) → (130, 64) | -17.2° | -18° |
| Madrid 2026 | 6.4 | (45, 59) → (64, 23) | +62.2° | masked |
| Madrid 2026 | 16.3 | (47, 30) → (117, 32) | -1.6° | masked |
| Madrid 2026 | 29.5 | (65, 25) → (121, 40) | -15.0° | -17° |
| Madrid 2026 | 39.3 | (37, 63) → (88, 19) | +40.8° | masked |
| Madrid 2026 | 43.8 | (87, 23) → (130, 62) | -42.2° | -44° |
| Madrid 2026 | 61.2 | (45, 41) → (109, 25) | +14.0° | +14° |
| Monaco 2025 | 3.3 | — | — | masked |
| Monaco 2025 | 16.6 | (79, 52) → (130, 72) | -21.4° | -21° |
| Monaco 2025 | 22.6 | (30, 79) → (87, 46) | +30.1° | +33° |
| Monaco 2025 | 25.0 | — | — | masked |
| Monaco 2025 | 32.9 | (77, 42) → (125, 71) | -31.1° | -34° |
| Monaco 2025 | 35.8 | (59, 55) → (122, 62) | -6.3° | -4° |
| Monaco 2025 | 38.4 | (70, 50) → (127, 68) | -17.5° | -14° |
| Monaco 2025 | 39.7 | (57, 51) → (121, 55) | -3.6° | -2° |
| Monaco 2025 | 42.8 | (33, 82) → (83, 44) | +37.2° | +44° |
| Monaco 2025 | 45.3 | (44, 80) → (99, 47) | +31.0° | +35° |
| Monaco 2024 | 13.2 | (28, 69) → (74, 21) | +46.2° | +50° |
| Monaco 2024 | 23.4 | (46, 42) → (103, 31) | +10.9° | +13° |
| Monaco 2024 | 25.0 | — | — | masked |
| Monaco 2024 | 38.0 | (79, 27) → (130, 47) | -21.4° | -19° |
| Monaco 2024 | 48.4 | (38, 36) → (118, 33) | +2.1° | +3° |
| Monaco 2024 | 59.8 | (86, 26) → (132, 54) | -31.3° | -30° |
| Monaco 2024 | 64.1 | — | — | masked |
| Monza 2025 | 15.0 | (67, 36) → (113, 36) | +0.0° | +1° |
| Monza 2025 | 21.4 | (86, 32) → (128, 46) | -18.4° | -18° |
| Monza 2025 | 22.0 | (84, 33) → (125, 45) | -16.3° | masked |
| Monza 2025 | 26.1 | (68, 35) → (115, 37) | -2.4° | -2° |
| Monza 2025 | 29.0 | (41, 58) → (75, 36) | +32.9° | +35° |
| Monza 2025 | 55.0 | — | — | masked |
| Monza 2025 | 73.7 | — | — | masked |
| Monza 2024 | 29.4 | (31, 61) → (75, 25) | +39.3° | masked |
| Monza 2024 | 36.7 | (73, 33) → (119, 79) | -45.0° | -48° |
| Monza 2024 | 55.2 | (15, 55) → (93, 28) | +19.1° | +17° |
| Monza 2024 | 58.6 | (24, 56) → (82, 29) | +25.0° | +22° |
| Zandvoort 2025 | 6.9 | (86, 37) → (125, 80) | -47.8° | -51° |
| Zandvoort 2025 | 12.5 | (33, 80) → (88, 45) | +32.5° | +36° |
| Zandvoort 2025 | 14.0 | — | — | masked |
| Zandvoort 2025 | 22.9 | (67, 51) → (125, 69) | -17.2° | -16° |
| Zandvoort 2025 | 41.4 | (36, 95) → (66, 40) | +61.4° | +67° |
| Zandvoort 2024 | 9.1 | (42, 66) → (123, 43) | +15.9° | +14° |
| Zandvoort 2024 | 22.7 | (67, 41) → (136, 65) | -19.2° | -24° |
| Zandvoort 2024 | 46.4 | (48, 57) → (126, 47) | +7.3° | +4° |
| Zandvoort 2024 | 55.2 | (42, 72) → (112, 39) | +25.2° | +24° |
| Zandvoort 2024 | 58.9 | (86, 35) → (132, 71) | -38.0° | -41° |
| Zandvoort 2024 | 62.0 | (69, 45) → (133, 60) | -13.2° | -18° |

</details>

Visual checks covered the largest absolute reading in each group of up to ten consecutive observations. Neighbouring frames were inspected for ambiguous matches. In Monaco 2024 at 63.5–65.2 s and Zandvoort 2025 at 12.9–15.0 s, a crossing glove obscures the panel. The extractor explicitly masks these intervals. Six otherwise accepted readings were removed. No angle was added by inspection.

At Monaco in 2025, the driver rotates the panel out of view at the hairpin. The 25.0 s frame is masked. At Monza in 2025 the lettering in shadow at 73.7 s is too faint for a reliable reading. The largest gaps often coincide with high lock, crossed gloves, helmet occlusion or abrupt lighting changes. A null sample means the wheel could not be read reliably. Keep it as a gap. The visible sample is biased towards smaller turns, and its extrema cannot establish the driver's maximum lock. Perspective, lens distortion, camera movement, the choice of neutral exposure and broadcast compression can all shift apparent angles. The observations give no direct measurement of steering rack position, tyre angle or steering torque. At the Hungaroring in 2025, Leclerc’s helmet hides a large share of the wheel. At Monza in 2024, for instance, only ten measurements reach +10° while 46 reach −10° or lower. Avoid treating gaps as centred steering. The analysis reads no road geometry, vehicle telemetry, racing line or steering model.

## Reproduction

Use locally supplied silent copies of the specified broadcasts in their original framing and time base. Keep separate guide and comparison directories, each containing files named by layout, such as `imola-gp.mp4`. Run the [extractor](../../tools/season26/wheels_europe.py) with Python 3.10 or later, NumPy and OpenCV with FFmpeg support from the repository root.

```sh
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 nice -n 12 python tools/season26/wheels_europe.py \
  --guides /path/to/guides --comparisons /path/to/checks --out /tmp/wheels-europe.json
```

Add `--check` to compare against the given output without changing it. The recorded run used Python 3.12.14, NumPy 2.3.5 and OpenCV 5.1.0. The extractor needs no network access. Changes to the camera feed, edit, frame rate, resolution or crop require a new visual calibration.
