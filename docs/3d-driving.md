# Driving view (historical)

The following notes describe the previous renderer. See [the current driving replay](drive-3d.md) for the Blender and WebGL implementation.

SmartRace has two main surfaces: the existing track map and a procedural 3D driving view. The driving view starts with the driver-seat camera and offers an external chase camera fixed to the car. Camera selection is remembered locally, independently of saved study data.

## Shared simulation

Both surfaces consume the same candidate `LapResult` and `LapFrame`. Playback rate, pause, restart, whole-lap scrubbing, graph seeking, direction selection and section selection keep their existing meaning. A paused seek places the car and camera at the requested sample immediately. The driving view uses whole-lap telemetry; the map retains its previous pan, rotation and zoom when switching views.

Line edits rebuild the candidate road overlay from the recalculated result. The road ribbon uses the existing `TrackDefinition` centerline, width, elevation and banking. The reconstruction therefore inherits the source geometry’s stated quality. Curbs, marker posts, numbered boards and surrounding terrain are generic study graphics.

## Coordinate and pose contract

The model uses east/north with a separate elevation. Three-dimensional positions map to `(x, elevation, -y)`. A vehicle’s local axes are right `+X`, up `+Y` and forward `-Z`; model units are meters.

The car position is the exact interpolated telemetry position. Orientation is reconstructed by interpolating neighboring central tangents and the bank cross-slope, avoiding abrupt segment-heading changes. The camera is attached to this pose rather than running a separate time or follow controller. This keeps reverse travel, paused seeking and the closed-lap seam consistent.

## Vehicle assets

All vehicle geometry is original and procedural. Formula · Aero has an open cockpit, front and rear wings, sidepods, mirrors, suspension links, a steering wheel and four detailed wheel assemblies. Touring and Momentum use distinct closed-body silhouettes with a shared articulated wheel system. Driver-view occluders are hidden only in the cockpit camera.

Front-wheel yaw follows the equivalent road-wheel steering angle. The cockpit wheel follows the steering-wheel angle. Tire phase follows traveled distance divided by tire radius, including completed laps during continuous playback. This is visual animation of the existing geometric steering model; it adds no independent tire or suspension dynamics.

## Rendering and compatibility

The 3D module loads on demand. The primary renderer is Three.js WebGL, with capped pixel ratio, simple lighting, no real-time shadow maps, batched road ribbons and instanced roadside markers. Car, geometry, textures and GPU resources are released when the 3D view is closed or replaced. Browsers without WebGL2 use Three.js’s software SVG renderer with the same three-dimensional geometry, pose and controls; lighting and surface detail are simplified.

Pedal colors use the same classification as the map: braking above 3% is orange, throttle above 5% is teal, and the remaining segments are lime. Their meaning stays consistent across the map, 3D road and telemetry.

The rendering layer consumes the existing track, vehicle and result schemas without changing the portable study format. Additional circuits automatically inherit the driving view when they provide the same geometry contract.
