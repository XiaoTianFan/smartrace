# Optimized defaults verification

## Automated verification

- **104 unique Node tests pass**, with zero failures, cancellations, skips or pending tests. The completed runs contain 101 noncatalog tests and three catalog integration tests; their test names do not overlap. This is the aggregate of two completed runs, not a claim that one invocation produced both logs.
- The three catalog tests check every registered layout, stock car and direction, reproduce **all 102 published lap times** using the actual 1 m app solver to within `1e-7` seconds, retain force and clearance feasibility, and invalidate fingerprints when geometry, altitude or vehicle physics changes. The other 101 tests cover the imported layout registry, geographic registration, turn order, elevation provenance, search, grade-dependent force bounds, telemetry, configuration portability and existing behavior.
- `npm run check:optimized` confirms **102/102 current combinations**: 17 layouts × three stock car models × two directions. Every record uses model `point-mass-1.4.1` and optimizer `coupled-lap-search-1`, has current geometry/car fingerprints, and passes both recorded validation flags. Every result passes the 0.5 m resolution check and the independent continuous-trajectory audit.
- All 102 searches retain the full per-case budgets of **160 global / 600 collective-turn / 48 fine trials**. The catalog records 82,752 actual evaluations, including 2,142 reference/validation evaluations outside those trial budgets. No budget or numerical tolerance was reduced for this catalog.
- `python tests/validate-schemas.py` validates **eight portable JSON schemas and 75 payload/semantic checks**, including the complete generated catalog and rejection of mismatched setup directions.
- `npx tsc --noEmit` and `git diff --check` pass.
- The two unabridged Node logs, aggregate counts and additional verification outputs are retained in [`test-results.txt`](test-results.txt). The complete 102-case matrix, evaluation totals and validation extrema are in [`benchmark-summary.md`](benchmark-summary.md); numerical validation for each case is also included in `results.json` and its per-case report.

## Browser verification — v8

The managed development preview was checked after completing the 102-case catalog. These are observed UI values; production verification is recorded separately when completed.

- Brands Hatch, Formula Aero, CW loads **1:18.205**, saving 3.960 s; CCW loads **1:17.917**, saving 3.851 s. Switching to Touring RWD while retaining CCW loads **1:38.106**, saving 4.100 s.
- Searching `Spa` ranks Circuit de Spa-Francorchamps before the Spain/Jarama match. Spa, Formula Aero, CW loads **2:06.732**, saving 3.097 s.
- Reversing Spa to CCW loads **2:07.192**, saving 3.194 s. Native keyboard selection of Momentum FWD in CCW loads **3:06.656**, saving 5.037 s, with the selected stock profile displaying 1,080 kg, 105 kW and FWD.
- Seeking to **0:19.155** displays T3 Raidillon, 266 km/h, 97% friction use and 13° right steering. Map and Chase 3D show the corresponding location; the 3D view visibly climbs the reconstructed uphill section.
- Driver-view playback advances to **0:20.571** and automatically focuses the T4 detail panel, while speed, steering and friction update to 265 km/h, 4° left and 33%.
- Spa's Model / sources drawer shows engine `1.4.1`, current reference **129.830 s**, global result **128.873 s**, joint result **126.732 s**, a **3.056 s** retained gain at 0.5 m and **829 evaluations**. The elevation profile is labeled estimated with a displayed 102.1 m range. `All results CSV` and `All setups JSON` links are present.

[V8 Spa map, driver view and results in the original screenshot archive](https://github.com/XiaoTianFan/smartrace/tree/5ae2df8999dc8a420cac98a7cdeb17bd0d620090/docs/screenshots).

## Historical browser verification — v7

The following observations and screenshots document the prior v7 preview. They are retained as historical evidence, not as a v8 browser check.

- Sport / Motorcycle, Formula Aero, CCW loads 1:33.130 with a −3.814 s comparison; reversing direction loads the distinct 1:32.793 setup.
- The same Sport study loads separate Touring RWD (1:55.308) and Momentum FWD (2:11.991) searched defaults when switching unedited stock cars.
- Original parameters restores 1:36.944; Apply optimized returns to 1:33.130. Global controls and section controls show their corresponding searched values. Reset direction restores the searched seed after a manual edit.
- Selecting T8 seeks to its calculated apex and displays its +0.029 s local tradeoff, matching the model report.
- Map and 3D driver views show the candidate; playing and pausing advances speed, steering, pedals, friction demand, current corner, and telemetry together.
- The Model / sources drawer displays the historical reference, corrected reference, global result, joint result, validation spacing, retained gain and evaluation count.

[V7 map and search results in the original screenshot archive](https://github.com/XiaoTianFan/smartrace/tree/5ae2df8999dc8a420cac98a7cdeb17bd0d620090/docs/screenshots).

## Interpretation

The catalog contains model estimates on reconstructed track geometry. Validation establishes internal consistency within this model and its stated tolerances; it is not measured GRID telemetry or a proof of the global optimum. The selected 1 m result is reported in the app; 0.5 m runs are an independent resolution check.
