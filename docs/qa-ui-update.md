# UI update verification · 2026-11-16

## Automated checks

- All 21 Node tests pass, covering the lap model, persistence, derived steering, exact viewport clipping, seam merging, disconnected arcs, empty/full views, rotated projection, two-pointer transformations, and camera containment at maximum zoom and 4× playback.
- Five JSON schemas and 25 payload/semantic checks pass, including legacy compatibility for optional steering fields.
- `git diff --check` passes.

## Browser checks

The managed Chrome preview was exercised at the desktop viewport and inspected in a 390×844 responsive iframe. The phone layout presents the map, playback toolbar, four telemetry lanes and then the inspector.

- Formula · Aero is selected after the one-time preference migration.
- Zoom and keyboard rotation change the chart bounds to the actual clipped track arc. A sampled rotated view used progress 0.49535–0.65860 and approximately 2.07–2.75 km.
- Changing direction while paused preserves the camera and updates the physical arc, without resetting telemetry to the whole lap.
- At maximum 18× zoom and 4× playback, the camera moves with the candidate car while the car remains inside the viewport. The charts follow the changing visible arc.
- Chart-local seeking while paused preserves the camera transform.
- Fit stays stationary during playback, with telemetry bounds exactly 0–1.
- The live HUD shows speed and signed steering. The steering plot is beneath braking. Legends, controls and inspector are compact; the large map title and visible gesture hint are absent.

Two-finger rotation, zoom and translation are covered by deterministic gesture-math tests. A physical multitouch device was not available in this browser session.

[Desktop layout in the original screenshot archive](https://github.com/XiaoTianFan/smartrace/tree/5ae2df8999dc8a420cac98a7cdeb17bd0d620090/docs/screenshots).
