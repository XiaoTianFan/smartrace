# SmartRace parameter and friction-circle reference

This guide describes the controls implemented by model `point-mass-2.0.0`. The app calculates a continuous racing line (赛车走线), a feasible speed profile, and estimated lap and section times. The three [dry qualifying representatives](pace/README.md) combine published dimensions and limits with inferred effective forces. Track geometry, layout eras, and elevation limitations are documented in the [circuit research record](circuits/RESEARCH.md).

## Optimized starting setups

Registered track/default-car/direction combinations use offline lap-time searches as their canonical baselines when a compatible validated record is available. A fresh study initializes separate baseline and candidate copies of the searched setup. The registry covers 222 combinations across 37 layouts, three default cars and two directions. The [Grand Prix study](pace/season26/README.md) explains how local air density and the Formula setup enter the search. Each has its own periodic control polygon and adjustments. The values listed in the table below describe the static **reference parameters**, retained for the search report and the explicit **Original parameters** action. See [the optimization pipeline and results](optimization/README.md) for the method, numerical validation, and case results.

A compiled setup is eligible only when its model version, physical track fingerprint, vehicle fingerprint, direction, and validation checks match the active study. Custom vehicle values or imported elevation can make a stock search inapplicable. Restoring a local session, shared study, named preset or imported setup preserves the candidate experiments but refreshes both eligible baselines from the current catalog. This normalization runs on every restore, including after catalog updates. **Apply optimized** in the Model drawer explicitly adopts the compatible result as the active candidate when one is available. Search results describe the selected source geometry and model, not measured game or real-world performance.

## Global, Section, direction, and baseline

**Global** sets the starting values for every corner in the active direction. **Section** changes the currently focused corner. Section sliders display the effective value, but the saved value is an additive adjustment to Global:

`effective = clamp(global + section adjustment, allowed minimum, allowed maximum)`.

For example, setting a section's entry width to 62% while Global is 82% stores an adjustment of −20 percentage points. Raising Global to 90% then makes that section 70%. A section does not become independent of later global edits. Clamping can hide part of an adjustment when a value reaches its limit.

Forward and reverse directions retain separate candidate and baseline line setups. Positive apex shift always means later **in the selected direction**; inside/outside and left/right also follow that direction. The vehicle configuration applies to both directions. **Reset section** restores the searched corner adjustment while retaining the current Global values. **Reset direction**, shown in Global mode, restores the complete searched setup for that track, default car, and direction. When no compatible stock search exists, these controls use the original generic fallback. The Model drawer also offers **Original parameters** to restore the static reference explicitly.

**Set as baseline** copies the current candidate's line and effort settings as an explicit comparison override for the current study. **Reset baseline** restores the current validated optimization result for the active track, car configuration and direction; it leaves the candidate and the other direction unchanged. Both lines use the **currently configured car**. Changing car configuration assigns the corresponding baseline in both directions and retains deliberate candidate edits; an untouched candidate adopts the matching searched seed. The baseline is not a frozen historical car result.

Study exports retain the vehicle configuration and both directions' setup pairs, but loading the study reapplies eligible canonical baselines. Candidate experiments remain reusable. For custom physical inputs without a matching search, restoring an existing study preserves its comparison; creating or explicitly resetting one uses the generic reference and is labeled accordingly. See [the complete baseline policy](baseline-policy-v9.md).

The Section editing scope refers to a corner and its associated approach/exit behavior. Authored timing sectors (计时分段), shown at sector lines, are a separate division of the lap.

## The thirteen controls for line, effort and pedal timing

On a searched line, the geometry controls request **changes** to a smooth spatial curve. Its neutral settings are 92% entry, apex and exit width, zero shifts, zero biases and full effort. A displayed 92% therefore need not equal a measured lateral position of 92%. The percentage controls move in steps of one percentage point. Pedal timing uses whole metres and hundredths of a second. The actual edge gap appears in the Track position graph in the Model drawer.

The independent **Original parameters** action drops the spatial guide and restores the single set of static targets below.

