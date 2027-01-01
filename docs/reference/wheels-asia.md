# Steering visible in the Asian and Middle Eastern onboard films

These observations measure rotation in the camera image. They cannot recover steering rack position, steering ratio or tyre slip. Positive rotation is counterclockwise as seen by the driver. The numbers are rounded to tenths of a degree to retain the measured shape of a trace. Visual endpoint checks differ by several degrees. Foreshortening, vibration and glare can introduce larger errors.

## Source and clock

Each film is identified by the layout, driver, year and official onboard URL in [the guide manifest](../../data-sources/season26/reference.json) or [the independent comparison manifest](../../data-sources/season26/validation-asia.json). Use the exact public edit, video-only 640 × 360 at 50 fps. Source footage and frame crops stay local. Starting at the clip offset in [the guide clock list](../../data-sources/season26/lanes.json) or the independent manifest, one of every five source frames is tested up to the recorded finish time. Index *i* means 0.1 × *i* seconds from the lap start. Only the source clock and lap duration are used. Position registration is a separate step.

## Measurements

* For the 2025 McLaren, the extractor tracks the red and amber badge on the wheel. Its signed colour gradient distinguishes the discs from the driver's orange glove trim. The fitted movement of the badge locates its image-plane pivot. The polar angle of its centroid must agree with the principal axis of the elongated badge within 9° and pass shape and radius checks. The neutral orientation comes from the median nearly horizontal badge. Two colour thresholds cover bright and shadowed exposures. Each fit must pass the checks independently. Disagreement greater than 5° rejects both. The marker can disappear entirely behind the helmet or turn into a white band under glare.
* Pale lettering and highlights on the upper panel move with the wheel in the other films. A median of near-level reference frames from the same film defines a template. The polar search locates the panel and rejects weak, competing or partial matches. A separate brightness-ridge fit in the original image gives its apparent signed tilt. Both halves must contribute and the fit must agree with the polar location. Each film has its own projection and level reference. In both Baku films the Ferrari panel switches between pale letters on dark paint and a bright reflection. The 2024 McLaren in Singapore has a bare upper edge with varying illumination. These films each use two templates for the different exposures. Both estimates must agree within 5° where they overlap. For example, the two Baku 2023 templates agreed within 2.7° on all 710 overlapping frames. The brighter template added 16 visually checked observations.
* In the Singapore 2024 film the upper edge is often too dark to measure. A second check requires a plainly visible red group and blue group in the correct order along a single row of shift lights. The slope of that row gives a separate estimate, with level references at 60.0 and 70.0 s. All 16 extra samples were visually checked, including the exit from a right turn at 18.4–18.6 s and the opposite tilt at 86.9–87.1 s. The 14 samples visible by both methods agree within 4.2°.
* Every accepted sample belongs to a run of at least three directly measured frames with adjacent changes of at most 14° per 0.1 s. A null represents a missing observation. No interpolation or substitution from a map, speed channel, corner direction or simulation is used. Fast transitions and high lock are underrepresented, so coverage is selective and extrema do not establish an actual steering limit.

## Checks on the source images

The following spot checks use elapsed lap time. They include both directions of rotation and examples of unreadable frames. The visual checks establish sign and scale only. The counts use the exported, rounded values. The 2024 Singapore film shows particularly few turns clearly. Its small number of moderate tilts is useful for spot comparisons only.

| Film | Clip offset | Visible frames | ≥ +10° | ≤ −10° | Left example | Right example | Masked example |
| --- | ---: | ---: | ---: | ---: | --- | --- | --- |
| Shanghai 2025 PIA | 2.0 s | 491 / 907 | 117 | 71 | 16.5 s, +55.8° | 31.0 s, -11.1° | 3.0 s. Badge washed out in the opening glare. |
| Shanghai 2024 VER | 6.1 s | 570 / 937 | 126 | 76 | 18.5 s, +44.5° | 64.9 s, -38.9° | 12.5 s. Glove covers the wordmark during high lock. |
| Suzuka 2025 VER | 2.0 s | 611 / 870 | 169 | 159 | 14.5 s, +54.2° | 33.5 s, -31.5° | 34.5 s. White glove and sleeve cover the panel. |
| Suzuka 2024 VER | 4.5 s | 635 / 882 | 192 | 162 | 19.7 s, +34.8° | 35.6 s, -34.8° | 23.0 s. The panel turns nearly edge-on. |
| Bahrain 2025 PIA | 2.0 s | 632 / 899 | 101 | 95 | 31.8 s, +34.6° | 64.5 s, -24.0° | 9.0 s. Wheel edge nearly vertical and badge indistinct. |
| Bahrain 2023 VER | 5.2 s | 614 / 898 | 118 | 75 | 12.5 s, +29.7° | 15.0 s, -25.6° | 9.0 s. Near-vertical rim hidden by the left glove. |
| Jeddah 2025 VER | 3.0 s | 631 / 873 | 146 | 113 | 37.2 s, +69.3° | 64.6 s, -34.2° | 8.0 s. Upper rim disappears behind the glove. |
| Jeddah 2023 PER | 5.2 s | 658 / 883 | 171 | 120 | 36.8 s, +69.5° | 46.5 s, -50.3° | 7.0 s. Glove and sleeve hide the strip. |
| Baku 2024 LEC | 3.5 s | 469 / 1014 | 71 | 25 | 25.5 s, +35.3° | 86.8 s, -21.4° | 48.0 s. Red glove crosses the camera view. |
| Baku 2023 LEC | 5.2 s | 752 / 1003 | 128 | 44 | 5.0 s, +52.7° | 28.8 s, -31.3° | 4.0 s. Panel disappears behind the raised glove. |
| Singapore 2025 RUS | 2.0 s | 494 / 892 | 81 | 27 | 52.6 s, +35.9° | 15.7 s, -13.9° | 56.4 s. Darkening hides the lettering. Excluded 56.3–56.5 s on review. |
| Singapore 2024 NOR | 1.6 s | 367 / 896 | 29 | 27 | 40.7 s, +24.0° | 65.9 s, -24.2° | 9.0 s. Glove blocks the panel. Few high-angle frames survive. |
| Lusail 2025 PIA | 2.0 s | 444 / 794 | 97 | 50 | 67.2 s, +35.0° | 44.6 s, -34.5° | 9.0 s. Logo turns edge-on behind the glove. |
| Lusail 2024 VER | 5.2 s | 457 / 806 | 127 | 57 | 16.7 s, +24.1° | 19.4 s, -24.0° | 15.0 s. Glove occludes the upper panel. |
| **Total** | | **7825 / 12554** | **1673** | **1101** | | | |

