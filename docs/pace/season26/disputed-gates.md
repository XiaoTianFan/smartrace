# Where did the cars cross the sector lines?

At four tracks the cumulative distances printed on the 2026 FIA maps disagree with the mapped bars or the qualifying feeds. We checked all 93 selected dry Q3 laps for these venues across 2023–26. The links in the table point to the 2026 captions. We tested those distances on the earlier layouts as hypotheses and kept the [annual results](disputed-gates.csv) separate.

The table pools all four seasons for the lateral fit. Distances are metres from the control line. Errors are mean absolute differences from the recorded split, in seconds, for the same laps at both locations.

| 2026 FIA plan | Split | Laps used | Printed | Model | Estimated median | Printed error | Model error |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Miami][mia] | S1 | 21/23 | 1866 | 1823 | 1824.7 | 0.640 | 0.042 |
| [Miami][mia] | S2 | 19/23 | 3596 | 3720 | 3722.3 | 3.480 | 0.051 |
| [Lusail][qat] | S1 | 21/24 | 2073 | 2095 | 2094.8 | 0.350 | 0.035 |
| [Lusail][qat] | S2 | 22/24 | 3667 | 3685 | 3685.6 | 0.230 | 0.029 |
| [Singapore][sin] | S2 | 21/24 | 3421 | 3453 | 3453.4 | 0.401 | 0.027 |
| [Zandvoort][ned] | S1 | 22/22 | 1483 | 1481 | 1482.5 | 0.044 | 0.046 |

**Miami S2** merits a third check. The [2025 plan][mia25] draws S2 and DRS detection together. Its [bar projects to 3689.2 m](gate-audit.csv). At 3690 m the mean timing error is 0.565 s. The two fits place the median at 3717.8 and 3722.3 m. We use 3720 m as an estimate. In Verstappen’s [2025 onboard][ver25], the stripe after T16 passes at about 64.4 s and the finish at 89.9 s. Subtracting his 24.879 s final sector places the split roughly 0.6 s after the stripe. His [2024 onboard][ver24] shows a similar difference at 66.8 and 92.4 s with a 24.875 s final sector. Camera timing and the broadcast location feed cannot establish the physical sensor location to the metre.

**Zandvoort S1** remains unresolved. The fits disagree on which location is closer, so we kept the existing estimate. A second check against intermediate speeds also gives mixed results at Singapore and Lusail. A near-constant speed offers little discrimination between nearby positions.

## Reproduce the checks

Run `python tools/season26/disputed_gates.py "${CALENDAR_CACHE:-qa/calendar}/raw"` after exporting the roads and [sensors](sensors.csv). The [script](../../../tools/season26/disputed_gates.py) uses the [OpenF1](https://openf1.org/docs/) position and car feeds. It masks the interval spanning all alternatives plus 180 m on each side, fits the remaining positions to the road using the speed integral and repeats the fit with lateral residuals. Only the two observed control crossings and lap duration anchor the position clock. The measured intermediate times and speeds enter after fitting. A separate delay estimate compares distances between successive positions to the integral of car speed.

The [lap audit](disputed-gates-laps.csv) includes rejected observations. We require forward crossings, less than 0.85 s between bracketing positions, lateral distance under 24 m and a 95th percentile fit residual under 20 m. Each candidate at a split uses the same laps. Positive errors mean a later crossing or a higher reconstructed speed. The same observations informed the choice of gates, so these results quantify agreement with the source data.

[mia]: https://www.fia.com/system/files/decision-document/2026_miami_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2
[qat]: https://www.fia.com/system/files/decision-document/2026_qatar_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2
[sin]: https://www.fia.com/system/files/decision-document/2026_singapore_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_and_emergency_exits_map.pdf#page=2
[ned]: https://www.fia.com/system/files/decision-document/2026_dutch_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_and_emergency_exits_map.pdf#page=2
[mia25]: https://www.fia.com/system/files/decision-document/2025_miami_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_zone_emergency_exits_and_red_zones_.pdf#page=2
[ver25]: https://www.formula1.com/en/video/onboard-max-verstappen-s-2025-pirelli-pole-position-award-lap-at-the-miami-grand-prix.1831141604199420201
[ver24]: https://www.formula1.com/en/video/onboard-max-verstappen-s-2024-pirelli-pole-position-award-lap-at-the-miami-grand-prix.1798161561192136861