| Control | Range; original reference | Meaning and effect |
|---|---|---|
| **Apex shift** — 弯心偏移 | −35% to +35%; **+5%** | Shifts the requested apex target along the authored corner interval. +10% requests a target later by one tenth of that interval's length, before internal limits and fitting. Later contact can open the exit but demand a tighter entry; earlier contact can favor entry momentum while constraining the exit. The benefit depends on the following straight or turn. |
| **Entry width** — 入弯外侧宽度利用 | 0–100%; **82%** | Sets the entry target's distance toward the outside edge as a fraction of the usable outside half-width, measured from the road centerline. A larger value opens the approach; a smaller value can preserve positioning through connected turns. |
| **Exit width** — 出弯外侧宽度利用 | 0–100%; **82%** | Sets how much usable outside half-width the exit target uses. More width can unwind curvature and support acceleration. Holding a tighter exit may improve entry to the next corner. |
| **Turn-in shift** — 入弯点偏移 | −30% to +30%, **0%** | Moves the approach target along the road as a fraction of the corner length. Positive means later. |
| **Apex width** — 弯心宽度 | 0–100%, **78%** | Aims the center of the vehicle towards the inside of the turn. |
| **Exit shift** — 出弯点偏移 | −30% to +30%, **0%** | Moves the exit target along the road. Positive leaves more length to unwind. |
| **Straight bias** — 直道偏移 | −100% to +100%, **0%** | Positive requests left on the following straight, negative requests right. A squared sine smoothly brings the adjustment to zero at each end. Linked turns and gaps of 35 m or less have no independent straight. |
| **Inside bias** — 内侧偏置 | −40% to +40%; **0%** | Moves the geometric targets toward the inside when positive and outward when negative. It changes entry, apex, and exit targets with different strengths; it is not a steering command or a uniform percentage of road width. A shorter, tighter path can lose more speed than it saves in distance. |
| **Braking effort** — 制动力利用率 | 55–100%; **100%** | Scales the available wheel-braking force in the associated approach. Lower values usually require an earlier or longer braking phase. The speed solver chooses the braking location needed to meet the subsequent speed constraints. This setting is not a direct braking-point coordinate or a fraction of vehicle speed. |
| **Throttle commitment** — 驱动力利用率 | 55–100%; **100%** | Scales usable propulsion in the associated exit and following connection, subject to engine, driven-axle grip, and speed limits. Lower values generally reduce acceleration and can propagate a time loss down the next straight. A 100% setting permits all available propulsion; it does not require a 100% telemetry pedal reading throughout the lap. |
| **Lift early** — 提前收油 | 0–100 m, **0 m** | Stop adding drive this far before a sustained braking application. A 25 m coast at 300 km/h lasts about 0.30 s. The solver recalculates speed after the change. |
| **Brake release** — 松刹车时间 | 0.10–1.00 s, **0.25 s** | Time for a full-scale release. A longer release can move braking earlier. A partial input takes proportionally less time to unwind. |
| **Throttle pickup** — 油门建立时间 | 0.10–1.50 s, **0.28 s** | Time for a full-scale increase on exit, subject to the driven tyres’ available grip. A longer ramp can change the entire following straight. |

The first speed solve supplies the braking landmarks. **Lift early** looks for at least 0.24 s of braking above 1% with a peak of at least 12%. It measures the coast along the path. The [pedal solver](../src/model/pedalEnvelope.ts) updates the effort limits around the whole lap, including across the finish line.

### Adjust a position directly

On an editable searched line, open **Inspect track use** or **Compare by distance** in the model panel. Pick a point on the track-position strip and expand **Adjust line**. Choose an edge, the centre, a measured lane when available, or a signed offset. Positive metres point left in the current direction. Targets leave half the car width plus 0.38 m at the edge.

