# Elevation research and adoption decisions

Reviewed 2026-11-16 for model `point-mass-1.4.1`. The expanded registry contains 17 layouts: 13 have estimated elevation profiles, while the three original Indianapolis study layouts and the newly added 2000–2007 Indianapolis Formula 1 course retain `flat-assumption` elevation. That flag is an explicit missing-data state, not a claim that the real venue is perfectly level.

## Installed profiles in the expanded catalog

The [circuit research record](circuits/RESEARCH.md) documents each layout, source, station registration, filtering choice, and known discrepancy. The generated [import report](circuits/import-report.json) records the resulting height excursions and maximum modeled grades.

| Source family | Installed layouts | Height reference and limits |
|---|---|---|
| Published Formula 1 topography illustrations | Circuit of the Americas, Hockenheimring, Red Bull Ring, Sepang, Silverstone, Spa-Francorchamps, Yas Marina 2009–2020 | Digitized, corner-registered profiles use a local relative datum (局部相对高程基准). The graphics do not identify an absolute vertical datum, and their raster and schematic placement limit station precision. |
| Published TSL altitude illustration | Brands Hatch GP | Local relative datum; the endpoint closure correction and uncertainty in horizontal registration are retained in the source record. |
| Copernicus GLO-30 | Portimão, Istanbul Park, Mont-Tremblant | EGM2008 orthometric heights (正高), sampled from an approximately 30 m digital surface model (数字表面模型). Vegetation, structures, and neighboring terrain can contaminate the road estimate. |
| Operator engineering gradients | Jarama | Integrated longitudinal gradients use a local datum. The plan's segment lengths and headline lap length disagree, and the integrated loop has a closure residual; both are recorded before normalized stationing and closure correction. |
| Transfer from the historical profile | Yas Marina 2021+ | Shared road segments inherit an approximate registered historical height. Rebuilt connections are interpolated; this is explicitly a reconstruction, not a measured modern profile. |
| No accepted longitudinal profile | All four Indianapolis layout records | Flat elevation is retained. The 2000–2007 F1 diagram also lacks a verified geographic registration, and its real oval banking is not reconstructed. |

All installed non-flat profiles are marked `estimated`, not surveyed. Their heights are applied to both the road shown in 3D and the trajectory used for timing. Height along a centerline does not establish signed banking/crossfall (横坡); none of these source types is used to invent a bank-angle profile.

The Formula 1 illustrations are historical: they describe their published layout era. In particular, the 21-turn Yas Marina profile cannot be applied directly to the revised 16-turn course. Source URLs, licensing, and the precise adoption choices are retained in the [per-circuit research and manifests](circuits/RESEARCH.md).

## Indianapolis evidence and retained flat assumptions

