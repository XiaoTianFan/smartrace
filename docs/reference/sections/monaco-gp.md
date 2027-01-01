# Circuit de Monaco

[All layouts](../../circuit-index.md) · [Measurements on both sides at entry, apex and exit](../sections.csv)

Select a turn to open its forward apex in the Formula cockpit. All distances below are in metres. These values describe the visual model. See the [source notes](../../../tools/README.md) for the limits of the reconstruction.

The nominal inside kerb is 0.72 m wide. The base colours alternate between #CF282F and #ECEAE1. Road widths at T15 and T16 include about 0.57 m and 0.76 m of flush inside kerb at the apex. Kerb widths below measure the remaining part beyond the driving edge. Widths taper near the ends of kerbs, at adjoining corners and alongside the pits.

In the CSV, `kerb_profile` identifies raised, low or recessed sections. `crest_mm` is the signed height of the modelled ridge or trough relative to the road cross slope, including the 2 mm apron offset. It describes the full relief at that station before the rib tapers along the lap. The [profile notes](../../../tools/README.md#kerb-profiles) explain how the shapes were chosen.

**Road** includes local widening. **Exit kerb** is the outside kerb at the mapped end of the bend. All other widths use the road mesh sample nearest the mapped apex. The last four columns describe the outside of the bend, measured outwards after any kerb. Paving includes painted runoff and any pit pavement. Margin is the remaining verge to the edge of the modeled band. The solver uses its own track limits.

| Turn | Hand | Apex | Road | Inside kerb | Exit kerb | Apron | Paving | Gravel | Margin |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [T1 · Sainte Dévote](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=213.00) | right | 213.0 | 10.15 | 0.72 | 0.84 | 0.23 | 4.67 | 0.00 | 0.95 |
| [T2 · Beau Rivage](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=592.00) | right | 592.0 | 9.43 | 0.00 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
| [T3 · Massenet](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=775.00) | left | 775.0 | 9.55 | 0.00 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
| [T4 · Casino Square](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=900.00) | right | 900.0 | 10.34 | 0.72 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
| [T5 · Mirabeau Haute](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=1136.00) | right | 1136.0 | 8.65 | 0.72 | 0.00 | 0.23 | 3.29 | 0.00 | 0.99 |
| [T6 · Fairmont Hairpin](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=1267.00) | left | 1267.0 | 9.85 | 0.72 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
| [T7 · Mirabeau Bas](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=1348.00) | right | 1348.0 | 8.48 | 0.72 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
| [T8 · Portier](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=1438.00) | right | 1438.0 | 8.51 | 0.72 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
| [T9 · Tunnel](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=1741.00) | right | 1741.0 | 10.15 | 0.00 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
| [T10 · Nouvelle Chicane](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=2102.00) | left | 2102.0 | 9.96 | 0.72 | 0.84 | 0.23 | 6.12 | 0.00 | 0.71 |
| [T11 · Nouvelle Chicane exit](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=2128.00) | right | 2128.0 | 9.48 | 0.84 | 0.84 | 0.23 | 0.00 | 0.00 | 1.19 |
| [T12 · Tabac](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=2388.00) | left | 2388.0 | 9.59 | 0.72 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
| [T13 · Louis Chiron](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=2546.00) | left | 2546.0 | 10.31 | 0.72 | 0.84 | 0.23 | 2.48 | 0.00 | 0.76 |
| [T14 · Louis Chiron exit](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=2581.00) | right | 2581.0 | 10.43 | 0.84 | 0.84 | 0.23 | 0.00 | 0.00 | 1.21 |
| [T15 · Piscine](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=2713.00) | right | 2713.0 | 10.62 | 0.20 | 0.84 | 0.23 | 4.41 | 0.00 | 0.70 |
| [T16 · Piscine exit](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=2739.00) | left | 2739.0 | 10.77 | 0.08 | 0.84 | 0.23 | 0.00 | 0.00 | 1.19 |
| [T17 · Rascasse approach](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=2853.00) | left | 2853.0 | 11.39 | 0.00 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
| [T18 · La Rascasse](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=2933.00) | right | 2933.0 | 10.50 | 0.72 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
| [T19 · Antony Noghès](https://smartrace.xiaotianfanx.com/?view=driver&car=aeroFormula&track=monaco-gp&at=3022.00) | right | 3022.0 | 9.90 | 0.48 | 0.00 | 0.23 | 0.00 | 0.00 | 1.10 |