The **Blend distance** is the available length on **each side** of the chosen point. Its initial value is about two seconds of travel, rounded to 10 m and clamped to 60–220 m. The editable range is 50–320 m. The car must still approach the target smoothly and follow the road. Read **Actual offset** to see how close the solved path gets. The preview shows the new line, speed and lap change. **Apply tested line** stores the changed guide in the candidate and leaves the baseline alone. **Undo line edit** can step back through up to eight consecutive changes while the panel stays open and the candidate still matches. It is possible to scrub, edit another point and repeat.

An **Arc** changes the shape of one bend on a stock setup. A named driver trial instead changes a set of section controls. **Try fastest line** loads a separately checked solution when available. A gain in minimum speed can cost time elsewhere, so all three are full-lap trials. [The research notes](pace/README.md) explain the checks and assumptions.

### What the geometric percentages mean precisely

Usable half-width is the road's left or right half-width minus half the vehicle width and the clearance margin, normally 0.25 m. The width sliders refer to this space for the **car center**, after body clearance has been reserved.

With `q = +1` for a left corner and `−1` for a right corner, the normalized lateral targets are:

```text
entry = clamp(q × (−entryWidth + 0.5 × lineBias), −0.97, +0.97)
apex  = clamp(q × ( apexWidth  + 0.4 × lineBias), −0.97, +0.97)
exit  = clamp(q × (−exitWidth  + 0.5 × lineBias), −0.97, +0.97)
```

The longitudinal apex target adds `apexShift` and the vehicle-fit apex offset to the authored reference. Their combined shift is limited to ±35% of the corner interval, and the resulting target stays between 12% and 88% of that interval. Entry and exit targets retain at least 9% of the interval on either side of the apex. These are soft targets for a smooth, road-constrained curve. Adjacent targets closer than 4 m are merged as a compromise, so the fitted line need not pass through every requested point exactly.

Braking effort is assigned according to the next authored corner reference apex; throttle commitment follows the preceding one. Thus an edit can affect the straight connected to the corner, not only the region enclosed by its start and end markers. Changing only these two effort controls changes speed and timing on the existing path.

### The apex circle follows the fitted result

The displayed apex (实际走线弯心) is found from the **calculated candidate line's closest lateral approach to the inside road edge** within each corner interval. Map and 3D markers use this same result. Clearance is measured from the car center to the inside edge along the road's local cross-section; the path constraints account for body width separately.

The authored reference apex remains a track annotation and an input to fitting. The moving marker is an output of fitting. It can differ from the requested target, the point of minimum speed, and the point of maximum curvature. If a broad contact region has practically equal clearance, the location nearest the requested apex target breaks the tie. Geometry edits can move the circle; a pure braking/throttle edit can change the time of reaching it while leaving its position unchanged.

## Vehicle configuration

The configuration button beside the vehicle selector opens a draft. **Apply** uses it and remembers the last applied setup for that base vehicle. **Save & apply** also adds or updates a named browser-local copy. Renaming an existing saved setup creates another named copy. **Reset to base** restores the built-in values in the draft; applying commits that choice to the current study. **Import JSON** stages a compatible vehicle or study snapshot for review; **Export JSON** downloads the validated current draft. Closing without applying leaves the active car unchanged.

Ratios are fractions: 0.45 means 45%, not 0.45%. The listed ranges are accepted configuration limits, not claims that every combination describes a realistic car.

### Chassis — 底盘

