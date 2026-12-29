# V9 verification: optimized baselines and Chinese interface

## Scope

This release changes baseline initialization/restoration and presentation text. It does not change track geometry, vehicle physics, the solver, or the 102 existing optimization results. The optimizer's existing build gate still checks every installed track × stock vehicle × direction fingerprint.

## Automated checks

The following focused command passed all **29 tests** with no failures:

```sh
node --import tsx --test tests/optimizedDefaults.test.ts tests/trackSearch.test.ts tests/persistence.test.ts tests/vehicleConfigurations.test.ts tests/i18n.test.ts
```

Coverage includes exact searched baselines for all 102 combinations, independent baseline/candidate copies, old-session normalization, preservation of edited candidates, direction-specific reset, vehicle switches, physical fingerprint rejection, portable studies, saved car configurations, bilingual search, all shipped circuit/guide/source translations, and template placeholder stability. `git diff --check` also passed.

## Observed browser checks

The managed preview was checked in desktop Chrome at 1362 × 940:

- Restoring the existing Spa / Momentum / counterclockwise study produced the searched baseline and zero difference for its searched candidate.
- Applying the original parameters changed the candidate to **3:11.692**, with **+5.037 s** versus the searched baseline. Pinning that candidate changed the difference to zero. **Reset baseline** restored the **+5.037 s** comparison without changing the candidate.
- Pinning the original-parameter candidate again and reloading restored the searched baseline and retained the original candidate. The Chinese language preference also survived the reload.
- Switching to Formula / Spa / counterclockwise selected its searched **2:07.192** candidate and baseline, with zero difference.
- Searching `印第安纳` returned all four installed Indianapolis layouts, including their Chinese names, lengths, turn counts and reference directions. Selecting Historic Sport / Motorcycle selected **1:33.130** for Formula counterclockwise, with zero difference.
- Switching from Chinese to English while paused at T7 preserved **0:37.174**, the **1:33.130** lap estimate and the selected setup values.
- Switching to Chinese during 3D playback retained the running state and advanced through T7 into T8. Pausing and returning to the map retained the current lap position.
- The Chinese map, 3D driver view, live friction circle, telemetry labels, original Indianapolis turn guidance, model/source drawer and full vehicle configuration modal were inspected. A wrapped rail heading found during review was made compact and non-wrapping.

The numerical model remains an estimate rather than calibrated GRID telemetry. This release did not repeat the full physics reproduction suite, since the solver and optimization inputs are unchanged; the focused tests and build gate cover the changed behavior. No claim of physical mobile-device testing is made.

## Screenshots

- [Chinese map and turn guide](screenshots/smartrace-v9-chinese-map.jpg).
- [Chinese 3D driver view](screenshots/smartrace-v9-chinese-3d.jpg).
- [Chinese vehicle configuration](screenshots/smartrace-v9-chinese-config.jpg).
