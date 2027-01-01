# Asian Grand Prix venues

The seven [scene definitions](../../tools/circuits/asia26.py) use metres along the forward lap. Zero is the finish timing line. The starting grid can be several hundred metres farther on. Each venue record contains map registration points, the numbered corners and hands, signed banking, the full road width, Chinese and English labels, timing stations and links to the underlying publications. Positive banking lowers the left edge.

The FIA timing maps establish the sequence of turns, sector changes, speed checks and the position of the finish line. The grid offsets follow the official race distances or published measurements. A fit to the route constrains the position of the timing line and apex markers. The course maps are schematic in places. For Bahrain and Jeddah the sector boundaries are estimates from the intermediate marks. At Singapore and Lusail, the split positions use the mapped markers and qualifying telemetry as described below. The remaining courses use the published cumulative sector distances. DRS windows describe the earlier regulations, including an estimated lift or braking point at the far end. Windows that cross zero wrap through the finish. Travel distances follow the forward direction of the route.

The views cited below are public Formula 1 onboard recordings. Times refer to the **running lap clock** in the picture and are approximate. They were used to inspect approach angles, corner sequencing, sightlines, color and depth cues. They do not supply measured kerb widths, survey-grade terrain, GPS racing lines or steering angles. Width and crossfall between published constraints, architecture, planting and paint are reconstructed estimates. The models and paint patterns are authored geometry. No broadcast frames, audio or sponsor artwork are distributed.

The [independent check laps](../../data-sources/season26/validation-asia.json) use separate dry qualifying recordings from 2023 at Sakhir, Jeddah and Baku and 2024 at Shanghai, Suzuka, Singapore and Lusail. Each half-second observation describes the car’s visible position across the road. The 125 timed landmarks register the film to that driver’s speed integral. Broad, fast bends have fewer clear visual cues than a tight kerbed corner. Singapore’s T6 and Jeddah’s T25–26 are especially sensitive to where the observer places the apex.

## Night races

Sakhir, Jeddah, Singapore and Lusail share the [floodlight bake](../../tools/circuits/sun.py) with Las Vegas. The offline pass projects light pools from the modelled luminaires into the ground lighting atlas. A steep directional source represents the dominant bank of lights on moving cars. One depth-tested [lens batch](../../src/three/floodlights.ts) per circuit keeps occlusion by bridges, walls and the cockpit. The sky, glazing and reflections use the corresponding night profile. Photometric intensity, pole spacing and architectural windows are visual approximations.

## Timing references

| Venue record | Lap (m) | S1 end (m) | S2 end (m) | Speed trap (m) | Grid after finish (m) | DRS windows (m) |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| [Shanghai](../../data-sources/season26/shanghai-gp.json) | 5451 | 1430 | 2999 | 4556 | 190 | 4056–4650, 5288–438 |
| [Suzuka](../../data-sources/season26/suzuka-gp.json) | 5807 | 2184 | 4710 | 5109 | 300 | 5704–621 |
| [Sakhir](../../data-sources/season26/bahrain-gp.json) | 5412 | 1798 | 4004 | 564 | 246 | 996–1413, 2810–3370, 5304–592 |
| [Jeddah](../../data-sources/season26/jeddah-gp.json) | 6174 | 2108 | 4162 | 5347 | 250 | 3662–4240, 4728–5445, 5892–369 |
| [Baku](../../data-sources/season26/baku-gp.json) | 6003 | 2033 | 4058 | 5293 | 104 | 730–1382, 5430–176 |
| [Singapore](../../data-sources/season26/singapore-gp.json) | 4927 | 1639 | 3453 | 266 | 137 | 1048–1656, 3169–3472, 3732–4232, 4862–295 |
| [Lusail](../../data-sources/season26/lusail-gp.json) | 5419 | 2095 | 3685 | 515 | 272 | 5372–617 |

The table gives the timing positions used by the model. The printed cumulative distances are 1,639 and 3,421 m at Singapore and 2,073 and 3,667 m at Lusail. The selected positions follow the marks on the plan and the speed integral at each split.

## Local corner and street names

The [additional labels](../../data-sources/season26/places-asia.json) retain the FIA turn numbers as keys. At street circuits they identify the road the car turns onto or a landmark beside it. They help locate the section on the map. The English names and Chinese translations carry no claim of formal corner naming rights.