As a separate scale check, I read approximate endpoints off enlarged strips with pixel ticks. Coordinates below use the original frame's upper-left origin. For left and right endpoints *A*, *B*, the raw tilt is atan2(*Ay* − *By*, *Bx* − *Ax*). The output includes the small film-specific neutral correction. Across the 30 selected examples the median absolute difference from the unrounded endpoint slope is 1.4°, with a 90th percentile of 4.1° and maximum of 5.9°. This comparison checks scale and sign only. It cannot establish uncertainty for frames outside this sample. Pixel quantization and the choice of the endpoints of a curved strip both affect the comparison.

| Film | Lap second | Left and right endpoints, px | Raw visual tilt | Output |
| --- | ---: | --- | ---: | ---: |
| Shanghai 2025 | 16.5 | (329, 292) to (341, 275) | +55° | +55.8° |
| Shanghai 2025 | 31.0 | (378, 262) to (400, 268) | −15° | −11.1° |
| Suzuka 2025 | 14.5 | (320, 293) to (347, 259) | +52° | +54.2° |
| Suzuka 2025 | 33.5 | (377, 258) to (413, 280) | −31° | −31.5° |
| Jeddah 2025 | 37.2 | (316, 311) to (331, 274) | +68° | +69.3° |
| Singapore 2025 | 15.7 | (354, 253) to (386, 263) | −17° | −13.9° |
| Singapore 2025 | 52.6 | (321, 272) to (348, 252) | +37° | +35.9° |
| Baku 2024 | 25.5 | (306, 289) to (351, 258) | +35° | +35.3° |
| Baku 2024 | 86.8 | (354, 252) to (405, 272) | −21° | −21.4° |
| Shanghai 2024 | 36.7 | (311, 332) to (346, 305) | +38° | +35.2° |
| Shanghai 2024 | 64.9 | (365, 301) to (405, 327) | −33° | −38.9° |
| Suzuka 2024 | 19.7 | (311, 331) to (353, 303) | +34° | +34.8° |
| Suzuka 2024 | 35.6 | (371, 304) to (408, 327) | −32° | −34.8° |
| Lusail 2025 | 44.6 | (383, 285) to (399, 298) | −39° | −34.5° |
| Lusail 2025 | 67.2 | (330, 296) to (346, 283) | +39° | +35.0° |
| Bahrain 2025 | 31.8 | (330, 294) to (347, 282) | +35° | +34.6° |
| Bahrain 2025 | 64.5 | (375, 283) to (395, 293) | −27° | −24.0° |
| Bahrain 2023 | 12.5 | (307, 328) to (350, 303) | +30° | +29.7° |
| Bahrain 2023 | 15.0 | (354, 302) to (396, 320) | −23° | −25.6° |
| Lusail 2024 | 16.7 | (332, 290) to (378, 270) | +23° | +24.1° |
| Lusail 2024 | 19.4 | (370, 269) to (412, 285) | −21° | −24.0° |
| Singapore 2024 | 40.7 | (315, 286) to (363, 268) | +21° | +24.0° |
| Singapore 2024 | 65.9 | (349, 256) to (396, 275) | −22° | −24.2° |
| Singapore 2024 | 18.4 | (389, 281) to (406, 298) | −45° | −43.7° |
| Singapore 2024 | 86.9 | (330, 293) to (355, 274) | +37° | +40.6° |
| Jeddah 2023 | 36.8 | (311, 353) to (325, 317) | +69° | +69.5° |
| Jeddah 2023 | 39.5 | (314, 333) to (352, 305) | +36° | +35.1° |
| Jeddah 2023 | 46.5 | (384, 304) to (412, 339) | −51° | −50.3° |
| Baku 2023 | 5.0 | (321, 322) to (354, 281) | +51° | +52.7° |
| Baku 2023 | 28.8 | (377, 277) to (418, 302) | −31° | −31.3° |

## Reproduce

Use legally supplied local copies of the referenced silent films. Place each guide at `guides/<layout>.mp4` and each companion at `comparisons/<layout>.mp4`, for example `guides/suzuka-gp.mp4`. The extractor reads the recorded lap durations from [clock-checks.csv](../pace/season26/clock-checks.csv). The measurements here use NumPy 2.3.5 and opencv-python-headless 5.1.0.95. A different bitrate, colour conversion or crop can change matches near threshold.

```sh
OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 nice -n 12 python tools/season26/wheels_asia.py \
  --guides guides --comparisons comparisons --check
```

Omit `--check` to regenerate [wheels-asia.json](../../data-sources/season26/wheels-asia.json). Each row in an angle array holds up to one second. The automatic tests and the additional reviewed exclusion in the dark section of Singapore are applied before export.
