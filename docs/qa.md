# Release verification

## Numerical and schema checks

- 11 repository tests pass: geometry reversal, closed-loop force feasibility, timing/playback consistency, local line edits, force utilization effects, symmetric reverse behavior and safe preset persistence.
- 5 JSON schemas pass specification validation and 20 actual/negative payload checks.
- 54 actual-layout scenarios (3 layouts × 2 directions × 3 vehicles × default/extreme setups) converge in three passes. Maximum force violation is below 1e-8 m/s²; minimum modeled boundary clearance is 0.423m.
- These checks establish numerical consistency under the supplied assumptions, not calibration to GRID or a real vehicle.

## Browser checks

- Direction switch changes encounter order, handedness, guidance and trajectory while preserving independent setups.
- A per-corner apex edit changes the actual line and neighboring section/lap estimates.
- Map zoom, fit and pointer pan work; SVG projection preserves physical handedness.
- Playback advances car markers and aligned telemetry; range dragging reaches the selected location; finish-line section wrapping is handled.
- Global braking effort adjusts the model; candidate and baseline are independently compared.
- Presets save and load; JSON export imports successfully; a complete study link is copied.
- Tablet landscape 1024×768, portrait 768×1024 and phone 390×844 layouts were inspected in a browser iframe with those viewport dimensions. This is responsive viewport testing, not a claim of physical-device testing.
- Phone order is header, track, telemetry, then detailed inspector. Lap delta remains available when the section rail is hidden.

## Material limitations

Exact GRID edition/layout correspondence remains unverified. Bundled geometry is traced, width is estimated and elevation/banking use flat assumptions. Short pedal pulses reflect instantaneous ideal control and approximate curvature; they are not recorded driving instructions. The optional model/source drawer carries these limitations and data provenance.