- **Shanghai** uses the local name Honghe Bend (红河弯) at T1. The [2005 naming report](https://sports.sina.com.cn/s/2005-08-19/0226641081s.shtml) records its origin. [The Paper](https://www.thepaper.cn/newsDetail_forward_1659564) also uses the name for the T1–3 spiral.
- **Suzuka** adds 110R after the crossing and before the hairpin. The [operator’s course drawing](https://wwwf1.suzukacircuit.jp/course_s/pdf/suzuka_courseguide.pdf#page=1) identifies the 110 m radius, and the [spectator map](https://www.suzukacircuit.jp/f1/ticket/images/seat/pdf/vip-suite.pdf#page=1) uses 110R.
- **Baku** follows the [promoter’s numbered street map](https://cdn.bakucitycircuit.com/uploads/faq/RTOP-2024-Traffic-Scheme-8.1.6-ENG.pdf#page=1) and the [traffic police road sequence](https://en.apa.az/social/xeber_baku___s_central_streets_to_reopen_for_ful_-261900) at T1–7, T12 and T15. The promoter places [Azneft Square at T16](https://www.bakucitycircuit.com/news/5). The [event guide](https://cdn.bakucitycircuit.com/docs/Event-guide-2024-EN.pdf#page=6) marks Qız Qalası beside the coastal kink at T18. The Chinese name for the [Maiden Tower](https://whc.unesco.org/zh/list/958) follows UNESCO.
- **Singapore** uses the [circuit park map](https://storage.singaporegp.sg/web/2025/circuit-park-map/circuit-park-map.pdf?v=3) and the promoter’s guides to the [Republic Boulevard kink at T4](https://singaporegp.sg/en/tickets/general-tickets/grandstands/republic-grandstand/), [Stamford at T8](https://singaporegp.sg/en/tickets/listing/3-day-grandstands/stamford-grandstand/) and [Fullerton Road at T11](https://singaporegp.sg/en/news/2015/enhancements-to-marina-bay-street-circuit/). Local Chinese spelling follows Lianhe Zaobao’s reports on [Republic Boulevard](https://www.zaobao.com.sg/news/singapore/story20171109-809469) and [race-week road closures](https://www.zaobao.com.sg/realtime/singapore/story20250925-7570334).
- **Sakhir** already includes Michael Schumacher at T1, the circuit’s sole named corner according to [Formula 1](https://www.formula1.com/en/latest/article/need-to-know-the-most-important-facts-stats-and-trivia-ahead-of-the-2025-bahrain-grand-prix.2UBRH78pLhBrYbZoChAvHZ). The operator and FIA materials below for **Jeddah** and **Lusail** support numbered turns. The existing descriptions identify Jeddah’s banked hairpin and Lusail’s triple right.

## Shanghai International Circuit

[FIA timing map](https://www.fia.com/sites/default/files/decision-document/2024%20Chinese%20Grand%20Prix%20-%20Event%20Notes%20-%20Circuit%20Map%2C%20Pit%20Lane%20Drawing%20and%20Red%20Zone.pdf#page=2) · [2026 timing map](https://www.fia.com/system/files/decision-document/2026_chinese_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_battery_containment_area_and_red_zone.pdf#page=2) · [Oscar Piastri pole lap, 2025](https://www.formula1.com/en/video/onboard-oscar-piastri-s-2025-pirelli-pole-position-award-lap-at-the-chinese-grand-prix.1827285376761285983)

Piastri exits onto the straight with the pits to his right and the covered main stand opposite. The two elevated galleries at the ends of the complex have glass strips and a bowed silver soffit. On the back straight the round canopies over the hairpin stands face each other across the road. See the [architect’s project](https://tilke.de/projects/shanghai-international-circuit/) and the [Shanghai visitor guide](https://www.meet-in-shanghai.net/en/tourist-attraction/shanghai-international-circuit-525491/).

The decreasing-radius first spiral and accelerating T12–13 have different cross-sections. Check the red and white kerbs and blue or green trim around T6 and T9 (about 28 and 44 seconds), then the violet infield sweep at T13 (about 60 seconds). The latter is a set of adjacent strips in the surface so the paint does not fight with a second pavement mesh.

## Suzuka Circuit

[FIA timing map](https://www.fia.com/system/files/decision-document/2025_japanese_grand_prix_-_event_notes_-_circuit_map_pit_lane_quarantine_and_red_zone.pdf#page=2) · [2026 timing map](https://www.fia.com/system/files/decision-document/2026_japanese_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_battery_containment_area_and_red_zone.pdf#page=2) · [Max Verstappen pole lap, 2025](https://www.formula1.com/en/video/onboard-max-verstappen-s-2025-pirelli-pole-position-award-lap-at-the-japanese-grand-prix.1828550306282072893)

The grass in the spring qualifying lap is straw-colored. Narrow green paint borders the red and white kerbs. Degner 2 opens onto a short straight below the back straight near 34 seconds. Gravel traps ring the Esses, Degners and Spoon, while the chicane approach near 76 seconds has a broader paved escape.

The [operator’s course guide](https://www.suzukacircuit.jp/eng/course_s/) identifies the four-wheel course. The two levels of the figure eight use separate road clearances. The wheel is positioned on the park side of the chicane using the [park attraction location](https://mapcarta.com/W184107083). The [operator’s wheel page](https://www.suzukacircuit.jp/eng/park/attraction/circuit-wheel/) gives a highest point of about 50 m above ground.

The [2024 check lap](https://www.formula1.com/en/video/onboard-max-verstappen-s-2024-pirelli-pole-position-award-lap-at-the-japanese-grand-prix.1795576994761470754) retains the lane samples through the finish. The final right sweeps past an inside kerb around 83.5 seconds and then the pit divider. The two cues are too far apart to identify a single T18 apex reliably. Only T1–17 serve as timing landmarks for this lap.

## Bahrain International Circuit

[FIA timing map](https://www.fia.com/system/files/decision-document/2025_bahrain_grand_prix_-_event_notes_-_circuit_map_v4.pdf#page=2) · [Oscar Piastri pole lap, 2025](https://www.formula1.com/en/video/onboard-oscar-piastri-s-2025-pirelli-pole-position-award-lap-at-the-bahrain-grand-prix.1829228203777849884)

Look right under braking for T1. The circular VIP tower sits between the first complex and the inner roads. The [official media kit](https://api.fia.com/sites/default/files/f1_gulf_air_bahrain_grand_prix_2025_media_kit_09042025_final.pdf#page=10) gives eight storeys. [Lighting project photographs](https://ptarmiganintegration.com/sakhir-tower/) show the horizontal rings and [the mapped site](https://mapcarta.com/W187123438) constrains its position. At 46.5–47.0 seconds on Piastri’s qualifying lap the tower appears beyond T10. The scene uses the blue-violet lighting visible in that shot.

Piastri’s lap shows pale escape roads, a narrow blue keyline outside the red and white kerbs at the final turn around 85 seconds, and green grass only beside the main stand. The desert course uses red, white and blue fan patterns at the principal heavy braking zones. Canopies use masts and sloping fabric panels.

Five inside kerbs have a striped marker visible in the [2025 qualifying onboard](https://www.formula1.com/en/video/onboard-oscar-piastri-s-2025-pirelli-pole-position-award-lap-at-the-bahrain-grand-prix.1829228203777849884). Each modelled post stands about 0.84 m above the banked shoulder, with its centre 0.18 m beyond the kerb. The clock readings identify the reference views. The distances in the final column are estimates in the [scene model](../../tools/circuits/asia26.py), measured along the lap from the finish line.

| Turn | Lap clock (s) | Inside paving | Modelled opening in the barrier and fence |
| --- | ---: | --- | --- |
| T1 | 9.6 | Dark | Right, 684–804 m |
| T4 | 23.1 | Pale | The barrier continues behind the marker |
| T8 | 36.5 | Pale | Right, 2,196–2,364 m |
| T10 | 47.0 | Pale | Left, 2,640–2,820 m |
| T14 | 82.0 | Dark | Right, 4,872–4,992 m |

The floodlight rows use a nominal spacing of 49 m, with the right row staggered by about 25 m. The [road builder](../../tools/circuits/road.py) and the lighting pass use the same openings so that no infield mast stands beside these exposed apexes. Lights on the opposite side continue through each bend. The paving replaces part of the verge within the existing shoulder width.

## Jeddah Corniche Circuit

[FIA timing map](https://www.fia.com/system/files/decision-document/2025_saudi_arabian_grand_prix_-_event_notes_-_circuit_map_pit_lane_and_quarantine_zone.pdf#page=2) · [Max Verstappen pole lap, 2025](https://www.formula1.com/en/video/onboard-max-verstappen-s-2025-pirelli-pole-position-award-lap-at-the-saudi-arabian-grand-prix.1829859753951338681)

At T13 around 36 seconds the inside wall nearly touches the green and white kerb. The blue outside escape opens up on entry and collapses back into a narrow fenced chute. The flowing first sector and return through T22–27 use different wall-color bands. The blue-green water, marina, setback minaret and dome suggest the Red Sea side of the course. See the [mosque location](https://mapcarta.com/N539501874) and [Saudi Press Agency photographs](https://spa.gov.sa/en/N2276744).

The [pit-building announcement](https://www.formula1.com/en/latest/article/revealed-new-images-of-state-of-the-art-saudi-arabian-pit-and-team-building.3XR9bIkbSNnUljmD176uzD) describes 280 m and four storeys. The car travels north with the garages on its left. The T13 apex uses approximately 12° of banking, following the [circuit operator](https://jeddahcircuit.com/en) and [McLaren’s guide](https://www.mclaren.com/racing/formula-1/2021/saudi-arabian-grand-prix/jeddah-track-guide/). [Honda’s figure](https://global.honda/en/F1/circuit/jeddah-corniche-circuit/) of 12 percent grade would imply about 6.84°. The model estimates the transitions into and out of the bank.

## Baku City Circuit

[FIA timing map](https://www.fia.com/system/files/decision-document/2025_baku_event_-_circuit_map_-_baku_2025.pdf#page=2) · [2026 timing map](https://www.fia.com/system/files/decision-document/2026_azerbaijan_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2) · [Charles Leclerc pole lap, 2024](https://www.formula1.com/en/video/onboard-charles-leclerc-s-2024-pirelli-pole-position-award-lap-at-the-2024-azerbaijan-grand-prix.1810182716363051836)

The [promoter](https://www.bakucitycircuit.com/news/seven-reasons-why-Formula-1-fans-love-Baku) gives 7.6 m at the old city pinch. Watch the brief sequence around 53–58 seconds. The T8 entrance appears almost blind, then the wall closely follows the climb. The model traces the rampart to the left of T8–11, opposite warm stone façades. The curved towers on the higher ground reference [HOK’s design](https://www.hok.com/projects/view/baku-flame-towers/).

At 45–53 seconds on Leclerc’s lap clock, the car moves from bright sun into shade before T7. A short red and white kerb meets the left wall on exit. The approach to T8 has pale barrier panels, vertical distance boards and a taller screen facing the car. Between 2,450 and 2,780 m the reconstruction uses shop awnings, stone façades and groups of trees around these sight lines. The precomputed ground lighting includes shadows from the buildings. Heights, canopy spacing and the position of the shadow edge are approximate.

At 70.8–71.6 seconds a red and white post stands on a temporary green island at T15. The [aerial photo](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/19/197790/334715) shows the junction outside race week. The FIA drawings constrain the turn, while the footage shows the green paint, the setback to the wall and the double white lines on exit. The post follows the left kerb at the modelled apex near 3,768 m. Its precise location and the island width remain estimates. The [adjacent roofline](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/19/197790/334716) and accounts of the [Philharmonic Hall’s auditorium](https://www.azer.com/aiweb/categories/magazine/64_folder/64_articles/OilBarons/64.philharmonic.html) inform the domed building on the inside of the turn. The two [turrets](https://www.visions.az/en/news/50/5b8d48f4/) frame the auditorium.

The two legs of [Neftchilar Avenue](https://www.fia.com/sites/default/files/media_kit_-_azgp_2026_0.pdf#page=32) run in opposite directions beside the same narrow median. On the raw plan the road envelopes overlapped when given full nominal widths. The reconstruction separates the centrelines and reduces the width of each road near the middle of the shared section. Both have restricted left shoulders. Toward the flag the water lies to the right. The 104 m grid offset inferred from the 2025 race distance differs from the 111 m figure in the [2026 competition visa](https://www.fia.com/system/files/decision-document/2026_azerbaijan_grand_prix_-_competition_visa_v2.pdf#page=4).

## Marina Bay Street Circuit

[FIA timing map](https://www.fia.com/system/files/decision-document/2025_singapore_grand_prix_-_event_notes_-_circuit_map_pit_lane_emergency_exits_map_and_quarantine_zone.pdf#page=4) · [2026 timing map](https://www.fia.com/system/files/decision-document/2026_singapore_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_and_emergency_exits_map.pdf#page=2) · [George Russell pole lap, 2025](https://www.formula1.com/en/video/onboard-george-russell-s-2025-pirelli-pole-position-award-lap-at-the-singapore-grand-prix.1845063891397614814)

The [2025 circuit park map](https://storage.singaporegp.sg/web/2025/circuit-park-map/circuit-park-map.pdf?v=3) places the Padang, Anderson Bridge, Esplanade and Flyer around the modern 19-turn lap. Watch the tight left and white ribs around 52–54 seconds. The [National Library Board](https://www.nlb.gov.sg/main/article-detail?cmsuuid=13e377d8-020f-4eb6-935b-e9ee85ccdfc4) describes three steel arches and fluted piers. The model includes the adjacent span across the fence.

The [2015 realignment](https://singaporegp.sg/en/news/2015/enhancements-to-marina-bay-street-circuit/) puts the car on the left carriageway. The spare deck and the third truss are on the driver's right. Through the right-hand truss, the [Fullerton Hotel](https://www.fullertonhotels.com/the-fullerton-heritage-singapore/about-us) stands behind the T13 seating. Its five-sided plan, two-storey [Doric colonnade](https://wonderwall.sg/places/national-monuments-of-singapore-former-fullerton-building), [glazed courtyard and warm night lighting](https://nowboarding.changiairport.com/explore-singapore/Architecture-in-singapore-to-see-in-the-day-and-at-night.html) are simplified. The bridge and fence obscure much of the lower façade from the driver’s seat. The upper floors are easier to see from the chase camera.

The post-2023 straight runs along the former Float section, followed by the T16–17 change of direction and the fast finish. The [Flyer operator](https://www.singaporeflyer.com/en/history-and-milestones) gives a 150 m diameter and a 165 m total height. [Its 28 capsules](https://www.singaporeflyer.com/en/fun-facts) remain upright around the rim. Further south, a long observation deck joins the three [waterfront hotel towers](https://www.marinabaysands.com/content/dam/singapore/marinabaysands/master/main/home/company-information/media-centre/factsheets/amenities/marina-bay-sands-hotel.pdf).

## Lusail International Circuit

The [2025 FIA venue map, page 12](https://www.fia.com/sites/default/files/media_kit_-_2025_qatar_grand_prix.pdf#page=12) places Premiere Hospitality on the right on the approach to T1. The [circuit operator](https://hospitality.lcsc.qa/en/previews/146-54608packages) describes the terrace. From 5.4 to 7.2 s of the qualifying onboard, the lit roof sweeps overhead to the right of the floodlight line. The model centres the building at 654 m, about 44 m right of the centreline, with rounded ends, a warm soffit, dark glazing and an abstract screen. The dimensions, finishes and lighting are visual estimates.

[FIA timing map](https://www.fia.com/system/files/decision-document/2025_qatar_grand_prix_-_event_notes_-_circuit_map._pit_lane_drawing_emergency_exits_map_ers_battery_containment_area_red_zones_map.pdf#page=2) · [2026 timing map](https://www.fia.com/system/files/decision-document/2026_qatar_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_and_red_zone.pdf#page=2) · [Oscar Piastri pole lap, 2025](https://www.formula1.com/en/video/onboard-oscar-piastri-s-2025-pirelli-pole-position-award-lap-at-the-qatar-grand-prix.1850161800763982018)

[The operator](https://www.lcsc.qa/circuit-and-venue-hire) describes a nominal 12 m-wide road. The F1 configuration uses 5,419 m. [The architect’s account of the pit building](https://tilke.de/projects/lusail-race-track-qatar/) specifies a 402 m façade, 50 garages and race control at its southern end. These set the spacing of the repeated doors and the position of the glazed tower.

The qualifying lap shows strong blue and rose bands under the main grandstand, orange inside the early turns, purple and cyan in the middle sequence and warmer colors late in the lap. Compare around 26, 34, 40 and 62 seconds. Maroon and white kerbs separate the road from the patterned runoff. The geometry uses contiguous painted wedges so the effect survives grazing angles and low camera positions.
