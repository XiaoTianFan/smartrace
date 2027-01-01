# Steering wheel observations from six Grand Prix venues

[Wheel observations](../../data-sources/season26/wheels-americas.json) · [Extraction script](../../tools/season26/wheels_americas.py)

The 12 onboard films yield **5,834 visible steering observations** from 9,448 sample times (61.7%). Of those, 1,473 show at least 15° of lock. At high lock the upper rim often disappears behind a glove or the helmet. A blank during a hairpin means the angle was unavailable. Treating that blank as straight steering would bias a lap comparison.

## Reading the samples

Each record starts at lap time zero and samples at 10 Hz. Index `i` is `i / 10` seconds, with one row of ten values per second in the file. Positive angles turn left, counter-clockwise from the driver’s perspective. Angles are measured in the image plane and rounded to whole degrees and `null` marks a rejected sample.

The estimate describes how the **steering wheel** looks through a fixed camera. It cannot establish steering rack ratio, road wheel angle, steering torque, tyre slip or a driver’s intended input. Camera roll, perspective, suspension vibration and an imperfect neutral pose all affect the result. Use the observations for timing, direction and approximate amplitude. Compare drivers on overlapping visible sections only.

## Timing and coverage

The links lead to the official Formula 1 qualifying onboards. File offsets for the principal laps come from [lanes.json](../../data-sources/season26/lanes.json), paired with [reference.json](../../data-sources/season26/reference.json). The comparison films use their own [clocks and source records](../../data-sources/season26/validation-americas.json). Only clip identity and clock offsets enter the estimator from these files. Cockpit pixels determine the angles.

Offset is the video time of lap zero. Lap is the published qualifying time. The three pixel values locate the estimated wheel centre and radius of the visible marking in the 640 × 360 image, measured from its top left. A projected centre can fall below the crop or even outside the frame, as in Albert Park 2024. L and R count retained samples of at least 15° in each direction.

