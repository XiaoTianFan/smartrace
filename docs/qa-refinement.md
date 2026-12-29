# Navigation, trajectory and elevation update

Verified 2026-11-16 using the managed preview and current source.

## Observed interface behavior

- On SCCA CW, Fit showed no distance boards. Zooming and following the T1 approach showed 150 / 100 / 50 m boards, with the car around x=50%, y=44% of the map surface. The map-derived telemetry window followed the visible arc.
- Driver and Chase showed the shared line, rotating car/wheels and the heading-up local minimap. SCCA CW showed T1/T2 ahead; CCW showed T14/T13. View controls and minimap did not overlap at desktop, 390 px phone or 768 px tablet widths.
- At 4.096× telemetry zoom, crossing the finish line retained span 0.244140625 lap. The cursor stayed at the center (observed normalized position 0.499998). Direct paused plot dragging preserved the window start exactly. Switching CW/CCW retained the same span.
- A deliberately mismatched elevation JSON was rejected without replacing the track. A clearly labeled synthetic ±8 m profile imported, displayed a 16 m range and about 1.2% maximum grade, changed the SCCA Formula model lap from 89.875 s to 89.908 s, produced a rising 3D road and survived browser reload. Reset restored the flat reference and its original timing. The synthetic profile was removed; no synthetic altitude is shipped as Indianapolis data.
- 390 px phone content had a 375 px client width and the same scroll width (the remaining width was the scrollbar). The four telemetry lanes, zoom controls and playback controls remained usable.
- 3D distance numerals initially suffered SVG painter-order overlap. The software path now orders each board by depth, then pole, face and digits. The corrected screenshot visibly shows complete 100 and 50 labels.

## Automated verification

The regression suite covers physical reversal, tire-force feasibility, time/progress consistency, local edits, trajectory continuity through S bends and the finish seam, elevation effects and import rejection, persistence, authored/generated distance boards, central map follow, telemetry wrapping/zoom, minimap locality, software mesh tolerance and resource disposal. JSON checks validate six contracts and imported/exported payload relationships.

## Rendering limits

The QA browser has no WebGL2 context, so visual checks used the official Three.js SVG fallback. WebGL geometry and transforms are covered by model/scene tests, but hardware rendering was not visually exercised here. A representative flat SCCA frame reported about 20 ms for the SVG render after optimization; this is an environment-specific observation, not a hardware performance guarantee.

Software-only ribbon simplification stays within 2 cm in XYZ and preserves input-color transitions. The shared simulation trajectory remains at approximately 1 m stations. The complete source retains the normal high-density WebGL path.

[Map and 3D refinements in the original screenshot archive](https://github.com/XiaoTianFan/smartrace/tree/5ae2df8999dc8a420cac98a7cdeb17bd0d620090/docs/screenshots).