| Field | Unit; accepted range | Effect in the model |
|---|---|---|
| **Mass** — 质量 | kg; 200–3000 | Running mass including driver and fuel. Lower mass increases acceleration for a given wheel force and increases aerodynamic load relative to weight. With constant friction and no aerodynamic load, ideal tyre-limited acceleration does not simply increase as `1 / mass`, because available tyre force also scales with weight. |
| **Width** — 车宽 | m; 0.8–2.6 | Reserves body clearance from the road edges, changing the available racing-line corridor, and scales the displayed car width. Drag and downforce areas remain separately configured. |
| **Wheelbase** — 轴距 | m; 1–4.5 | Sets front-to-rear axle distance. A longer wheelbase reduces longitudinal load transfer for the same CG height and tyre force. It also increases the road-wheel angle required for the same curvature and changes model geometry. |
| **CG height** — 重心高度 | m; 0.1–1.2 | A higher center of gravity increases front-to-rear load transfer (载荷转移) under acceleration and the reverse under braking. This can help rear-drive traction while unloading the front axle. The model does not infer body roll or rollover from this field. |
| **Front weight fraction** — 静态前轴配重 | ratio; 0.25–0.75 | Fraction of level-ground static weight on the front axle. It affects normal load and the steady lateral force split needed for yaw equilibrium. Its effect depends on drivetrain and aerodynamic balance. |
| **Steering ratio** — 转向传动比 | handwheel:road-wheel; 5–30:1 | Multiplies the equivalent road-wheel angle to display steering-wheel rotation. **Display-only:** it changes neither tyre grip, fitted racing line, nor lap time. The estimate is `road-wheel angle = atan(wheelbase × curvature)`, followed by multiplication by the ratio. |

### Powertrain — 动力传动系统

| Field | Unit; accepted range | Effect in the model |
|---|---|---|
| **Drivetrain** — 驱动形式 | FWD / RWD / AWD | Front-wheel drive uses front-axle propulsion grip; rear-wheel drive uses rear-axle grip. All-wheel drive uses an ideal allocation based on each axle's remaining capacity. No adjustable differential or fixed front/rear torque split is modeled. |
| **Wheel power** — 轮上功率 | kW; 10–1500 | Power delivered at the driven wheels. At increasing speed, available engine force approaches power divided by speed. This is wheel power, so a further drivetrain-loss factor is not applied. |
| **Drive-force limit** — 驱动力上限 | N; 500–100000 | Effective low-speed wheel-force cap representing wheel torque and gearing. More force helps while this cap is active; the power or tyre limit can take over. |
| **Speed limiter** — 速度上限 | km/h; 60–500 | Hard speed ceiling. Raising it affects the result only when power, drag, grip, and available straight length allow the car to reach the old ceiling. |
| **Driven-axle utilization** — 驱动轴抓地利用率 | ratio; 0.4–1 | Fraction of remaining combined-grip capacity usable for propulsion. It applies in addition to corner throttle commitment. It is neither a torque-split setting nor brake bias, and it does not scale braking grip. |

Before grip and effort restrictions, the propulsion force is `min(drive-force limit, wheel power × 1000 / max(speed, 1))`, using speed in m/s. Increasing power will not fix an exit already limited by tyre traction; straight-line gains can still occur after that limit recedes.

### Tyres and brakes — 轮胎与制动

| Field | Unit; accepted range | Effect in the model |
|---|---|---|
| **Tyre friction** — 轮胎摩擦系数 | μ; 0.4–2.5 | Reference tyre-road friction coefficient. The effective value accounts for aerodynamic load. Ideal force capacity is `μ_eff × normal load`, shared by turning and longitudinal force. Increasing it can improve cornering, braking, and traction, subject to other active limits. |
| **Tyre load sensitivity** — 轮胎负荷敏感度 | ratio, 0–0.5 | With sensitivity `s`, the model uses `μ_eff = μ / (1 + s × downforce / (mass × g))`. Two car weights of downforce add twice the configured sensitivity to the denominator. |
| **Brake-force limit** — 制动力上限 | m/s²; 2–60 | Maximum wheel-braking force divided by whole-car mass. Actual braking may be grip-limited below this value. Drag and gravity also affect net deceleration, so this setting is not the final measured deceleration or pedal percentage. One standard g is 9.80665 m/s². |
| **Rolling resistance** — 滚动阻力系数 | Crr; 0.003–0.05 | Rolling resistance equals Crr times normal load, including modeled downforce. It opposes travel, reduces propulsion performance, and increases coasting deceleration. |

### Aerodynamics — 空气动力学

