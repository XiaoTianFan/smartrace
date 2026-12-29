# Start-straight reference study

These photos informed the [pit buildings](../../tools/circuits/paddock.py), [grandstands](../../tools/circuits/structures.py) and [control towers](../../tools/circuits/landmarks.py). They are visual references only. The web build draws original geometry, materials and crowd layers. The models approximate scale and sightlines. Historical routes reuse some present-day structures.

| Site | Reference | Modeling decision |
| --- | --- | --- |
| Indianapolis · four configurations | [2000 pit lane](https://commons.wikimedia.org/wiki/File:Ims2.jpg) | Keep the pit terraces low, the Pagoda visible above them and the scoring pylon separate. Use the current pylon height for all years. |
| Austin | [Formula 1 hospitality suites](https://tickets.formula1.com/en/pc-3320-united-states-paddock-club) | Two broad white projecting decks, open spectator rails and recessed dark windows on the left. |
| Brands Hatch | [Formula E photography](https://www.fiaformulae.com/en/news/races/inside-formula-es-historic-move-to-brands-hatch-for-202627) | Compact glazed control room with a rounded front and scarlet cap. A lower row of garage suites steps away along the hill. |
| Hockenheim | [Pit lane, 2006](https://www.cr-images.de/events_gallery.php?event=2006_02&page=3) | Pale sectional doors, low eaves and narrow triangular braces. The race control building uses a simplified cylinder. |
| Istanbul | [Aerial view of pit lane](https://www.sozcu.com.tr/turkiye-15-yil-sonra-f1-e-geri-donuyor-pistin-son-hali-havadan-goruntulendi-p314081) | Double-height arched recesses on the left, red brick borders, a pale cornice and piers. The stands opposite have a scalloped silhouette. |
| Jarama | [Control tower photographs](https://www.coches.net/noticias/el-jarama-estrena-nueva-torre-de-control) | Single shaft, dark stacked glass boxes, repeated silver horizontal edges and a light crown. |
| Mont-Tremblant | [Starting grid](https://sportsmatik.com/sports-corner/sports-venue/circuit-mont-tremblant) | Freestanding glass starter’s box on the left with exposed stairs, a white peaked shade and the tree line visible behind the paddock. |
| Portimão | [Project photographs](https://dimeconsult.pt/projectos_desenv2.php?ano=2008&id=9&menu=pp) | Red fascia with a white outer frame, green-blue glass, a long single upper deck and the larger stand opposite. |
| Spielberg | [Architecture feature](https://www.redbull.com/gb-en/theredbulletin/architect-guenther-domenig-constructions) | Silver-clad asymmetrical media volume projecting above an inset stand. Keep seating visible underneath and broad apertures at either end. |
| Sepang | [Malaysian GP gallery](https://www.motorsport.com/motogp/galleries/malaysian-gp-thursday-in-photos/10313/) | Faceted projecting green glass boxes, pale service doors and individual dark folded roof plates. |
| Silverstone | [Wing photographs](https://oversteer48.com/silverstone-wing/) | Variable-height, inclined leading edges distinguish the Wing from the old straight’s hangars. |
| Spa-Francorchamps | [Grand Prix spectator view](https://www.spagrandprix.com/en/gold-1-pit) | Shorter upper roof, open terrace, white framing with red trim. The old endurance garages continue downhill after La Source. |
| Yas Marina · both configurations | [Abu Dhabi Media Office](https://www.mediaoffice.abudhabi/en/sport/khaled-bin-mohamed-bin-zayed-attends-final-day-of-15th-formula-1-etihad-airways-abu-dhabi-grand-prix/) | Tensioned white roofs above dark continuous terraces. Use a common architectural footprint across the two route eras. |

## Inspection

Use the start camera in each [Blender file](../../models/circuits). In the web replay, scrub back about 120 metres before the start line to see the overall silhouette. The image at the line helps check the rail, apron, wall spacing and balance between the two sides. The [regional notes](./americas.md) cover different layouts and epochs of Indianapolis.

Sun angles, weather and color temperature are artistic choices shared across the [real-time lighting profiles](../../src/three/lighting.json) and Blender stages. They do not reconstruct a race date or the precise heading of a recorded lap.

## Seeing into the paddock

The [four Blender interiors](../../models/architecture/Hospitality.blend) represent a club lounge, a timing room, a workshop and a gallery. The furnishings are fictional. The [window shader](../../src/three/windowBay.ts) uses the viewing direction to place a floor, ceiling and walls behind the glass. It samples four Cycles renders stored in a single 108,114-byte texture, so these details use the existing glass draw call. The [geometry test](../../tests/buildings.test.ts) checks rectangular panes on 16 layouts. Mont-Tremblant keeps its original glass, as do short railings and curtain walls without individual levels.

[![Looking toward the Austin hospitality building at turn 19](../screenshots/replay/austin-t19-entry.jpg)](https://smartrace.xiaotianfanx.com/?view=onboard&track=cota-gp&car=aeroFormula&at=5040&framing=track)

## Braking boards

[The placement check](../../tools/circuits/boards.ts) compares 487 signs in both driving directions with the nearby barriers, fences, grandstands and buildings in the exported models. A fixed offset put 51 panels in the way of trackside geometry. The new placements bring 75 panels closer to the road, including 19 narrower ones. This preserves the longitudinal distance to each bend. The check allows at least 15 cm from the edge of the pavement and 12 cm from the tested obstacles. These are simulated distances and placements. They may differ from signs in race footage.

[![Distance boards viewed from the Formula car at Yas Marina](../screenshots/replay/yas-signs.jpg)](https://smartrace.xiaotianfanx.com/?view=onboard&track=yas-marina-gp&car=aeroFormula&at=12&framing=track)