- [Indiana Spatial Data Portal: 2016–2020 statewide elevation](https://gis.iu.edu/s/isdp/page/20162020elevation) provides public-domain Quality Level 2 LiDAR and 2.5 ft bare-earth DEM products. Marion County has 2016 LAS and GeoTIFF coverage. The page specifies NAD83 StatePlane Indiana coordinate systems and US survey feet. Individual product metadata must establish the vertical datum before conversion.
- [USGS Elevation Point Query Service accuracy](https://www.usgs.gov/faqs/how-accurate-are-elevations-generated-elevation-point-query-service-national-map) explains that interpolated DEM values depend on the source resolution and are not precisely surveyed point heights. A convenient point query is not sufficient evidence for small track-surface rises or crossfall.
- [Tom Long's 2017 SCCA Runoffs analysis](https://www.mazdamotorsports.com/2017/01/23/indy-runoffs-turn-by-turn-analysis-by-tom-long/) describes a gradual rise at T2. This establishes a qualitative feature but does not supply a station-by-station height profile.
- [IMS road-course conversion account](https://www.indianapolismotorspeedway.com/news-multimedia/news/2015/05/11/from-road-course-to-oval-inside-the-massive-transformation-at-ims) confirms temporary roadside/fence braking markers. It does not document their exact stations for the installed historical layouts.

### Why the original bundled GPS altitude was not applied

The original AIM-derived SCCA trace has 219 points with whole-meter altitude values. One height is zero, while the others span 218–233 m; neither a vertical datum nor height accuracy is documented. The older GP GeoJSON contains a single venue altitude property rather than a longitudinal profile. The Sport layout was traced from a diagram. None provides a verified surface-height profile that can be transferred directly.

Those three original planar reconstructions were resampled and uniformly scaled to a documented lap length. They are reference geometries, not registered game meshes or surveyed road-edge models. Attaching a modern terrain raster to those local coordinates without undoing their transforms and checking the historical route could place a sample on grass, a wall, a different road section, or a modified corner. A dataset being available in the same county does not establish those correspondences.

The separate 4,192 m, 13-turn F1 course was reconstructed from a historical layout SVG. It is not the later Sport, GP, or SCCA study route. Its source has no measured geographic transform, and no reliably registered historical road-height or signed banking profile was found. It therefore retains its own explicit flat assumptions rather than borrowing another Indianapolis layout's heights.

## Effect on the current physics model

Elevation changes the trajectory's spatial length and the gravity and road-loading terms used to solve feasible speed. Model 1.4.1 checks analytic tangent-grade extrema inside the displayed continuous trajectory and conservatively bounds instantaneous wheel-force and axle-grip demand. The average segment grade is still used for gravitational work, preserving zero net gravitational work around a closed lap. The [continuous grade-force analysis](trajectory-physics-v8.md) explains why those two uses of grade must remain separate and records the regression results.

This correction does not increase source precision or infer missing banking. The default optimization also leaves vertical-curvature loading at crests and dips disabled; the optional mode retains a separate endpoint-based estimate outside the analytic grade-bound guarantee. Estimated elevation can improve broad climbing/descending behavior while still leaving local braking and crest behavior uncertain.

## Adoption path

1. Match the exact layout and date; retain original geodetic coordinates and the local-to-geodetic transform.
2. Obtain the relevant DEM/LAS tile with source metadata, horizontal CRS, vertical datum, units, acquisition date, resolution and accuracy.
3. Register canonical start/finish and along-track stationing to the same physical route. Inspect road points and transitions; reject no-data values and obvious GPS spikes.
4. Convert units/datum explicitly, filter terrain noise at a defensible physical scale, and close the profile continuously. Crossfall/banking needs separate left/right surface evidence.
5. Import a `smartrace-elevation` profile with matched track ID and canonical length, sources and declared registration. Review the height/grade plot and 3D surface before treating timing changes as useful.

The importer checks structure, station coverage, numerical plausibility and layout identity. It cannot independently certify a source or the importer's registration claim. Researched built-in profiles are part of the versioned circuit records. User-imported overrides remain browser-local, separate from line presets, and can be exported with their provenance or removed to restore the built-in reference profile, including its flat assumption where applicable.

A changed elevation profile changes the physical track fingerprint. A stock optimized setup is no longer presented as a validated search for that modified road. Existing line edits remain usable, but any lap-time comparison must be recalculated with the active profile; the [parameter guide](parameter-guide.md) and [optimization pipeline](optimization/README.md) explain these distinctions.

## Distance-board decision

Boards in this release are generated study references at 150, 100 and 50 m before a suitable corner-entry anchor, subject to available approach length. They are measured along canonical track stationing, not the editable racing line. They move to the outside of the upcoming turn in the selected travel direction and face approaching traffic. This convention applies across the expanded catalog; it is not a surveyed reconstruction of each venue's installed markers or a claim that those distances are the correct braking points for every car.

The schema permits explicit researched marker stations to replace this convention. The map suppresses boards at Fit scale; 3D numbers are actual geometry and remain legible in the software renderer.