| Field | Unit; accepted range | Effect in the model |
|---|---|---|
| **Drag area** — 阻力面积 | CdA, m²; 0.1–3 | Effective drag coefficient times reference area. Drag is `0.5 × air density × CdA × speed²`; increasing it reduces high-speed acceleration and top speed while contributing aerodynamic deceleration. |
| **Downforce area** — 下压力面积 | ClA, m²; 0–10 | Positive downward aerodynamic load is `0.5 × air density × ClA × speed²`. It increases normal load and potential grip, especially at high speed. Drag area is independent: the app does not automatically add the drag penalty of a real wing change. |
| **Straight drag reduction** — 直道减阻 | ratio, 0–0.6 | Fraction of closed-wing CdA removed during full deployment. |
| **Straight downforce loss** — 直道下压力损失 | ratio, 0–0.7 | Fraction of closed-wing ClA removed in the same windows. Set both values to zero for fixed aero. |
| **Front aero fraction** — 前轴下压力比例 | ratio; 0.15–0.85 | Fraction of aerodynamic downforce assigned to the front axle. It changes which axle has spare combined grip. At zero downforce area it has no effect. It does not directly prescribe a transient understeer or oversteer response. |

Formula uses 805 kg, 2.00 m width, a 3.60 m wheelbase and 630 kW at the wheels. In a full [straight-mode window](../src/data/straight-zones.json), drag area drops from 1.68 to 1.1592 m² and downforce area from 6.8 to 4.76 m². Opening takes 15 m and closing takes 20 m. These windows are fixed to each layout and direction. Changing your brake point does not change the window. GT and Cup have fixed wings by default.

### Why a car change can change the racing line

Each stock vehicle has a separate minimum-time search. A change in width changes the available corridor, and all physical changes trigger a fresh speed calculation. If you keep an edited spatial guide while changing the car, the app constrains the guide to the new width and leaves its principal shape in place. A browser edit never triggers the offline optimizer.

A generic line without a guide uses the smaller family of fitted paths. Steering ratio affects the displayed steering angle only. None of these searches proves a global optimum.

## Trajectory consistency

The speed solver and steering use the analytic curvature of the same continuous C2 path shown by the car. Model 1.4.0 introduced this agreement, including interior curvature extrema and acceleration/braking checks at both endpoint speeds. Its predecessor's 16 m curvature smoothing is retained only in the explicit historical benchmark mode; those historical times are not current-model search baselines. See the [version 1.4.0 trajectory correction](trajectory-physics-v7.md).

Model 1.4.1 also bounds the continuous tangent grade (纵坡) inside each segment. It uses conservative road-normal load, lateral demand, gravity, and rolling-resistance bounds so an elevated segment's average slope does not conceal a sharper local force demand. Average grade remains the basis for gravitational work; the extrema constrain feasibility rather than inventing extra uphill work. Exactly flat, zero-bank behavior is unchanged. The [version 1.4.1 force analysis](trajectory-physics-v8.md) documents the correction and its verification. Reference, global, and joint search-stage times always use the same current model.

Elevation remains an input estimate whose quality depends on its source. The default calculation does not model extra normal loading from vertical curvature at crests and dips. The optional vertical-curvature mode is not enabled by the stock optimization pipeline and is not covered by the new analytic grade-bound guarantee. See [elevation adoption decisions](elevation-research.md) and the [circuit-specific source limitations](circuits/RESEARCH.md).

## Reading the live friction circle — 摩擦圆

Click the turn title to switch between the technique detail and the live circle. Line controls remain available. The car, pedals, circle, map, and 3D view all use the current candidate lap solution during playback and manual seeking.

The circle's horizontal axis is **left/right tyre force**, with left plotted left. Its vertical axis is **drive/brake**, with drive upward and braking downward. In stored data, lateral is positive left and longitudinal is positive drive. The dot's distance from the center is combined utilization: the inner guide is 50% and the outer guide is 100% of that circle's instantaneous ideal capacity.

