# Driving view verification · 2026-11-16

All 28 automated tests pass, including six new pose/geometry checks and a resource-lifecycle test for the software renderer. Tests cover exact shared frame positions, continuous orientation at sample and lap boundaries, reversed travel, bank sign, closed road meshes, consistent pedal classification and disposal of expanded/shared resources. The final software-renderer check also passed independently after its interior-layer adjustment.

The managed Chrome browser has GPU rendering disabled. Its functional SVG compatibility renderer was used for visual and interaction verification; hardware WebGL rendering was not available for direct visual inspection.

Browser checks included Formula driver/chase views, Touring chase view, Momentum driver view, both travel directions, 4× playback, paused timeline seeking, section selection and a live apex-parameter edit with recalculated section delta. The edit was restored after verification. Map camera pan/zoom/rotation remained identical after switching to 3D, seeking and returning to Map. In 3D, all four telemetry lanes retained whole-lap navigation.

The 390×844 responsive iframe presents a compact header, 3D viewport and camera controls, four telemetry lanes, and then the turn inspector. The speed/steering HUD and pedal legend remain readable against the car body.

[Driver and chase views in the original screenshot archive](https://github.com/XiaoTianFan/smartrace/tree/5ae2df8999dc8a420cac98a7cdeb17bd0d620090/docs/screenshots).