| Onboard | Offset (s) | Lap (s) | x, y, radius (px) | Retained / sampled | L / R |
|---|---:|---:|---:|---:|---:|
| [Albert Park 2025 NOR](https://www.formula1.com/en/video/onboard-lando-norriss-2025-pirelli-pole-position-award-lap-at-the-australian-grand-prix.1826649702587533090) | 2 | 75.096 | 361.0, 293.7, 40.9 | 553 / 751 | 68 / 59 |
| [Albert Park 2024 VER](https://www.formula1.com/en/video/onboard-max-verstappen-s-2024-pirelli-pole-position-award-lap-at-the-australian-grand-prix.1794303118160156643) | 4.46 | 75.915 | 362.0, 364.0, 53.0 | 458 / 760 | 35 / 88 |
| [Montréal 2025 RUS](https://www.formula1.com/en/video/onboard-george-russell-s-2025-pirelli-pole-position-award-lap-at-the-canadian-grand-prix.1834946961889790042) | 2 | 70.899 | 364.0, 305.0, 43.0 | 433 / 709 | 26 / 13 |
| [Montréal 2024 RUS](https://www.formula1.com/en/video/onboard-george-russell-s-2024-pirelli-pole-position-award-lap-at-the-canadian-grand-prix.1801335587599276006) | 5.2 | 72.000 | 359.0, 319.0, 47.0 | 520 / 720 | 70 / 32 |
| [Mexico City 2025 NOR](https://www.formula1.com/en/video/onboard-lando-norris-2025-pirelli-pole-position-award-lap-at-the-mexico-city-grand-prix.1846997038246834326) | 1.5 | 75.586 | 367.8, 319.5, 49.0 | 417 / 756 | 64 / 62 |
| [Mexico City 2024 SAI](https://www.formula1.com/en/video/onboard-carlos-sainz-s-2024-pirelli-pole-position-award-lap-at-the-mexico-city-grand-prix.1814020130056580482) | 5.08 | 75.946 | 378.0, 298.0, 44.0 | 431 / 760 | 54 / 32 |
| [Interlagos 2025 NOR](https://www.formula1.com/en/video/onboard-lando-norris-2025-pirelli-pole-position-award-lap-at-the-sao-paulo-grand-prix.1848256721005740277) | 1.1 | 69.511 | 363.5, 329.3, 43.2 | 523 / 696 | 199 / 47 |
| [Interlagos 2023 VER](https://www.formula1.com/en/video/onboard-max-verstappens-2023-pirelli-pole-position-award-lap-at-the-sao-paulo-grand-prix.1781574306193426768) | 5.28 | 70.727 | 358.0, 347.0, 45.0 | 418 / 708 | 138 / 47 |
| [Miami 2025 VER](https://www.formula1.com/en/video/onboard-max-verstappen-s-2025-pirelli-pole-position-award-lap-at-the-miami-grand-prix.1831141604199420201) | 3.8 | 86.204 | 372.0, 310.0, 46.0 | 583 / 863 | 94 / 68 |
| [Miami 2024 VER](https://www.formula1.com/en/video/onboard-max-verstappen-s-2024-pirelli-pole-position-award-lap-at-the-miami-grand-prix.1798161561192136861) | 5.2 | 87.241 | 368.0, 305.0, 46.0 | 527 / 873 | 40 / 79 |
| [Las Vegas 2024 RUS](https://www.formula1.com/en/video/onboard-george-russell-s-2024-pirelli-pole-position-award-lap-at-the-las-vegas-grand-prix.1816503828068903192) | 5.2 | 92.312 | 368.0, 326.0, 47.0 | 574 / 924 | 85 / 6 |
| [Las Vegas 2023 LEC](https://www.formula1.com/en/video/onboard-charles-leclercs-2023-pirelli-pole-position-award-lap-at-the-las-vegas-grand-prix.1782898749240982586) | 2.7 | 92.726 | 366.0, 308.0, 43.0 | 397 / 928 | 38 / 29 |

Clock checks used the graphic at the start and again at intervals through the lap. Some graphics roll the fractional digit ahead of the seconds. In Miami 2024 the display shows 9.9, briefly 9.0, then 10.0 over successive frames. A similar rollover is visible in Las Vegas 2024. Keeping the registered frame sequence avoids introducing a spurious one-second jump. The 0.1 s sampling interval and graphic latency limit timing accuracy.

## How a sample is accepted

The script reads the closest native video frame at 50 fps. It crops columns 279 through 445 and rows 208 through 348. Unwrapping a narrow arc around each wheel turns apparent rotation into a horizontal shift. The script checks a normalized correlation peak against alternative matches more than 13° away and discards radial offsets over 3 pixels.

* **Norris.** The orange steering mark has an elongated shape and a directional colour gradient. Its observed locations give a weighted circle fit, with oblique views helping constrain the radius. Candidates come from the mark’s position, a red-channel contrast pattern and the larger greyscale panel. At least two must agree within 3–4°. This rejects many similarly coloured controls and gloves.
* **Lettered wheel panels.** Russell, Verstappen, Sainz and Leclerc carry lettering above the screen. The script compares the upper rim and its fine print with median references from visually level frames. Both matches must clear their own confidence thresholds and agree within 3°. A separate line fit through bright lettering checks the original image near the proposed angle. It requires support on both sides, at least 19 contributing columns, a centre error below 4.5 pixels and a slope residual below 8.5°.
* **Leclerc at Las Vegas, 2023.** The bright red helmet frequently covers the right part of the lettering. A window centred 11° to the left captures the white emblem and adjacent letters. Taking the lower of the green and blue channels reduces red glare. The same correlation, slope and run-length tests apply. Where glare washes out individual letters, the script also measures the principal axis of the bright strip directly. The strip must cross both halves of the expected wheel position, span 32 pixels, and give slopes within 4.5° at two or more white thresholds. It must also pass the image-space line fit. The script rejects disagreements over 5° between the two estimates.
The tests share image features and therefore share some errors. The script drops both ends of a jump over 32° in 0.1 s, excludes near-identical successive cockpit images where the broadcast freezes, and keeps runs of three or more consecutive accepted measurements. The freeze check excludes the timing overlay. Both frames of a pair are masked when the mean change elsewhere in the cockpit crop is below one intensity level per channel. This also drops a few potentially valid still-wheel samples. The process preserves measured values and leaves every gap empty. For example, in Melbourne 2025 the visible wheel image barely changes from 5.0 to 5.3 s while the graphic continues to update. Those slots remain empty.

## Visual checks

The visual check used approximate endpoints picked by hand on the wheel stripe, panel edge or lettering at 72 selected times. The median absolute difference between the resulting image slope and the stored angle was **1.4°**. The 90th percentile was 3.6° and the largest gap was 10.5°. The checks cover both directions and a range of apparent locks. They use the same compressed views, so these figures measure agreement with a visual reading. They do not establish accuracy against a steering sensor.

Each entry gives lap time in seconds, then the hand-read slope and the stored angle in degrees. The last column gives a separately checked time where the wheel was masked. Positive slopes rise to the right in the image. One Melbourne 2024 example at 6.3 s was visible but fell in a short run immediately after a freeze.

| Lap | Near level | Left | Right | Additional checks | Masked (s) |
|---|---|---|---|---|---:|
| Albert Park 2025 NOR | 0 · −1.0 / −1 | 18.1 · +65.2 / +60 | 3.7 · −39.3 / −33 | 17.5 · +57.3 / +51<br>22.5 · −37.6 / −38 | 4.5 |
| Albert Park 2024 VER | 2 · 0.0 / −2 | 67.1 · +45.0 / +42 | 27.4 · −40.5 / −40 | 31.7 · −31.0 / −30<br>36 · −15.6 / −17<br>44.9 · +41.0 / +39 | 6.3, 16 |
| Montréal 2025 RUS | 1.8 · −3.3 / −1 | 16 · +32.7 / +34 | 18.5 · −29.1 / −27 | 2.9 · +32.2 / +33<br>42.6 · +9.5 / +12 | 4 |
| Montréal 2024 RUS | 60 · +1.4 / +2 | 37.7 · +30.5 / +33 | 13.1 · −38.9 / −32 | 16 · +21.3 / +23<br>19.9 · −28.0 / −23 | 46 |
| Mexico City 2025 NOR | 8 · −0.6 / −1 | 44.3 · +50.9 / +49 | 13.5 · −41.7 / −36 | 46.8 · +34.5 / +36 | 32 |
| Mexico City 2024 SAI | 4 · 0.0 / +2 | 48.3 · +32.6 / +31 | 13.4 · −32.5 / −35 | 45 · +17.8 / +19<br>51.3 · −31.5 / −31 | 38 |
| Interlagos 2025 NOR | 0 · +2.0 / +1 | 4.4 · +54.5 / +44 | 34.3 · −38.5 / −36 | 8.4 · −31.3 / −35<br>21.7 · +47.1 / +50 | 40 |
| Interlagos 2023 VER | 0 · 0.0 / 0 | 50.4 · +39.8 / +38 | 32 · −47.0 / −50 | 10.4 · +39.4 / +38<br>33.1 · −29.2 / −30<br>44 · −17.8 / −19<br>58 · +28.1 / +27 | 35 |
| Miami 2025 VER | 2 · +1.1 / 0 | 22.2 · +45.0 / +42 | 4.5 · −39.8 / −39 | 8.8 · +44.1 / +41<br>12 · −26.6 / −26<br>18 · +35.8 / +33<br>80.6 · +29.4 / +28 | 48 |
| Miami 2024 VER | 2 · 0.0 / −1 | 21.1 · +40.3 / +38 | 10.8 · −38.3 / −38 | 13.4 · −18.9 / −20<br>17.1 · +40.2 / +40<br>18.6 · −36.6 / −39<br>81.6 · +31.9 / +30 | 46 |
| Las Vegas 2024 RUS | 18 · 0.0 / +1 | 7.4 · +37.2 / +38 | 24.4 · −32.3 / −33 | 28.3 · +18.9 / +19<br>47 · −22.4 / −21 | 10 |
| Las Vegas 2023 LEC | 63.2 · +1.8 / +2 | 54.2 · +39.7 / +38 | 12.5 · −29.9 / −31 | 7.2 · +27.4 / +27<br>24.8 · −16.2 / −19<br>36.8 · +36.7 / +39<br>46.7 · −24.6 / −28<br>52.4 · +25.8 / +27<br>52.6 · +37.3 / +37<br>54.4 · +33.2 / +32<br>77.6 · +23.3 / +22 | 36 |

For example, the straight edge at 18.0 s in Miami 2025 runs approximately from crop pixel (42, 80) to (78, 54). Its slope gives `atan2(80 − 54, 78 − 42)` or +35.8°, compared with +33° from the tracker. The largest hand-check difference came at Interlagos 2025, 4.4 s. The short saturated stripe from approximately (49, 99) to (59, 85) gave +54.5°, while the wider lip from (35, 111) to (89, 60) gave +43.4° and the stored estimate was +44°. A few pixels can change the apparent slope of a short feature substantially.

Rapid changes were checked against adjacent images. In Albert Park 2024 at 17.4, 17.5 and 17.6 s, the printed line visibly rolls from a descending to an ascending slope. The three values are −28°, −4° and +28°. The low number of stronger right turns in Las Vegas 2024 also reflects the driver’s glove covering the wheel. Do not interpret that asymmetry as a full-lap steering preference.

## Reproduction

Use local copies of the linked video-only clips at their original timing, 640 × 360 at 50 fps, with names such as `miami-gp.mp4`. The two folders distinguish the principal lap from the comparison at each venue. The script was tested with OpenCV 5.1.0 and NumPy 2.3.5. A different edit, resolution or transcode can change the image matches. The repository contains numerical measurements and source links only.

```sh
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 nice -n 12 python tools/season26/wheels_americas.py \
  --guides /path/to/guides --comparisons /path/to/comparisons --check
```
