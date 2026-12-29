# Smartplay interaction update · 2026-11-16

The map camera now controls a shared, unwrapped track-progress window for all four telemetry lanes. The window is calculated by clipping the actual closed candidate polyline against the viewport rectangle after rotation, scaling and panning. It includes segments whose endpoints are outside the view. Connected portions are merged across start/finish, and the component containing the visible candidate car is preferred. If the car is offscreen, the nearest visible component is used. A view containing no track has no trace data.

The whole-lap scrubber retains global navigation. Chart dragging seeks within the current visible arc. Candidate and baseline traces use identical physical progress bounds, while the two cars retain shared elapsed time. Selected section shading, corner ticks and cursor positions use the same unwrapped interval.

Camera controls support one-pointer pan, two-pointer pan/zoom/rotation, wheel zoom and keyboard rotation. Fit restores a complete-track view. Playback uses a damped edge-follow controller with a lower safety inset for the live HUD. Manual gestures temporarily suspend following; paused scrubbing does not move the camera.

The large map title and visible gesture instructions were removed. Layout selection remains in the compact header. Corner reference points are drawn directly on the candidate line. The lower-right display contains live speed and a modeled steering-wheel indicator; a fourth, signed steering lane sits beneath braking. Header, playback controls, map tools, legends and the turn inspector are more compact while preserving the square visual design.

Formula · Aero is the starting vehicle. The application applies that preference once to the browser's current working session, retaining its track and line settings. Named presets and shared studies retain their specified vehicle; later manual vehicle choices continue to restore normally.

Steering is a geometric estimate from equivalent road-wheel angle atan(wheelbase × curvature), multiplied by steering ratio. Positive denotes left in the selected travel direction. New samples and exports include both road-wheel and steering-wheel angle, together with resolved model parameters. Optional additions preserve compatibility with older v1 vehicle and lap exports. Steering parameters do not alter simulated lap time.
