# Studying a circuit in the opposite direction

**Transfer the road geometry and the reason for a technique; rebuild the approach speed, braking, apex choice, and exit plan.** A reverse lap visits the same physical bends in the opposite order, but acceleration and braking capabilities are unequal. A fast forward lap therefore cannot simply be played backward to obtain a fast reverse lap. The explanations below are geometric and vehicle-dynamics inferences, supported by the linked coaching principles; they are not measured reverse-lap telemetry.

## What transfers, and what must be reconsidered

| Feature | What transfers | Reverse-direction inference |
|---|---|---|
| Radius and turn angle | The physical bend has the same range of radii and the same total change of heading. | A right becomes a left. Tightness encountered late becomes tightness encountered early, and vice versa. Reassess the order of speed constraints. |
| Width and surface | The same pavement exists at each physical location. | An old exit is now an entry. Kerb approach direction, runoff, sightlines, rubber, bumps, and the position needed for the next turn can differ in importance. |
| Cornering demand | For a given line on a flat surface, lateral acceleration is approximately `v²/R`. | A tight radius remains demanding. The achievable *local* speed is a useful starting hypothesis, but the quickest complete lap may choose a different line and speed. |
| Elevation | Hills, crests, and compressions stay in the same places. | An uphill approach becomes downhill. A crest remains a crest; it does not become a compression. Available braking, visibility, and the timing of weight changes need fresh assessment. |
| Banking or camber (倾角) | The road's physical cross-section stays fixed. | Supportive banking does not automatically become adverse camber. The inside of the geometric bend is the same side of the pavement, although left/right relative to the car reverses. |
| Braking and throttle | Smooth use of the available tire grip remains useful. | Entry speed, required exit speed, grade, and remaining steering demand determine new pedal timing. Old brake markers and throttle traces are not transferable targets. |

The grip principle behind the last two rows is that tires share their force capacity between braking, cornering, and acceleration. That supports smoothly releasing brake pressure as cornering demand rises and adding power as the exit allows steering to unwind. It does not prescribe an identical pedal trace for every car or turn. See Scott Mansell's primary coaching explanations of the [traction circle (摩擦圆)](https://driver61.com/uni/grip/) and [trail braking (循迹刹车)](https://driver61.com/uni/trail-braking/).

## Start with what follows the corner

**Source-based inference:** after reversing the route, identify the corner that now feeds each long straight, then work backward through its preceding sequence. A slightly slower setup corner can be worthwhile if it opens the final exit. Conversely, a full-width exit can hurt when the next corner arrives immediately. The goal is elapsed time through the connected section, not the highest speed at every individual apex (弯心). This applies the corner-sequence reasoning in [Different Corners, Different Techniques](https://driver61.com/uni/different-corner-technique/).

A late apex (晚弯心) is a hypothesis to test, not a universal instruction. Opening a slow corner's exit can improve acceleration down a following straight; an excessively late apex can also reduce minimum speed, tighten the line, and lose time. A fast flowing corner often rewards momentum and a large radius. These competing effects are discussed in [The Racing Line](https://driver61.com/uni/racing-line/). In this app, compare the resulting downstream speed and section time rather than assuming that either apex direction is always better.

| Corner or connection | Useful starting experiment after reversal |
|---|---|
| Fast bend (高速弯) | Establish a smooth, stable arc and locate the next braking constraint. A formerly accelerating sweep may now deliver the car into a tight bend at much greater speed. |
| Medium-speed bend (中速弯) | Compare a flowing arc with a modest entry or exit compromise. The next bend often determines which trade is worthwhile. |
| Slow bend or hairpin (低速弯／发卡弯) | Compare a rounded path with more rotation before strong acceleration. Check traction and the distance available for any improved exit to pay back. |
| 45°, 90°, or 180° turn | Treat the angle as a description of heading change. Radius, length, width, and the adjoining road determine speed and technique. A broad 180° sweep can be faster than a very tight 45° bend. |
| S-bend (S 弯) | Reverse the order of the left/right transitions and reconsider which bend sets up the valuable exit. Avoid using the first exit in a way that blocks the second entry. |
| Opening-radius bend | It becomes a tightening-radius bend when traversed backward. Plan speed for the tighter part before arriving there with excessive steering and braking demand. |

These are geometry-based applications of the preceding sources. They describe experiments and priorities, not guaranteed faster lines or exact brake distances.

## Indianapolis: the physical corner keeps its ID

The app deliberately preserves physical corner labels when direction changes. The first corner encountered in reverse may therefore be called T16, T13, or T14. Renumbering it T1 would make comparison with the source map confusing.

| Reference layout | Forward priority | Reverse priority inferred from the same map |
|---|---|---|
| Sport / motorcycle, 2008–13 | T15 sets up T16, which exits onto the main straight. | T16 becomes the braking corner after the straight; T15 follows immediately. At the other end, T2 sets up the T1 exit onto the main straight. |
| Sport / motorcycle, 2008–13 | T8 sets up T9 for the Hulman straight. | T11 sets up T10 for the reversed Hulman straight. T9 becomes the braking entry into the T9–6 sequence. |
| GP reference, 2008–13 | T6 sets up T7 for the Hulman straight. | T9 sets up T8 for the reversed straight. The final oval T13 becomes an early high-speed approach to the outer-to-infield sequence. |
| SCCA Runoffs | T6 sets up T6a for the Hulman straight. T13 and T14 feed the main straight. | T8 sets up T7 for the reversed Hulman straight. The main straight now feeds T14 and the much tighter T13 immediately afterward. |

These roles are inferred from the route geometry and sequence. Route evidence is linked in each dataset. The [IMS motorcycle course announcement](https://au.motorsport.com/motogp/news/new-ims-motorcycle-circuit-for-2008-race/2204428/) documents the original 16-turn ordering; the later [IMS 2010 preview](https://www.indianapolismotorspeedway.com/news-multimedia/news/2010/08/27/motogp-preview-red-bull-indianapolis-gp) supplies the finished 4.218 km length. The [FIA circuit catalog](https://www.fia.com/sites/default/files/l10_04_circuits_2015.pdf) supplies the post-2008 GP reference length of 4.078 km. The [2017 SCCA regulations](https://cdn.connectsites.net/user_files/scca/downloads/000/022/226/2017_SCCA_Runoffs_Supps_v082817.pdf?1505508073=) specify the 2.592-mile clockwise Runoffs configuration.

## A repeatable study exercise

1. Match the map topology to the game, including the southern Snake Pit or full oval turn and the central loops. Length alone does not identify an Indianapolis layout.
2. Select the direction and vehicle, and keep a baseline. Mark the final corner before each meaningful acceleration run.
3. Change one feature: apex timing, entry width, exit width, or one linked pair. Compare the whole section through the next braking zone.
4. Inspect why time changed: entry loss, minimum-speed loss, earlier acceleration, shorter distance, or a cleaner transition. A faster exit is valuable only when the total downstream time improves.
5. Try the same experiment with a different car profile. The useful trade can change with grip, power, drive layout, and speed-dependent aerodynamic grip.

The app's traces are model outputs. Geometry is reconstructed, width is assumed, and elevation and banking are not supplied. It cannot validate exact GRID throttle percentages, brake markers, kerb use, or real-world corner speeds. The original 2000–2007 F1 course is also not the same as the included post-2008 GP reference: its two southern hairpins were replaced by the later esses. The purpose is to make competing lines and their consequences concrete enough to compare and then test in the simulator.