For each selected circle, the normalized coordinates are `Fx / (μ_eff Fz)` and `Fy / (μ_eff Fz)`. Utilization is their vector magnitude. Total uses total force and total normal load. Front and Rear each use that axle's force and load, including longitudinal load transfer and aerodynamic balance. Braking and AWD propulsion use ideal available-grip allocation; FWD or RWD propulsion uses its driven axle.

**A Total dot inside the rim can coexist with a saturated axle.** A rear-drive car can exhaust rear traction while its front tyres retain spare capacity. The front/rear percentages remain visible for this reason. The model's overall grip diagnostic is the larger of the two axle utilizations, not the magnitude of the Total dot. Percentages are not clipped in the underlying data; a value above 100% indicates demand beyond that ideal capacity rather than extra available grip.

The G readouts are explicitly **whole-car tyre-force equivalents** (轮胎力等效 G): tyre force divided by total mass and by 9.80665. They remain whole-car values even with Front or Rear selected. The longitudinal force comes from:

`tyre force / mass = net acceleration + aerodynamic drag / mass + rolling resistance / mass + grade gravity`.

Thus a car holding a steady speed against drag can show positive drive force with zero net acceleration. Lateral tyre demand also accounts for the support supplied by road banking. These distinctions prevent drag, hill gravity, or bank support from being falsely charged to the tyres as raw acceleration demand. The available circle also changes with speed-dependent downforce and road loading.

The short trail shows recent demand. Stored force snapshots are held within the same simulation integration segment as their associated pedal and force calculation, avoiding an interpolated combination the solver never used. Older imported lap results without this telemetry show unavailable; a newly calculated legacy vehicle profile without axle parameters can supply an aggregate circle only.

## Interpreting gains and model limits

Compare the complete corner, its next connection, and the lap delta. A slower minimum speed can accompany a better exit and lower lap time; a locally quicker exit can compromise the next entry. Set a baseline, change one parameter, and inspect the speed, pedal, steering, and friction histories together. This makes the source of a predicted gain easier to identify.

The model uses quasi-static axle loading (准静态轴荷), aerodynamic load sensitivity, ideal force allocation, and a kinematic steering estimate. It does not calculate tyre slip angle, slip ratio, drift, tyre temperature/wear, left/right load transfer, transient suspension response, or a calibrated engine/gearing map. A friction-circle trace describes the current model's force demand, not a measured drift state. Real combined-slip tyre behavior is nonlinear and is not fully represented by an ideal circle [4]. Road geometry, elevation provenance, and vehicle calibration therefore govern how closely estimated times transfer to a particular game or real car.

## Sources and implementation references

The control ranges and behavior above are verified against this repository, principally `src/model/engine.ts`, `src/model/vehicleDynamics.ts`, `src/model/vehicleConfiguration.ts`, `src/lib/racingApex.ts`, `src/lib/vehicleConfigurations.ts`, `src/App.tsx`, and the turn/vehicle/friction UI components. Public references provide the underlying concepts; they do not validate the app's particular calibrations.

1. Scott Mansell, Driver61, [How to Drive the Perfect Racing Line](https://driver61.com/uni/racing-line/): braking, turn-in, apex, exit, and the trade between entry speed and the following straight.
2. NASA Glenn Research Center, [Modern Drag Equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/modern-drag-equation/): the velocity-squared drag equation and the meaning of coefficient and reference area.
3. MathWorks, [Vehicle Body](https://www.mathworks.com/help/sdl/ref/vehiclebody.html): longitudinal force balance, road incline, CG height, and front/rear normal-load equations.
4. Raymond Brach and Matthew Brach, SAE Technical Paper 2011-01-0094, [The Tire-Force Ellipse (Friction Ellipse) and Tire Characteristics](https://saemobilus.sae.org/papers/tire-force-ellipse-friction-ellipse-tire-characteristics-2011-01-0094), [DOI: 10.4271/2011-01-0094](https://doi.org/10.4271/2011-01-0094): limitations of ideal circles/ellipses and the dependence of actual combined tyre forces on nonlinear slip behavior.
