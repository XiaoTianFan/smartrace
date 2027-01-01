# Vehicle calibration and racing lines

[Inspect Yas Marina Turn 6](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&at=2395&panel=pace&turn=T6&year=2024&channel=wheel) · [Illustrated study (PDF)](../../public/optimization/SmartRace-Physics-and-Racing-Lines.pdf) · [Search method](../optimization/README.md) · [Current setup results](../optimization/benchmark-summary.md) · [Source list](sources.json) · [Reproduce the study](#reproduction)

**Looking for the new circuits?** The [Grand Prix study](season26/README.md) covers 20 additional layouts with 120 new setups. [Compare times](season26/results.md) or [browse the 3D reconstructions](../circuit-index.md). The original 17-layout study below describes the physics and core line search shared by both releases.

A dry qualifying lap is the reference here. The Formula default represents a low-fuel 2023–25 ground-effect car, GT represents a front-engine GT3 under balance-of-performance rules, and Cup represents a fifth-generation front-drive Clio Cup. All three use running mass with driver and power at the wheels. The controls allow other combinations.

## Why Yas Marina was slow

The previous Formula car had 330 kW at the wheels and a speed limit of 310 km/h. Its actual peak was 276.9 km/h. At that speed the engine was already close to balancing road losses. The former curve at T6 also forced the car through a minimum of 32.8 km/h. Both the car and its path mattered.

To separate the effects, [the controlled comparison](ablation.csv) fixes the new physical trajectory and solves speed again for each car. [The script](../../scripts/pace-ablation.ts) checks that the travelled distance stays constant to within a micrometre.

| Formula case at Yas, forward | Lap, s | Peak, km/h |
| --- | ---: | ---: |
| [Published replay, e31305b](https://github.com/XiaoTianFan/smartrace/tree/e31305b) with its original road, car and line | 108.676 | 276.9 |
| Previous car on today's chosen line | 102.270 | 276.7 |
| Same, increasing only the limiter to 360 km/h | 102.270 | 276.7 |
| Same, also increasing wheel power to 630 kW | 95.488 | 342.3 |
| All new vehicle values, wing fixed closed | 83.251 | 297.6 |
| New default with straight-line deployment | 82.064 | 330.6 |

The previous release row is a historical observation. The subsequent rows all use the new dynamics. The power-only experiment leaves unrealistically low drag and the old cornering limits in place. The new car's neutral parameter fit takes 92.470 s. A minimum-curvature solution on the same road takes 84.322 s. The selected line takes 82.064 s and the fastest separately validated trial takes 82.022 s. The quicker trial is available under **Try fastest line**.

![Speed, geometric turning estimate, throttle and brake switch over the full Yas Marina lap](yas-lap.png)

### How much did the limiter matter?

[All 442 controlled runs](ablation.csv) use each layout in both directions. Each group of four or five trials uses the current line, footprint allowance, bank and grade. Only vehicle parameters change within a group. The width constraint and today's solver remain fixed even for the old car. The 34 entries per class include reverse and historic routes. These describe the simulator's range across layouts, not an independently sampled vehicle population.

| Class | Previous peak | Power and limiter only | Full new setup | Paired change, middle 50% | Median time saved |
| --- | ---: | ---: | ---: | ---: | ---: |
| Formula | 275.8 | 341.4 | 329.0 | +51.3 to +54.1 | 18.18 s |
| GT3 | 246.7 | 270.7 | 260.0 | +11.9 to +15.4 | 14.58 s |
| Cup | 197.4 | 208.2 | 204.3 | +6.7 to +7.8 | 7.90 s |

The first three columns of numbers are median peaks in km/h. Changes are computed within each pair first. Median gains in peak speed are 52.7, 13.8 and 7.2 km/h respectively. For the full model versus the power and limiter trial, 92 peaks are **lower** and all 102 laps are **quicker**.

* Changing the speed ceiling alone leaves all 34 Formula and 34 GT3 peaks and lap times unchanged at the reported precision. Only Cup at reverse Spa changes. The lower ceiling of 213 km/h reduces the old car's peak from 213.423 to 212.956 km/h and adds 0.001 s.
* For Formula, the separate closed-wing comparison changes the peak by a median 30.53 km/h and time by 0.994 s across the 32 routes with active windows. Neither direction of Brands Hatch has a window. The activation schedule is an estimate on routes without observations. `wingOpenS` counts time above half opening.
* The old Cup on the reverse Red Bull Ring line exposed incompatible pedal limits on a grade change around 3,059 m. Even 3,000 passes at 1 m spacing did not converge. At 0.5 m it converged in eight passes. The script repeats **every** variant for that group at 0.5 m. All other groups use 1 m. The controls, lateral offsets and path distance agree across the variants at each group's resolution. The [live solver](../../src/lib/solveStudy.ts) makes the same finer retry after an unconverged edit. The 102 production defaults all converge at the normal 1 m spacing.

### What to expect at the end of the straight

Each [FIA speed sheet](references.csv) gives one maximum **at a fixed trap per driver for the session**. A Q3 telemetry peak can occur anywhere on a single lap. A race maximum can include slipstream, different deployment, wind, fuel and other cars. The public data do not isolate the effects of each.

| Year | Qualifying trap median | Fastest at trap | Race trap median | Fastest at trap |
| --- | ---: | ---: | ---: | ---: |
| 2023 | 327.6 | [333.6](https://www.fia.com/sites/default/files/2023_23_uae_f1_q0_timing_qualifyingsessionmaximumspeeds_v01.pdf) | 330.75 | [335.9](https://www.fia.com/sites/default/files/2023_23_uae_f1_r0_timing_racemaximumspeeds_v01.pdf) |
| 2024 | 328.8 | [335.0](https://www.fia.com/sites/default/files/2024_24_uae_f1_q0_timing_qualifyingsessionmaximumspeeds_v01.pdf) | 326.55 | [341.1](https://www.fia.com/sites/default/files/2024_24_uae_f1_r0_timing_racemaximumspeeds_v01.pdf) |
| 2025 | 329.1 | [332.4](https://www.fia.com/sites/default/files/2025_24_uae_f1_q0_timing_qualifyingsessionmaximumspeeds_v01.pdf) | 334.75 | [345.4](https://www.fia.com/sites/default/files/2025_24_uae_f1_r0_timing_racemaximumspeeds_v01.pdf) |
| 2026 | 312.3 | [321.4](https://www.fia.com/sites/default/files/2026_23_uae_f1_q0_timing_qualifyingsessionmaximumspeeds_v01.pdf) | 325.05 | [340.5](https://www.fia.com/sites/default/files/2026_23_uae_f1_r0_timing_racemaximumspeeds_v01.pdf) |

Speeds are km/h. The sample covers 20 drivers per session through 2025 and 22 in 2026. A 340-plus race observation is plausible. Making 350 the target of an unassisted qualifying simulation would overshoot these observations.

The [18 leading Q3 laps in 2023–25](qualifying.csv) span 82.207–83.968 s. Their median is 82.894 s and their middle half is 82.666–83.549 s. Peak speed spans 324–331 km/h, median 328. The median minimum is 68 km/h. Full throttle accounts for 65.9% of lap time and braking 14.0%. The six 2026 laps have a median time of 84.162 s, peak of 326 km/h and full-throttle share of 62.2%. Changing the comparison year changes the reference curves, timing and onboard evidence. It leaves the simulated car and the searched path unchanged.

## Choosing representative cars

The [reference table](references.csv) reports minimum, quartiles, median and maximum. Rows describe specific sources and conditions. An interquartile range for two meetings does not describe every BoP package in the category. The [stock vehicle definitions](../../src/model/vehicles.ts) and [previous parameters](../../tests/fixtures/old-cars.json) give the exact values.

| Stock parameter | Formula · Aero | GT · RWD | Cup · FWD |
| --- | ---: | ---: | ---: |
| Running mass, kg | 805 | 1,430 | 1,130 |
| Effective wheel power, kW | 630 | 362 | 127 |
| Wheel power per tonne, kW/t | 783 | 253 | 112 |
| Width / wheelbase, m | 2.000 / 3.600 | 2.049 / 2.630 | 1.988 / 2.579 |
| Driven axle | Rear | Rear | Front |
| Drive force cap, kN | 13.4 | 11.7 | 7.5 |
| Base μ / load sensitivity | 1.90 / 0.155 | 1.54 / 0.105 | 1.25 / 0.105 |
| Wheel brake limit, m/s² | 36 | 23 | 16 |
| Closed-wing CdA / ClA, m² | 1.68 / 6.80 | 1.16 / 2.65 | 0.78 / 0.08 |
| Speed safety ceiling, km/h | 360 | 294 | 213 |

### Formula

* **Chassis and era.** [AMR23](https://www.astonmartinf1.com/en-GB/AMR23) and [W15](https://www.mercedesamgf1.com/cars/2024) list 798 kg. The [FIA 2025 minimum](https://www.fia.com/sites/default/files/documents/fia_2025_formula_1_technical_regulations_-_issue_03_-_2025-04-07.pdf) is 800 kg. I used that rule over the earlier 798 kg [launch listing](https://www.astonmartinf1.com/en-GB/AMR25) and allowed another 5 kg of running fuel. The earlier technical envelope supports the 2.0 m width and 3.6 m wheelbase. The wheelbase is a reference dimension, with differences between teams.
* **Power.** [Formula 1's power-unit explanation](https://www.formula1.com/en/latest/article/the-inside-scoop-on-the-2026-power-unit-regulations.68izKQ2tn1voQPWvgLVMXN) puts the older combustion unit around 550–560 kW with up to 120 kW of electrical assistance. The model's 630 kW is an effective wheel value, allowing for losses and deployment. It is available subject to traction, force and driver demand. It does not simulate state of charge.
* **Aero.** [Mercedes' explanation of downforce](https://www.mercedesamgf1.com/news/feature-downforce-in-formula-one-explained) gives an order-of-magnitude check. At 150 km/h the modeled closed-wing load is 0.92 car weights. At 300 it is 3.66. Opening the wing removes 31% of drag area and 30% of downforce area. The model has no independent wind-tunnel or tyre test data.
* **Different 2026 rules.** [Dimensions](https://www.astonmartinf1.com/en-GB/news/feature/a-simple-guide-to-f1-2026-jargon) move toward 1.90 m width and a 3.40 m wheelbase. [The power split](https://www.formula1.com/en/latest/article/2026-power-unit-regulations-explained.7IAt0auc32UkCEFE5ypkTB) is roughly 400 kW combustion and up to 350 kW electrical. The [technical rules, C4](https://www.fia.com/system/files/documents/fia_2026_f1_regulations_-_section_c_technical_-_iss_19_-_2026-06-25.pdf) specify 726 kg plus nominal tyre mass in qualifying and 724 kg plus nominal tyre mass in other sessions. The original public 768 kg target and published dry values use different conventions. Averaging these generations would obscure the very different energy and active-aero systems.

### GT3

* Two IMSA GTD tables, [VIR](https://www.imsa.com/wp-content/uploads/sites/32/2025/08/14/TB-IWSC-25-70-VIR-BoP-08142025.pdf) and the [Sebring test](https://www.imsa.com/wp-content/uploads/sites/32/2025/02/06/TB-IWSC-25-28-Sebring-Test-BoP-02062025.pdf), give 18 dry minima before driver. They span 1,315–1,383 kg, with quartiles 1,330.25 / 1,350.50 / 1,364.50 kg. About 80 kg for driver and a small fuel allowance yields 1,430 kg. A separate [2026 FIA GT World Cup table](https://www.fia.com/system/files/documents/2026-11-03_fia_bop_gt3_gtwc_v1.pdf) has a 1,315 kg median across eight cars. The rules and circuit matter.
* I checked that starting mass against [15 event bulletins](gt-mass.csv), covering 2024–26 IMSA and 2025 SRO racing. The median of the eight IMSA bulletin medians was again 1,350.5 kg. The seven SRO event medians centre on 1,315 kg. Combining the two series without considering the car would shift this reference below the AMG's usual minimum. The two series give **1,352 and 1,350 kg for the AMG itself**. Its original running mass estimate of 1,430 kg stays within the range. A different body and engine package can justify a lighter car.
* The [extraction](../../tools/pace/gt_mass.py) checks 75 IMSA and 64 SRO model rows. These include different evolutions, repeat makes, test sessions and rule years. Pooling gives quartiles of 1,328.5 / 1,352 / 1,364 kg and 1,305 / 1,320 / 1,335 kg respectively. The [2025 Spa entry bulletin](https://www.gt-world-challenge-europe.com/documents/notice/9533/485-685fba6a826879040ac4b5a6-28-06-2025-09-48.pdf) provides a separate check on the allowance. On all 71 entries, the driver pairing average and compensation ballast add up to 85 kg. Including that amount yields a 1,410 kg median and a 1,390–1,440 kg range, before a separate allowance for fuel. The 80 kg used here is an approximation for a generic car. It would be too low for that event's driver rule plus fuel.
* The [Mercedes-AMG reference](https://cdn.sanity.io/files/6qd6a25r/prod/e64bc3b65b061813a1b8754734dce54aa0a9ff63.pdf) supplies the 2,049 mm width and 2,630 mm wheelbase. Published [AMG](https://www.mercedes-amg.com/en/mercedes-amg-gt3), [Porsche](https://newsroom.porsche.com/en_US/2022/motorsport/porsche-911-gt3-r-generation-992-customer-racing-car-premiere-29222.html) and [Audi](https://www.audi-mediacenter.com/en/audi-r8-lms-gt3-2018-10323/download) engine outputs span 404–430 kW. The median 416 kW times an assumed 0.87 net factor gives 362 kW. Actual air restrictors, boost maps, gear ratios and drive losses vary.
* The main 2025 Yas reference uses 69 classified GT3 best laps across four Gulf 12 Hours sessions. These are entries with repeated cars and mixed driver classifications. In [the same-lap checks](production-sectors.csv), the 28 P entries have a median 112.966 s and the 24 AMG entries 113.540 s. The overall median is 113.944 s, with a 258.4 km/h median reported top speed. The [Spa Superpole](https://www.gt-world-challenge-europe.com/results/2025/crowdstrike-24-hours-of-spa/super-pole) check instead uses 19 qualifying laps.

### Cup

* Minimum racing mass including driver is 1,110 kg in [2024](https://cliocup-bohemia.com/wp-content/uploads/2023/12/Technical-regulatons-Clio-Cup-V.pdf) and 1,130 kg in [2025](https://www.cliocup.fr/IMG/pdf/reg_tech_clio_cup_series_visa_ffsa_2025.pdf) and [2026](https://www.cliocupseries.com/download-c11-visaffsa-cliocuptechniqueseries2026_1773142918.pdf). I used the later requirement. The [Clio V Cup guide](https://www.projekt-renault.de/images/pdf/guidelines_clio_cup_2020_v4_eng_.pdf) gives the wheelbase and width including mirrors. Keeping that width makes the road limit conservative.
* The early guide lists about 180 bhp and 300 N·m. [Cup GB 2025](https://docs.msv.com/2025%20Clio%20Cup%20GB%20Brochure.pdf) and the [2026 order brochure](https://www.cliocup.fr/IMG/pdf/brochure_new_clio_cup_2026_en.pdf) give 200+ hp and 200+ bhp respectively. I used a nominal 200 bhp × 0.7457 kW/bhp × 85% or about 127 kW at the wheels. The 85% factor is an assumption. The 1,025 kg brochure weight and the 1,120 kg minimum in the British series describe different conditions. The later French rules set the running mass used here. The low-speed drive limit represents a force at the tyre, independent of a specific final-drive ratio.
* At Brands Hatch only the three [class 5 entries](https://www.tsl-timing.com/file/?f=MSVR/2024/242252qu1cgb.pdf) count. At [Silverstone](https://www.tsl-timing.com/file/?f=MSVR/2025/251451qu1cgb.pdf) five championship cars count under the [Cup V rules](https://docs.msv.com/Clio%20Cup%202025%20Sporting%20Technical%20Regulations%20-%20Issue%20ONE.pdf), excluding the guest car. The small fields make these useful cross-checks with wide uncertainty.

### Acquisition cost

The price examples below keep currency, vintage and basis separate. No purchase price or budget enters the lap solver.

| Class | Dated examples | Interpretation |
| --- | --- | --- |
| Formula | [Red Bull's earlier estimate](https://www.redbull.com/us-en/theredbulletin/what-does-a-formula-1-car-cost) was US$12–15 million. Its [2026 article](https://www.redbull.com/ca-en/what-does-a-formula-one-car-cost) suggests at least €15 million. | Estimates of a bespoke car. A [team spending cap](https://www.fia.com/system/files/documents/2025_fia_formula_1_financial_regulations_-_issue_25_-_2025-07-31.pdf) covers categories of annual expenditure. |
| GT3 | [2020 AMG Evo Sprint](https://www.24hseries.com/news/inside-the-2020-mercedes-amg-gt3-andlsquo-evo-stefan-wendl), €399,000. [2022 Porsche 911 GT3 R](https://newsroom.porsche.com/de/2022/motorsport/porsche-911-gt3-r-generation-992-kundensport-rennwagen-premiere-29197.html), €511,000. [2025 BMW M4 GT3 Evo](https://www.press.bmwgroup.com/usa/article/attachment/T0442653EN_US/616900), €578,000. | Customer-car examples before tax. The middle example is €511,000. The sample mixes models and years, with no adjustment for inflation, spares or options. |
| Cup V | [2020 launch price](https://www.cliocup.fr/IMG/pdf/guidelines_clio_cup_2020_v5.pdf), €37,900. [Cup GB 2025](https://docs.msv.com/2025%20Clio%20Cup%20GB%20Brochure.pdf), €48,000 plus VAT. [2026 assembled, ex works](https://www.cliocup.fr/IMG/pdf/brochure_new_clio_cup_2026_en.pdf), €48,990. | A one-make price history. Entry fees, consumables, transport and race support are additional. |

### Checking power, grip and drag together

[The wheel-power study](output-sweep.csv) holds each stock line fixed and repeats the full force and speed solve over nine GT3 and seven Cup layouts. The [script](../../scripts/pace-output.ts) checks the distances agree to 0.001 mm. It records errors against each event's fastest, lower-quartile and median time and speed at available timing points. Each layout carries one vote. These samples helped select the parameters. An idealized clean-lap optimizer often lands in the quicker part of a field.

At 127 kW the Cup lap differs from the fastest sampled time by 0.515 s on average. Raising grip from 1.25 to 1.30 and dropping drag area from 0.78 to 0.72 m² at that output makes the Cup 1.93 s faster than the fastest drivers on average. At 116 kW the latter combination gets to 0.45 s mean absolute error. A good time alone leaves several plausible choices. [The scenarios](scenario-summary.csv) also compare the GT at 350, 362 and 375 kW. The respective errors against the quickest laps are 1.15, 0.94 and 0.92 s. The speed errors at fixed points are 5.67, 7.45 and 9.21 km/h. The highest output comes closest on time and moves further from measured speeds.

For GT3 there are 35 usable event-year and speed-location combinations at 12 gates on five layouts. Each gate compares with the median observed speed in each year. Average first across years for that gate, then across gates on the layout, then across layouts. The 362 kW default is fast by 6.16 km/h on average in these samples. [Restricting the field](gt-models.csv) to 88 AMG driver sessions gives [34 combinations and an 8.26 km/h absolute error](gt-model-errors.csv), compared with 7.45 for the whole field. This is evidence of an unresolved model difference, even for the reference body type.

One possible explanation is speed-dependent power. The [2025 Spa LMGT3 rules](https://api.fia.com/sites/default/files/wec_2025_d23_lmgt3_bop_05052025.pdf#page=2) assign different adjustments above 200 km/h, ranging from reductions for Ford and Lexus to an 11.4% increase for the AMG. That formula cannot be assumed for other series. An [isolated test](bop-test.csv) transitioning from 350 to 365 kW over 190–200 km/h gives 1.01 s error against fastest laps and 6.79 km/h error at gates. It would still be fast in the high-speed sectors. The live car keeps a single effective power.

### Which settings travel well?

[The calibration study](../../tools/pace/calibrate.py) runs 1,440 full simulations. Each closed car has 64 scrambled Sobol samples over six parameters, 24 combinations of wheel power, drag and friction, a copy of the physical estimate and the stock car. The score measures relative time differences to both the quickest and lower-quartile laps in units of 1% and gate differences in units of 6 km/h. Each error x has a robust cost of 2 × (√(1 + x²) − 1). Time gets one vote on each layout, speeds get a further half vote where observed, and there is a small penalty for leaving the physical estimate. The penalty is 0.2 times the mean squared parameter change in units of half the search interval.

| Car and selection | Mean absolute error to fastest, s | To lower quartile, s | To median, s | Speed MAE, km/h |
| --- | ---: | ---: | ---: | ---: |
| GT3 · 362 kW default | 0.943 | 0.977 | 1.179 | 7.45 |
| GT3 · 348 kW field fit | 1.062 | 0.960 | 1.079 | 5.10 |
| GT3 · selected without each test layout | 1.113 | 1.046 | 1.165 | 5.51 |
| Cup · 127 kW default | 0.515 | 0.629 | 0.921 | 2.66 |
| Cup · 125 kW field fit | 0.561 | 0.566 | 0.712 | 2.47 |
| Cup · selected without each test layout | 0.622 | 0.644 | 0.790 | 2.51 |

The [all-layout fits](car-study.csv) are editable **Field fit** trials. GT3 uses 348 kW, 1.20 m² drag area and 1.56 friction. Cup uses 125 kW, 0.80 m² and 1.25. The [transfer rows](car-transfer.csv) select the parameters again with one layout omitted each time. The GT3 gate improvement survives that test, at some cost to the quickest-lap estimate. Only the Red Bull Ring supplied speed readings for Cup here. The default in each class retains the manufacturer's power estimate and better agreement with the fastest laps than either field fit. In **Vehicle configuration**, **Test on this line** evaluates a draft on the current candidate path. The comparison is rejected if the path changes or the speed solve fails.

[The wider sensitivity study](sensitivity.csv) perturbs one assumption at a time on each of the same paths, including the Formula circuits. These are physical scenarios. The range they span depends on the selected perturbations, so it is not a confidence interval on the optimum.


### How stable is the Formula choice?

The [Formula screen](formula-study.csv) evaluates 539 parameter sets at nine layouts, or 4,851 full-lap simulations. All are feasible. Each circuit retains the same physical route to isolate vehicle effects. The [sample plan](../../tools/pace/formula_study.py) perturbs wheel power, closed drag, downforce, the drag change when the wing opens, friction, load sensitivity, force and brake ceilings, and rear-axle grip utilization. Two scrambled Sobol samples cover a broad and a narrower range, plus 26 combinations of smaller changes in power, aero and tyre grip. The stock car is included.

Each driver contributes equally within a meeting and each meeting has equal weight. The [ranking](formula-transfer.csv) uses 30% absolute lap error in units of 1%, 40% speed error in units of 10 km/h, 15% throttle error in units of 6 points, and 15% brake disagreement in units of 5 points. It adds 0.12 times the mean squared change in units of each search half-range. The weighting is a modelling choice. Historical laps and 2026 are evaluated but excluded from vehicle selection.

| Selection tested on the five 2025 meetings | Mean absolute lap error, s | Speed, km/h | Throttle, percentage points | Brake disagreement, % |
| --- | ---: | ---: | ---: | ---: |
| 630 kW default | 0.826 | 9.181 | 5.871 | 5.132 |
| 638 kW chosen on the four earlier meetings | 1.082 | 9.259 | 6.042 | 4.929 |
| 622 kW chosen on all nine meetings | 0.812 | 8.944 | 6.079 | 5.108 |
| Refit while excluding the entire test layout | 1.076 | 9.516 | 5.987 | 5.109 |

Among the 54 best combinations on the nine meetings, [the middle 80%](formula-range.csv) span 616–642 kW, 1.62–1.74 m² closed drag and 6.50–7.14 m² downforce area. Medians are 628 kW, 1.68 m² and 6.80 m². These ranges describe plausible combinations **inside this screen**. They do not measure a fleet of actual cars or identify proprietary engine and tyre specs.

For Yas 2025, candidate 296 cuts mean lap error from 0.491 to 0.204 s and speed error from 6.135 to 5.863 km/h, at the cost of increasing throttle error by 0.39 percentage points. It used that meeting to fit the car. Its overall improvement did not carry into the exercise of excluding one whole layout at a time. That is why **2023–25 field fit · 622 kW** is a draft option and 630 kW remains the starting point. In the vehicle editor select **Reset to base** first to clear any earlier changes, then **Test on this line**. The app independently computes that lap and checks that the geometry stays within 1 mm of the original.

### Testing closed cars away from the calibration target

[The per-lap timing study](class-laps.csv) links sectors and speeds to 417 driver-session best laps. These include 226 GT3 entries at modern Yas in 2023–25, 30 each at Brands Hatch, Silverstone and Sepang, 51 at the 2026 Spa 12 Hours, 30 Cup laps at Spielberg and 20 Cup laps at Spa. Repeated drivers, cars and entries are possible. The 61 Pro-class entries at Yas form a subset of the 226. No session maximum from another lap fills a missing value. There are [75 event and measuring-point comparisons](class-gates.csv). The [earlier Yas series](gulf-archive.csv) adds 159 classified GT3 laps on the older course. The position of the first historic split is unknown.

* The British GT Q2 comparisons take the first ten GT3 cars in 2023–25 at Brands and 2024–26 at Silverstone. Silverstone uses four intervals and the National finish. The Brands Hatch diagram and distance table agree within 4 m. Silverstone's third split differs by about 58 m. The reported intervals take precedence over an illustration.
* The [Spa 12 Hours](https://smartrace.xiaotianfanx.com/?track=spa-francorchamps-gp&car=touringRWD&panel=pace&year=2026&session=2&timing=1) sample uses provisional qualifying records. Each of the three sessions contributes 17 GT3 entries matched by car, lap number and time. The speed at the end of the third interval is a finish reading. The main Spa reference uses the 2025 24 Hours Superpole. The Cup tests use dry Q1 and Q2 from 2025.
* [Sepang](sepang-gates.json) uses the 2024–26 GT World Challenge Asia Q2 sessions. The VMax sensor sits 363 m after the finish. In 2025 the model is 3.85 s quicker than the field median and 7.43 km/h faster at that sensor. [A hot-air scenario](sepang-weather.csv) uses 1.147 kg/m³, reduces the output of a naturally aspirated engine to 333 kW and scales low-speed drive force with it. This brings the differences to 2.43 s and 3.04 km/h. A further 3% reduction in grip brings the time difference to 1.26 s. These are separate sensitivity tests. The default has no circuit-specific adjustment.

**Other timing lines** illustrates an important ambiguity. In [Spielberg](https://smartrace.xiaotianfanx.com/?track=red-bull-ring-gp&car=momentumFWD&panel=pace&year=2025&timing=1), the 2025 Cup medians for the second and third sectors are 48.091 and 33.639 s. The model gives 46.290 and 35.345 s using Grand Prix timing. The [GT2 briefing](https://www.gt2europeanseries.com/documents/notice/1252/Briefing%2BPresentation%2BRed%2BBull%2BRing.pdf#page=6) places the second split 43 m later. Its three markers give 47.060 and 34.358 s on the very same simulated lap. At [Spa](spa-markers.csv) the 2025 club convention puts the second split 44 m later than Grand Prix timing and 14 m earlier than a 2019 GT diagram. It reduces the difference from the Q1 Cup median for sector two from 1.86 to 0.66 s. [All three timing conventions](sector-sensitivity.csv) give the identical total lap on each layout. This comparison cannot establish which equipment was used in every session.

## From qualifying laps to model inputs

### Power, drag and energy

At speed `v` in m/s, wheel thrust is the smaller of the force ceiling and `1000 × wheel kW / v`. Drag and aerodynamic load are `0.5 × density × area × v²` with air density 1.225 kg/m³. Rolling resistance scales with total normal load. Effective friction divides the base value by `1 + load sensitivity × aero load / weight`. This lets grip grow with downforce at a diminishing rate.

The [power study](power.csv) fits two parameters together on stable open-wing full-throttle samples above 200 km/h. It uses a 0.64 s centred speed difference, rejects gaps above 0.55 s at the centre, and applies a soft-L1 loss to longitudinal acceleration. The fitted quadratic term includes downforce-related rolling loss. Since power and drag covary, the fit is more useful for testing acceleration than for identifying a particular engine.

| Open-wing fit | Laps | Samples | Wheel kW | Effective area, m² | Mean absolute acceleration error of stock car, m/s² |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2023–24, positive acceleration | 20 | 1,296 | 651.7 | 1.302 | 0.462 |
| 2025, same selection | 22 | 1,248 | 626.5 | 1.225 | 0.491 |
| 2025, include flat and negative acceleration | 22 | 1,284 | 632.5 | 1.246 | 0.513 |
| Formula setting | | | 630.0 | 1.226 | |

The 2025 estimate spans 621–633 kW in the middle 80% of 400 resamples of **whole laps within each session**. Including non-positive acceleration moves that range to 626–639 kW. The [script](../../tools/pace/power.py) also records the much wider differences between individual events. Sampling uncertainty within a weekend excludes uncertainty in grade, air density, tow, deployment, wind and assumed mass. The 2025 sample is a check on the earlier fit. The parameters were assessed against it during development.

The [wing schedule](../../src/data/straight-zones.json) uses common open intervals from the 2023–25 broadcast DRS channel on five layouts. For the old Yas, Sepang, Istanbul, Hockenheim and Portimão layouts, FIA documents supply activation references relative to corners. Closure is estimated. Other courses and reverse runs use the [straight detector](../../tools/pace/wing.py). All windows are fixed to study distance, with a 15 m opening and a 20 m closing ramp. This abstracts away activation eligibility, traffic, automatic brake-linked closure and 2026-specific electrical deployment.

### When the wing actually opens

The [switch comparison](wing-check.csv) uses the observed DRS status, aligned by the same whole-lap correction as speed. For each metre, compare the interpolated switch against the simulated flap at more than half travel. The intersection of open distances divided by their union avoids inflating the score on a course where the wing is mostly closed. Count each lap once. Extra transitions shorter than 40 m count toward distance errors but are left out of the event pairing.

| Sample | Laps | Different state, % of lap | Intersection / union, % | Pairs of open intervals |
| --- | ---: | ---: | ---: | ---: |
| 2023–25, all five circuits | 42 | 1.16 | 95.86 | 92 |
| Modern Yas, 2023–25 | 18 | 1.11 | 96.06 | 36 |
| 2018–21, four layouts | 48 | 4.62 | 83.33 | 84 |
| 2025 with zones inferred from 2023–24 only | 14 | 1.47 | 95.11 | |

The three tracks in the last row are Yas, Austin and Spielberg. With the 2025 measurements included in zone selection their disagreement falls to 1.30%. This exercise omits the later wing observations, keeping the same track registration and vehicle. It is a check of the zone rule alone. Over the 42 modern laps mean errors for paired openings and closings are 14.3 and 13.7 m. At Yas the [fixed windows](wing-windows.csv) leave the wing over half open for 5 m with the brake command at 1% or above. The observed switches overlap for an average 4.9 m. Transitions inside a broadcast interval cannot resolve the exact response of an actuator.

**Compare by distance → DRS open** also supports individual years. Select the year's **Field** to change the quartiles, peer gaps and stop summaries together. On the eight layouts with multiple sampled seasons before 2026, [18 fields](../../tools/pace/seasons.py) are available. The [Spa 2020](https://smartrace.xiaotianfanx.com/?track=spa-francorchamps-gp&car=aeroFormula&panel=pace&year=2020&field=q3&channel=wing) and [Silverstone 2024](https://smartrace.xiaotianfanx.com/?track=silverstone-gp&car=aeroFormula&panel=pace&year=2024&field=q3&channel=wing) fields are additional comparisons. These two do not enter the main field, the wing calibration or the 112-lap error study. One year can differ materially from the next. The [Hockenheim 2018 field](https://smartrace.xiaotianfanx.com/?track=hockenheim-gp&car=aeroFormula&panel=pace&year=2018&field=q3&channel=wing) shows three deployments and the [2019 field](https://smartrace.xiaotianfanx.com/?track=hockenheim-gp&car=aeroFormula&panel=pace&year=2019&field=q3&channel=wing) shows two. [The event dropped the pit-straight zone](https://www.formula1.com/en/latest/article/fia-tweaks-drs-zones-for-german-grand-prix.7e2pAsdZsj5rS18GPGUj5L). Portimão gained a second activation [between turns 4 and 5 in 2021](https://www.fia.com/sites/default/files/doc_7_-_2021_portuguese_grand_prix_-_race_directors_event_notes_version_2.pdf#page=3). The [2020](https://smartrace.xiaotianfanx.com/?track=portimao-gp&car=aeroFormula&panel=pace&year=2020&field=q3&channel=wing) and [2021](https://smartrace.xiaotianfanx.com/?track=portimao-gp&car=aeroFormula&panel=pace&year=2021&field=q3&channel=wing) comparisons retain the same simulated car. The DRS comparison is absent in 2026.

### Measuring a lap

1. [OpenF1](https://openf1.org/docs/) provides car data, classification, laps and approximate XY locations. For Yas Marina the [session list](qualifying.csv) includes Q3 ranks 1–6 for 2023, 2024, 2025 and 2026. Austin and the Red Bull Ring contribute ranks 1–4 for 2024–26. Silverstone and Spa contribute ranks 1–4 for 2025–26. That gives 64 dry Q3 laps.
2. [F1Archive](https://f1archive.org/docs) adds [48 dry qualifying laps](historical.csv) for the old Yas layout (2018–20), Hockenheim (2018–19), Portimão (2020–21) and Istanbul (2021). The 2018–19 positions were too unreliable for a turning estimate. Those 24 laps use timing markers for distance alignment. The 24 laps from 2020–21 also support a broad geometric turning comparison. The [Indianapolis 2000–07 and Sepang 2016–17 samples](../../src/data/classification-years.json) use qualifying classifications. Their older cars and rules make them historical context.
3. [Telemetry processing](../../tools/pace/telemetry.py) checks lap coverage, removes gaps over 2 s by rejecting the lap, integrates speed and checks distance against layout length within 3%. It scales the distance axis once to the measured course length. A whole-lap similarity fit estimates the offset between each timing feed and the map. All modern traces on a layout and era share a [fixed phase](alignment.json), with [separate 2026 fits](era-alignment.json) where needed. At Yas the common offset is 110 m. There is no time warping at individual corners. The historical archive uses each lap's full-loop fit where available. [The archive parser](../../tools/pace/archive.py) otherwise checks the corrected finish clock against the two intermediate readings. It rejects a solution outside its timing and speed tolerances. The chart does not substitute an estimated wheel angle in those years.
4. The broadcast brake field is a **switch**. We can estimate application and release, but the feed has no brake pressure or measured steering-wheel angle. A common 3.6 m kinematic wheelbase and a Gaussian filter with σ = 15 m applied to both paths give a low-frequency front-wheel turning estimate. The separate Formula steering display adds estimated understeer to the road-wheel angle. See [the wheel comparison](#steering-and-pedals) for how this differs from a camera observation.
5. The app groups each driver's measurements into roughly 20 m sections, then plots the median and middle half of the field. The finer offline report compares every 5 m. The underlying feed samples only about 3.7 times a second. A 5 m grid does not provide 5 m measurement accuracy. At 330 km/h the car travels about 25 m between broadcasts. The app reports the fraction of a section with braking on. Whole-lap percentages use elapsed time.
6. [Brake events](stops.csv) require at least 0.24 s of braking and a speed drop of 12 km/h. Each stop uses the minimum within the application or the next 1.05 s. The interval halfway between release and minimum speed identifies the closest corner within 90 m, preventing a late minimum at a chicane from relabelling the entire approach. A turn needs a repeated event on at least three and at least two thirds of the eligible laps. This yields 97 corner/era comparisons on 88 laps, across eight layouts. If fewer than a majority recover 98% throttle within 4 s, the app withholds the reference recovery time.

### Where speed and sectors are measured

The [registered circuit diagrams](timing-maps.csv) place the finish, intermediate loops and speed trap independently of the driven line. The 90th-percentile distance normal to the printed road is at most 4.48 m on those 14 maps. That describes the fit to diagram ink. It excludes error in track surveying, the drawing itself and the physical timing loop. [Registration code](../../tools/pace/timing_maps.py) checks the 2018 and 2019 alignments against both intermediate positions within 40 m and intermediate speeds within 6 km/h.

[The lap join](q3-laps.csv) keeps all 112 classified laps. For recent sessions, a finish speed from the second feed requires the same driver, lap time and all three sector times. Across the study there are 109 finish readings, 111 first intermediate readings, 112 second intermediate readings and 112 trap readings. A blank remains blank. [Point comparisons](q3-gates.csv) report the value at the marker and the range reached within ±40 m to show position sensitivity. The range cannot replace the marker value.

At [Yas Marina in the older rules](https://smartrace.xiaotianfanx.com/?track=yas-marina-gp&car=aeroFormula&panel=pace&timing=q3) the study origin is 135 m after the timing line. Projected stations are 5,146 m, 1,071 m, 3,417 m and 2,362 m for the finish, two splits and trap. The simulated trap reading is **330.27 km/h**. It is 1.17 above the [2025 qualifying session median of driver maxima](yas-speeds.csv), and 4.27 above the same-lap median of the 18 qualifying laps. At the finish it is 230.74, about 10 km/h faster than those 18 laps. For 2026 the simulated value at the reprojected trap exceeds the six Q3 readings' median by 24.23 km/h. These are distinct questions even on the same asphalt.

The distance editor uses metres relative to the study origin. [Austin in 2026](timing-maps.csv) illustrates a potential mix-up. The diagram puts the second split around 3,921 m and the trap around 3,596 m. Consult the marker labels alongside the report.

### How close to an individual driver?

The [per-driver study](driver-errors.csv) compares each of 112 qualifying laps with the same fixed car and line, the earlier release, and the median of all other sampled drivers in that session. The latter is a measure of field variation. It does not indicate a lower bound on model error. [Meeting averages](meetings.csv) first give each driver one vote within the session, then each session one vote. This prevents six-lap Yas sessions from dominating four-lap Austin sessions.

| Dry Q3 in 2025, five circuits, 22 laps | Absolute time error, s | Mean absolute speed error, km/h | Mean absolute throttle error, percentage points | Brake switch disagreement, % of distance |
| --- | ---: | ---: | ---: | ---: |
| Earlier release | 25.65 | 53.68 | 10.47 | 8.58 |
| Current Formula | 0.83 | 9.18 | 5.87 | 5.13 |
| Other drivers in the session | 0.18 | 3.71 | 4.13 | 3.75 |

The corresponding speed errors for the new Formula car are 6.14 km/h at Yas, 8.43 at the Red Bull Ring, 8.95 at Silverstone, 10.08 in Austin and 12.31 at Spa. A simpler baseline of using last year's median speed curve averages 4.87 km/h on the **three** 2025 layouts where an earlier curve is available. The simulation has to derive the curve from loads, road, line and pedal limits. There is still a visible gap to the specific pace of an individual session. In 2026, with the new regulations and different power delivery, mean error grows to 14.12 km/h and 2.63 s per lap.

For **Compare by distance** in the app, open **Mean gap** to find the largest difference in the displayed channel and section. The chart uses rounded, approximately 20 m samples. **Among drivers** compares each qualifying lap with the median of all other laps in the displayed field, which can span multiple seasons. The offline results above instead use 5 m stations and separate seasons. Wheel angles count only when visible.

Use **Follow this channel in 3D** to bring a distance comparison into the replay. It shows two roughly 20 m bins at the same track station. Yellow-green is the candidate. Blue is a named driver's value or the median of the selected field. This includes the share of the section with the brake switch on. Instantaneous pedal pressure on the main instruments is a different measure. Wheel observations stay blank when the hands or cockpit obscure the feature that was tracked. On wide screens a short trace shows the approach and exit. Select the readout to pause and inspect that location on the chart again. Switching layouts, changing the candidate or returning to the map clears the overlay.

### Why the braking trace is harder to match

[Brake intervals](brake-phase.csv) have a mean absolute speed error of 19.06 km/h across the five 2025 meetings, compared with 6.95 at full throttle. A separate whole-lap shift per driver from their map coordinates gives 18.73 under braking. Using the finish and two intermediate timing points instead gives 28.18. Choosing a shift of up to 25 m after seeing the speed errors can reduce the braking error to 10.45. This last exercise fits the answer to the test data and is excluded from both the app and the reported accuracy.

[The paired-event analysis](brake-pairs.csv) matches all 130 measured speed drops of at least 65 km/h in the 2025 sample to a sustained braking event with a nearby minimum. The simulated switch turns on a median 6.6 m early and reaches the low point 10.6 m early. Mean absolute errors are 5.6 km/h on approach, 7.5 km/h at minimum speed and 0.23 s for release relative to the minimum. These are differences in observed events. They are not a measure of pedal force.

[Matching the observation rate](brake-shape.csv) also matters. Over the common portion from the brake edge to the earlier time of minimum speed, take the largest drop over any 0.6 s and convert it to mean deceleration. The median is 3.59 g in the feed, 4.06 g at native model resolution and 3.87 g after sampling the model at the same broadcast timestamps. This is longitudinal deceleration including road loads. Comparing at equal elapsed time after the switch instead of equal station reduces the median event error from 16.74 to 9.66 km/h. That separation is diagnostic only. The [code](../../tools/pace/brake_check.py) never shifts a turn in a published lap.

### Driver choices at Yas

![The chicane, including lateral position, speed and acceleration through the exit](yas-chicane.png)

[The T6 example](yas-stops.csv) uses 18 actual approaches from the contemporary reference years. Brake onset is measured in study metres. The median of 2,414 m differs from the 2,395 m model point by less than one broadcast interval at entry speed. The median driver reached 68 km/h and took 3.52 s from the minimum to full throttle. The simulation reaches 67.9 km/h and takes 3.33 s. The [Brembo circuit guide](https://brem-p-001.sitecorecontenthub.cloud/api/public/content/da4a26a510574381979ff2196db19156?v=56a64eb3) describes a 321 to 78 km/h T6 stop at about 4.7 g. It is an independent engineering estimate.

The minimum-speed error has different signs at T1 and T9. The [turn report](yas-stops.csv) also records examples with no observed full-throttle return in the four-second window. At T12 the four observed recoveries are a selected minority. Their median cannot represent the exit for the other 14 drivers.

The [driving priors](priors.json) came from 20 leading laps in 2023–24, including 123 braking events with a speed drop above 65 km/h. Typical release occurred 0.66 s before minimum speed, with a 0.33–0.94 s 10th–90th percentile band. Typical full throttle followed the minimum by 1.34 s, with a 0.57–3.25 s band on observed returns. These are broad regularizers on the search. Some linked turns legitimately need longer.

## Learning where to place the car


The central distinction here is between **where the broadcast thinks the car is on the map** and **what side the driver actually chose**. Public [OpenF1 location](https://openf1.org/docs/#location) and FastF1 data are too uncertain for measuring distance to a kerb. See the [FastF1 discussions](https://github.com/theOehrly/Fast-F1/discussions/356) [on position accuracy](https://github.com/theOehrly/Fast-F1/discussions/491) and the [map residuals](registration.csv). The algorithm uses XY to estimate whole-lap phase. All road-side observations come from video.

### From images to soft constraints

1. [The film index](../../tools/pace/onboards.json) identifies 23 qualifying onboards across nine layouts. Ten are eligible to guide a line, eight provide comparisons and five are 2026 comparisons. In particular, the modern Yas search sees Verstappen 2023 and Norris 2024. Verstappen 2021, 2022 and 2025 and Hadjar 2026 are excluded from its lane cues. These choices do not make the entire project a blind trial. Field data informed the design and development included checks on the comparison laps.
2. Each visible observation is an edge, side or middle label, with separate left and right codes. I skipped unclear views. The [2,140 labels](onboards.csv) include some half-second samples. They describe depicted lanes, not tyre coordinates. A [single clock correction](clock-checks.csv) per clip aligns visible corner landmarks and integrated broadcast speed. The [333 landmarks](landmarks.csv) have a median absolute residual of 11.8 m and a 90th percentile of about 42 m. A late apex, an uncertain video frame or a map error can all contribute.
3. Each visible sample influences ±0.35 s of distance, limited to 10–22 m. The [label processor](../../tools/pace/film.py) joins identical observations up to 1.01 s apart. Conflicts remove a preference, and a weaker same-side observation takes precedence over a strong one. Adjacent 5 m bins need at least 15 m of agreement. Modern Yas has 79 resulting intervals covering 4,706 of 5,281 study metres.
4. For an observed edge the position cost falls to zero at 76% of the available half-width. For a side it is 30%. A middle observation accepts the inner 34% on either side. The available distance subtracts half the class width and a 0.325 m planning allowance. A smooth robust penalty with a transition scale of 0.35 limits the impact of isolated discrepancies. A car remains free to miss a label to maintain momentum or set up another corner.
5. The [lane predictor](../../tools/pace/transfer.py) uses signed curvature at three smoothing scales (12, 38 and 85 m) up to 450 m ahead and behind. It also sees a minimum-curvature line normalized by the available room, at the current point and 25, 50 and 105 m either way. A regularized logistic regression with no intercept reverses its side decision on a mirrored course. Two separate fits on feature magnitudes distinguish the edge and the middle. There is no driver, speed target, venue name or distance from the start among these inputs.
6. Each of eight fits omits one venue, keeping both Yas layouts together. In the [out-of-venue study](onboard-transfer.csv) the side estimate agrees with 1,756 of 1,872 labelled choices. Where the absolute score reaches 1.25 it agrees on 1,613 of 1,658 choices. Predicting proximity to an edge is harder. Only 814 of 1,143 edge predictions match the observed edge and side. These observations are correlated.
7. For the [25 other layout and direction pairs](lanes.json), at least seven of the eight fits must agree over at least 40 m. A side prediction requires the 1.25 margin. An edge prediction also requires a separate vote on depth. A low-margin point can receive a middle preference. The search penalizes falling short of 72% travel toward an indicated edge, 42% toward a side, or leaving the inner 34% for a middle vote. Other areas are open. The search runs in travel order, including 17 simulated reverse layouts without professional reference laps.

[The search](../optimization/README.md) considers five spatial solutions in addition to the minimum-curvature starting path. Three entirely ignore lane cues. Two use a lighter and a stronger position cost. The strongest Formula multipliers are 0.20 for observed lanes and 0.09 for predictions. GT and Cup use 0.045 and 0.018 respectively. The latter classes share only a weak preference derived from Formula. Their masses, width, driven wheels, grip, drag, brake and drive limits determine the resulting path. Each proposal is re-evaluated on the actual car and the fastest feasible time constrains the choice.

![Road limits and observed and simulated paths at Yas](yas-lines.png)

[The scoring script](../../tools/pace/film_score.py) independently counts the correct half of the road, a near-edge band at 60%, a side band at 18%, and a central band within 45%. The [score table](onboard-scores.csv) reports point matches and whether any match exists within ±20 m. The latter is a timing sensitivity check. Only the nominal aligned scores should be quoted as direct matches.

### Does the path actually use the road?

| Onboard samples | Previous matches | Current matches | Current within ±20 m |
| --- | ---: | ---: | ---: |
| Ten guides | 700 / 1,043 | 974 / 1,043 | 1,042 / 1,043 |
| Eight comparison videos through 2025 | 458 / 689 | 594 / 689 | 661 / 689 |
| Five 2026 comparisons | 282 / 408 | 351 / 408 | 390 / 408 |

The [section comparison](section-scores.csv) counts the eight comparison clips in three disjoint regions. The [transfer experiment](venue-study.csv) excludes every local lane label, including the other Yas layout. Seven inner models each see six other venues. All cases still use the same car and the same general pedal and steering priors. Local evidence improves the agreement with other drivers at a circuit. Transferring the pattern learned on other circuits also helps, particularly between bends.

| Part of the road | Observations | Earlier release | Time search without lane cues | Only other venues’ cues | Current default |
| --- | ---: | ---: | ---: | ---: | ---: |
| Inside turns | 376 | 244 | 296 | 304 | 315 |
| Final 100 m before turns | 108 | 79 | 75 | 92 | 95 |
| Remaining links | 205 | 135 | 123 | 150 | 184 |

For the [2025 Verstappen lap](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&at=1880&panel=pace&after=T5&year=2025) the total is 133 / 148. Inside turns it changes from 50 / 79 to 67 / 79. Between turns it changes from 41 / 69 to 66 / 69. In the chart, **Lane matches** counts only visible samples in the current section. **Within 1 m of edge** measures how much centreline distance the body spends within a metre of either asphalt boundary.

[At Yas](laps.csv) the share near an edge rises from 17.8% to 39.6% through turns and falls from 44.1% to 17.3% between them. The previous solution often stayed near an edge on a straight but missed the inside of the next corner. The new one meets the inside edge criterion within 55 m of every designated apex, up from three out of 16. This does not mean every apex should be hit at its map coordinate. The side and timing of a move both matter.

A [separate qualitative check](guide-checks.csv) covers 54 coaching instructions applied to each closed car. The line has to sustain the requested lane for at least 10 m within the specified part of a turn. The two models together meet 104 of 108 checks, up from 100. These are broad instructions. They give little information about an exact braking station or optimal exit.

### Independent lines and another venue

The [TUMFTM racetrack database](https://github.com/TUMFTM/racetrack-database/tree/e59595d1f3573b30d1ded6a08984935b957688e0) supplies independent minimum-curvature references. [Registration](external-registration.csv) tests direction, a scale difference below 2%, a 95th-percentile map difference below 15 m and a maximum below 35 m. Eight layouts qualify. The Yas reference belongs to the old geometry. Modern Yas and the four Indianapolis layouts fail registration and receive no score.

On [four comparison clips through 2025](external-lines.csv) for the matched circuits, SmartRace matches 260 of 314 lane bands and the minimum-curvature reference 252. On the narrower question of reaching the correct edge, the reference scores 149 / 174 and SmartRace 145 / 174. On four 2026 clips the total is 282 / 334 for SmartRace and 283 / 334 for minimum curvature. The evidence supports a strong curvature starting path. It does not show universal superiority of a time objective or justify copying an external trajectory.

[Hamilton's 2017 Sepang lap](https://www.formula1.com/en/video/onboard-pole-position-lap-lewis-hamilton-malaysia-2017.6060952005001) provides a further [check without a local guide](sepang-checks.csv). Lacking synchronized telemetry, the test uses elapsed lap fraction between two timing crossings. At nominal alignment, 53 of 61 lane observations agree, up from 31. Correlation with the direction and magnitude of apparent motion of the distant scene rises from 0.801 to 0.969 over 2,249 pairs. [Image motion](sepang-motion.csv) approximates turn timing. It does not establish steering-wheel angle, lateral distance, or road accuracy. The road geometry was reviewed during development, so this is not a blind test.

### Which line to take down the straight

[Inspect the straight from T5 to T6](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&at=1880&panel=pace&after=T5&year=2024). A useful line can track along the right, move into the middle, and then set up the next braking point on the right again. More time at the paint is not intrinsically faster. Use **Straight bias** to move the centre of the transition to the right (negative) or left (positive). A smooth envelope leaves both ends fixed. Restoring the trial restores the prior setup.

As a separate check, [this script](../../tools/pace/straight_video.py) estimates the inclination of both track-edge stripes between 1,540 and 2,080 m in the six 2021–26 Yas laps. On a flat straight under a level pinhole camera, the two positive slope magnitudes a and b vary roughly with inverse distance to the left and right stripes. The ratio (a − b)/(a + b) estimates the camera's signed offset divided by the **full road half-width**. It is positive to the left. A consistency screen based on width, vanishing point and support leaves [53 of 59 observations](sightlines.csv). The table also shows how a 0.75° camera roll would change each estimate. Distortion, yaw, paint, grade, mount offset and station error remain. The estimates never enter the default search or an individual driver fit.

![Comparing the line and camera observations on the straight](yas-straight.png)

The [raw comparison](straight-checks.csv) and [eleven bias settings](straight-control.csv) help distinguish a closer match to the camera from a closer match to its *movement*. Subtracting each trace's mean partially removes a constant mount offset. On NOR 2024, mean absolute error in half-widths fell from 0.405 to 0.181, while the centred error rose from 0.048 to 0.103. On VER 2025, the two measures improved from 0.468 to 0.112 and from 0.085 to 0.050. At −20% the latter lap's errors both fell to about 0.031. The same change **increased** the uncentred error on VER 2023 from 0.062 to 0.102. The simulated time differences are well below numerical resolution. These exploratory comparisons support keeping lateral placement adjustable even when several paths are similarly fast.

### Steering and pedals

[The wheel images](wheel-observations.csv) give an independent check of how much the driver appeared to turn. [Extraction](../../tools/pace/wheel_video.py) tracks the orientation of an elongated coloured feature on the Norris wheel in Yas 2024, Spa 2025 and Austria 2025. For Verstappen at Yas 2025 the visible feature is matched over candidate rotations. Ambiguous or obscured frames are left blank. A display bin never invents a missing wheel angle. The 95th percentile of apparent movement over 0.2 s on the 2024 Yas guide was about 88°/s. It scales the steering-rate cost. It is not a hard lock or actuator limit.

The front-wheel estimate is atan(wheelbase × signed curvature), converted to degrees, plus the understeer gradient times signed lateral demand in g after bank relief. The steering ratio maps that angle to the driver's wheel. [Steady-state handling theory](https://cecas.clemson.edu/ayalew/Papers/Vehicle%20Systems%20Dynamics%20and%20Control/Papers/An%20Iterative%20Approach%20for%20Steady%20State%20Handling%20Analysis%20of%20Vehicles/641_1.pdf) and [this race-car study](https://www.mdpi.com/2075-1702/9/6/126) motivate the correction. The Formula default uses 0.20°/g at the road wheel with a 12:1 steering ratio. These are estimates. [Real teams can vary the steering setup](https://www.formula1.com/en/latest/article/f1-inbox-your-questions-on-hamilton-tyresand-leclercs-home-race-monaco-grand-2019.4zHk6V0eVvQ5g4yIl3KHk.4zHk6V0eVvQ5g4yIl3KHk). The wheel correction influences the animation and the steering-rate cost. It adds no tyre grip. The two other classes retain the geometric estimate in the absence of comparable calibration.

![Checking apparent wheel orientation against the simulator](yas-steering.png)

The [visible-frame comparison](wheel-checks.csv) reports errors in degrees. For the 1,760 clear Yas 2024 frames, the mean absolute error changes from 7.0° for purely geometric steering to 6.1° with the load correction. At Yas in 2025 the corresponding figures are 8.1° and 5.9° over 632 frames. Austria improves from 5.7° to 5.5° and Spa from 7.6° to 6.6°. The 90th-percentile errors still span 12.8–16.8°. A different steering ratio, a local curvature error or a driver correction can all produce a mismatch. Video measures the visible wheel orientation in the perspective of the camera.

On the 20 earlier Q3 laps, the [pedal study](pedal-rates.csv) examines 6,183 raw intervals, with median spacing near 0.24 s. Among changes over 5 percentage points in 0.12–0.50 s there were 301 lifts and 866 increases. The 99th percentiles were about 619 and 223 percentage points per second. The broadcast sparsely samples abrupt changes. These are scales for testing the model, not measured upper limits.

The simulator derives throttle and brake from net tyre demand after drag, rolling resistance and grade. It applies finite brake onset, a lift limit of six full ranges per second, a 0.28 s throttle rise and a 0.25 s brake release by default. The two times describe a full-range transition. The [pedal envelope](../../src/model/pedalEnvelope.ts) limits the next force solve. A user can also lift 0–100 m before an initial sustained brake application. The brake reference requires a command over 1% for at least 0.24 s and a peak at least 12%. It stays fixed between iterations. [Gear estimates](gears.csv) are a separate display approximation. The power model does not reconstruct gear ratios or exact engine and hybrid deployment histories.

### Can the editor reproduce an individual lap?

There are two distinct objectives. The default search trades time against modest smoothness and placement costs. [A separate experiment](../../scripts/pace-fit.ts) holds the vehicle and the optimized spline fixed and tries only the same discrete corner parameters exposed in the editor. It scores speed, throttle, braking, observed lanes, braking events and available wheel observations over the entire lap. It tries separated groups of turns at three adjustment scales, removes redundant controls, and checks both resolutions. The displayed lap is always re-simulated. There is no target speed table driving the car.

[The ten fits](driver-fits.csv) cover nine layouts, including both Yas configurations. For the 2019 Hockenheim film, the distance alignment uses official timing gates because the broadcast position feed was unsuitable. A fit must improve mean speed and throttle errors without worsening brake-switch disagreement, lane count, mean minimum-speed error, wheel error where observed or number of missed stops. It must also leave the lap within the larger of 0.25 s and the original absolute time error. The fits are demonstrations of representational range evaluated **on the data used to fit them**. Different combinations of vehicle, line and pedal timing can explain similar data.

| Yas guide | Actual | Default | Edited | Controls changed | Mean error in minimum speed | Mean error in time back to full throttle |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [VER 2023](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&at=2395&panel=pace&turn=T6&year=2023) | 83.445 | 82.064 | 83.294 | 44 | 8.45 → 1.98 km/h | 0.64 → 0.33 s |
| [NOR 2024](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&at=2395&panel=pace&turn=T6&year=2024) | 82.595 | 82.064 | 82.719 | 32 | 5.48 → 4.36 km/h | 0.65 → 0.16 s |

The NOR fit matches 138 of 149 visible lane bands. Its mean absolute full-lap throttle error changes from 4.33 to 4.21 percentage points and visible steering error from 6.08° to 6.02°. Some changes are small. At Spa the improvement in speed error is under 0.04 km/h. At Portimão the error in throttle recovery actually rises from 0.40 to 0.57 s. Try these as optional adjustments. The [control sweep](control-response.csv) tests 152 adjustments plus six reference laps around Yas corners. A response to a parameter change does not guarantee any arbitrary combination is feasible.

### Does the driving style transfer?

[The independent check](../../tools/pace/driver_transfer.py) holds every control fixed and tries the guide on other drivers at the meeting and then on later sessions. In addition to the 112-lap comparison above, [two sets of six leading Q3 laps](guide-fields.csv) put the Hamilton 2020 Spa and Russell 2024 Silverstone guides in the context of their fields. The extra laps were collected **after** the search. The 46 other drivers exclude the guide lap at each of the ten meetings. Counts are driver-lap entries. A driver can appear at more than one meeting.

For each later field, choose the most recent earlier guide at that layout first, before scoring. This gives four guides from 2024 and the 2020 Spa guide for 2025. Earlier events with no preceding guide are left out. These are checks on applying the slider changes unchanged. The base car, track, guidance and wing windows have their own calibration histories. This exercise does not hold out all information from the later meetings.

| Evaluation | Laps | Mean absolute time error, s | Speed error, km/h | Throttle error, percentage points | Brake disagreement, % |
| --- | ---: | ---: | ---: | ---: | ---: |
| Source laps used to fit the controls | 10 | 0.810 → 0.333 | 8.131 → 7.103 | 5.666 → 5.583 | 4.352 → 3.253 |
| Other entries at those meetings | 46 | 1.056 → 0.442 | 8.799 → 7.742 | 6.135 → 6.092 | 4.726 → 4.077 |
| Later meetings in 2025 | 22 | 0.826 → 0.707 | 9.181 → 8.497 | 5.871 → 5.939 | 5.131 → 4.211 |
| New regulations in 2026 | 22 | 2.626 → 2.108 | 14.119 → 13.265 | 6.521 → 6.431 | 4.751 → 3.991 |

Each pair shows default → guide, with equal weight per meeting. See [per-driver results](driver-transfer.csv) and [meeting averages](driver-summary.csv). At [Yas 2025](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&panel=pace&turn=T6&at=2395&field=q3&year=2025&channel=braking), **Try NOR 2024 fit** reduces mean speed error from 6.14 to 5.45 km/h and time error from 0.49 to 0.23 s. Its agreement with the visible lane bands on VER 2025 falls from 133 to 129 of 148. At Silverstone, mean time error rises from 0.32 to 1.04 s. A few sliders can capture useful driving patterns but the fastest lines, the closest speed traces and the best lane matches can be different.

In the app a named guide offers its own controls. A later driver or single-season field offers the latest previous guide if one is available. It is labelled with the source driver's code and year. The 2026 comparisons here are an offline stress test. The interface keeps those comparisons independent of earlier driver presets.

### Alternative corner shapes

An earlier, rounder corner can carry more minimum speed yet lose time at entry or exit. [An example from the 2026 Yas qualifying lines](https://www.the-race.com/formula-1/the-key-details-behind-hadjars-verstappen-beating-abu-dhabi-pole-lap/) illustrates why the shape of the path and the point of peak braking are worth exploring together. In **Replay section**, a turn marked **Arc** offers a [local alternative](corner-arcs.csv). [The spatial fit](../../tools/pace/corner_arc.py) reduces peak curvature with a movement and smoothness cost. [Validation](../../scripts/pace-arcs.ts) checks full-lap time, steering rate, feasibility, clearance and the gain in minimum speed at 1 m and 0.5 m. These are local alternatives to investigate, with no claim of global optimality.

Of 991 proposals, 654 increased the local minimum by at least 2 km/h at 1 m spacing and by at least 1.5 km/h at 0.5 m. Another 248 did too little, 72 changed lap time by too much and 17 failed the steering check. The 654 accepted alternatives include 186 Formula, 232 GT3 and 236 Cup lines. Their median improvement is 9.0 km/h at the minimum. Their median lap is 0.284 s **slower**. At [Yas T1](https://smartrace.xiaotianfanx.com/?view=driver&track=yas-marina-gp&car=aeroFormula&panel=pace&turn=T1&at=170), a Formula radius change from about 58 to 64 m raises the minimum from 154.2 to 164.0 km/h and costs 0.226 s.

A local trial is limited to the turn and a 36 m shoulder at each end. The full-lap difference must stay within 0.75% and one second, with agreement within 0.08 s across the two grids. The largest change in steering over 0.2 s must stay below 425°/s or 108% of that lap's previous peak, whichever gives more room. All spatial trials use the vehicle footprint allowance. A driver's actual steering motion is only partly visible on film.

A [second sweep](radius-sweep.csv) evaluates 12.5%, 37.5%, 62.5% and 100% of each accepted change on the original path. Of 2,616 tests, 56 individual changes save some time at the 1 m spacing. The [combination search](../../scripts/pace-arc-times.ts) tries the better local changes together in track order. The reference for an improvement is the quicker of the default and the first time-only alternative, if available. Each accepted combination must still save at least 5 ms on **each** of three grids. The spread in the savings must be at most 15 ms. The script also checks feasibility, clearance, steering rate and resolution stability. A separate [half-metre footprint test](time-bodies.csv) found at least 0.283 m at the axles and 0.221 m at the extremities, rounded to the nearest millimetre.

[Eight combinations qualify](time-trials.csv). Seven add a time alternative to a case that previously had none. The other improves a prior alternative. This brings **Try fastest line** to 57 cases. At [Spa in GT3](https://smartrace.xiaotianfanx.com/?track=spa-francorchamps-gp&car=touringRWD&panel=pace&turn=T17), taking 37.5% of the T3 change, 12.5% at T10 and 37.5% at T17 gives 135.342 s compared with the original time-only alternative at 135.456 s and the stock line at 135.478 s. The additional gain is 0.114 s at 1 m, 0.117 s at 0.5 m and 0.116 s at 0.25 m. The default retains its driving-style and lane priorities. The independent trial is available for download separately from the original optimization record.

## Independent checks and limits

The [catalog](../optimization/results.csv) covers 17 layouts, three cars and both travel directions. All 102 chosen defaults improve on the neutral setup of the **same vehicle**. Mean time saved is 10.839 s, or 9.86% when computing each percentage before averaging. This comparison does not quantify the change in the vehicle model. The [paired replay measurements](laps.csv) include the earlier release separately.

* **Numerical resolution.** [An isolated quarter-metre test](refinement.csv) resamples every default and 50 time alternatives without moving the spline controls. All 152 pass the force and road checks. The mean absolute lap difference over the 102 defaults from 1 m to 0.5 m is 0.122 s and from 0.5 m to 0.25 m is 0.058 s. The maximum pointwise speed change from 1 m to 0.25 m is 1.904 km/h. The smallest clearance after the class half-width is 0.2503 m. All 50 alternatives still improve on their paired default at 0.25 m. The smallest advantage is about 5 ms. This is useful for checking the sign of a numerical comparison. It is far below the uncertainty in a real lap.
* **Finite body.** [The separate footprint audit](footprint.csv) projects both sides of a rectangle at 16 longitudinal positions, including both axles and the extremities. Across 102 defaults, 50 time alternatives and ten driver fits at 1 m, the minimum at an axle is 0.231 m and the worst body corner retains 0.174 m. Across [756 half-metre checks](arc-bodies.csv), covering the defaults and 654 radius alternatives, the minima are 0.219 m and 0.094 m. The latter occurs at Jarama T5 in reverse. These distances refer to the digital asphalt boundary. Body yaw due to slip, the swept volume between samples, tyre deformation, legality of kerb use and exact survey tolerances remain unmodeled.
* **Editable position.** [The 210 placement trials](placement.csv) include a cross-track move on the longest link of each setup, a move toward the middle at the slowest turn, and six boundary and exit checks. Median lateral errors after fitting were 0.052 m and 0.300 m for the first two tasks. The worst errors were 0.194 and 0.486 m. Requested points are preferences constrained by the remaining road and steering effort.
* **Replay and presentation.** Baked files use the same stock inputs as the engine. The [web transport check](../../scripts/verify-pages.mjs) validates every record after loading the actual production modules. A separate [suspension audit](../reference/contact.json) samples the wheel and floor contacts at four stations per nominal metre. Driver controls and sound follow the recomputed lap.

This is a dry, quasi-static, two-axle point-mass model. It omits traffic, tow, tyre temperatures and wear, detailed energy deployment, full transient body dynamics, and a driver's tolerances for risk. Historical layouts exercise today's reference cars unless explicitly stated. Reverse laps are engineering experiments. Agreement with a driver in time, top speed or lane alone cannot identify their setup or prove that another line is impossible.

## Reproduction

To replay the published results from the checked-in inputs, follow [the optimization commands](../optimization/README.md#authoring-and-deployment). They require no external timing service. For current results, use the [calendar instructions](season26/README.md#reproducing-the-release). To repeat this original 17-layout study, use a worktree at [the corresponding release](https://github.com/XiaoTianFan/smartrace/tree/9bfcbd23f0546f6d5036b6e2219a2f0c0d91abac) with full history through `e31305b`. Its programs write complete tables for that release and would remove newer data from a combined checkout.

I used Linux, Node 24, Python 3.12, the [pinned packages](../../tools/pace/requirements.txt), Poppler's `pdftotext` and `pdftoppm`, GNU sed and patch. The [driver script](../../scripts/pace-evidence.sh) sets single-threaded BLAS for the nonlinear solves. Allow several gigabytes for intermediate results. All stages refer to paths relative to the repository root.

```sh
git worktree add --detach ../smartrace-physics2 9bfcbd23f0546f6d5036b6e2219a2f0c0d91abac
cd ../smartrace-physics2
npm ci
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tools/pace/requirements.txt
export PACE_FETCH=1
bash scripts/pace-evidence.sh inputs
# Re-run this step if the physical inputs or search code have changed.
npm run optimize:tracks -- --jobs 3
bash scripts/pace-evidence.sh laps fields
bash scripts/pace-evidence.sh drivers robustness transfer vehicles
npm test
npm run build
node scripts/verify-pages.mjs
```

| Phase | What it produces |
| --- | --- |
| `inputs` | Road exports, recent and historical channel alignment, published reference tables, wing windows, lane cues, steering and pedal priors. It starts from the registered roads and manually checked observations. |
| `laps` | The earlier replay under its own decoder, present-day catalog checks, fresh baked replays and controlled changes to the vehicle. |
| `fields` | Comparisons by driver and timing point, annual fields, steering checks, brake events, clubs and independent trajectories. |
| `drivers` | Ten driver fits, tests on other drivers and later meetings, the finite-body check, straight positioning and the Yas figures. |
| `robustness` | Placement and parameter sweeps, quarter-metre tests, rounder corners, combined radius trials and the corresponding body checks. |
| `transfer` | New solves with local evidence withheld and with all lane cues removed. |
| `vehicles` | Load, power, air density, balance of performance and multi-parameter studies with whole layouts held out. |

**Source access.** The default is offline. Set `PACE_FETCH=1` to request missing historical records from [OpenF1](https://openf1.org/), [F1 Archive](https://f1archive.org/), the [source register](sources.json) and the [TUM repository](../../tools/pace/external_lines.py). The cache lives in `qa/pace`, including `raw`, `archive`, `research` and `tum`. Keep it to reproduce a particular snapshot. The outlets can change links, quotas, timing sheets and measurement conventions. An unavailable source or an unexpected count should be investigated before accepting new outputs. The checked-in aggregates and observations do not require a network request to inspect.

**Onboards.** The [clip register](../../tools/pace/onboards.json) supplies manual lane observations and timing cues. The default scripts reuse [steering observations](wheel-observations.csv), [straight measurements](sightlines.csv) and [the Sepang image-motion series](sepang-motion.csv). The videos are not redistributed. With local copies that match the original timing, crop and resolution, run the following optional extraction steps after `inputs laps`. The first two expect filenames matching the clip keys with a `.mp4` extension.

```sh
python tools/pace/wheel_video.py --films /path/to/onboards
python tools/pace/straight_video.py --films /path/to/onboards --previous qa/pace/previous
python tools/pace/sepang_onboard.py --clip /path/to/sepang.mp4
```

For a separate performance comparison on the same machine, run `bash scripts/pace-benchmark.sh` after building the replay files. Repeat the dependent phases after changing any observation. The optimizer uses the derived road preferences and control priors. The public telemetry and broadcast footage cannot provide team steering, brake pressure or individual wheel forces. Quoted millisecond figures separate numerical trials in the same model and are well below the uncertainty of predicting a real event.

### Illustrated report

The [13-page brief](../../public/optimization/SmartRace-Physics-and-Racing-Lines.pdf) uses five vector charts and a circuit-by-circuit table. After the evidence phases, run the following from the project root with the front-end dependencies installed. The default Noto Sans directory is `/usr/share/fonts/truetype/noto`. Use `--noto /path/to/fonts` to specify a folder containing `NotoSans-Regular.ttf` and `NotoSans-Bold.ttf`. The two display families come from the existing Fontsource packages.

```sh
python -m pip install -r tools/pace/requirements-brief.txt
python tools/pace/brief.py --output qa/pace/brief.pdf
```

The script derives figures, matched speed changes and lap tables from the saved runs. The written findings and highlighted values describe this edition. Check those against the data when preparing another edition.
