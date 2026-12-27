# Area card: the open line Sargans to Innsbruck

State on 2026-12-23. The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill. Stops: [Sargans](sargans.md), [Innsbruck Hbf](innsbruck-hbf.md).

## 1. Place

| Field | Value |
| --- | --- |
| Line | Sargans, Buchs, Feldkirch, Bludenz, Arlberg tunnel, St. Anton, Landeck, Innsbruck (Buchs line, Vorarlbergbahn, Arlbergbahn) |
| Range on the route | From the stop at Sargans to the stop at Innsbruck: 190,114 m in the game, 190,150 m on the real line |
| Open side | None: both sides are valley |
| Sections | 1: Sargans to the east portal of the Arlberg tunnel. 2: St. Anton to Innsbruck, with the Trisanna bridge |

## 2. Inputs

| Input | State | File or source | Height datum, licence, trap |
| --- | --- | --- | --- |
| Traced line | have | OSM tracks of the Geofabrik extracts for Switzerland, Liechtenstein and Austria (2026-12-22) | ODbL 1.0. `openline.py` traces it through the points in `sargans-innsbruck.json` |
| Rail height, whole leg | **estimated** | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), zoom 14, straight grades in tunnels and on bridges | Heights above sea level. The tiles mix the national models (Austria: [DGM Österreich](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), Switzerland: swisstopo). The national datums differ by less than 1 m. [Attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |
| Land beside the line | see section 3 | `legscape.py`, AWS Terrain Tiles zoom 12, OSM land areas | As above, ODbL 1.0 |
| Houses beside the line | see section 3 | `legtowns.py`, OSM buildings | ODbL 1.0. Heights of most houses are **estimated** |
| Rivers | see section 3 | OSM river centre lines | ODbL 1.0. The widths are **estimated** |
| Trisanna bridge | have | `greatBridges` in `sargans-innsbruck.json`, `greatBridge.ts`. Place and the two approaches from OSM; 120 m tied arch, 15 m over the deck, 86 m over the river from [Wikipedia](https://en.wikipedia.org/wiki/Trisanna_Bridge) | Sizes of piers, stone arches and steel are **estimated**. The shape of the gorge is **estimated** |
| Streets beside the line | have | `legroads.py`, `roads.ts` | ODbL 1.0. 1.5 km to each side up to 10 km from a stop, 0.7 km between |
| Bridges of the line | have, 201 crossings, room under them **estimated** | `legcrossings.py`, `crossings.ts` | Place, street and river: ODbL 1.0. Ground: AWS Terrain Tiles. The room under a bridge is at least 5.7 m over a street, 4.8 m over a lane, 3.4 m over a path and 3 m over water |

## 3. Record

2026-12-23, one round. Views with the camera above and behind the train at eight places, before and after.

| Value | Measured or estimated |
| --- | --- |
| Real length 190,150 m, game leg 190,114 m. The 36 m are the rest of the 120 m grid ([legM](TOOLS.md#length-of-a-leg)) | Measured on the OSM track |
| Rail height: Buchs 446 m, Feldkirch 451 m, Bludenz 554 m, Innsbruck 582 m. Steepest 33 per mille over 500 m | **Estimated** from the terrain tiles |
| Arlberg tunnel 80.3 to 91.0 km of the real line | OSM tags |
| Land every 320 m to 5.6 km on each side, 63,700 houses, river centre lines | OSM and terrain tiles |
| River widths, most house heights | **Estimated** |
| Sides next to the line: laid back to 0.7 up to 50 m out, the measured side again from 140 m | **Estimated**, so that no bare wall stands at the window |

**Top gap before:** general forest from Sargans to 44 km before Innsbruck. **Top gap after:** a smooth grey hill stands over a tunnel mouth at km 91 of the real line.

## 4. Left over

- Houses within 220 m of the line are Blender models or stand on their real outline with modelled windows. Which model stands at a place, its colours, balconies, hedges, fences and cars are **estimated**: the map gives the outline, some roof shapes and some heights.
- The smooth grey hill over the tunnel mouth at km 91.1 to 91.3 of the real line, and its grey side toward the valley. It is the general tunnel hill, not the measured land. A wider blend between the two changed nothing.
- Far steep faces, also in the Trisanna gorge, show the plain grey rock surface.
- Wiesberg castle beside the Trisanna bridge. It is a plain house today.
- The motorways A13, A14, S16 and A12 beside the line follow the map with even grades, tunnel mouths, medians, guard rails, noise walls and exit signs. Heights of decks and the room under them are **estimated**. The height of a noise wall is 3.5 m where the map has none. The number and place of the columns under the S16 at km 102.16 are **estimated**: the aerial photo shows the deck and both tunnel mouths, not what stands under it.
- `verifyPass1.mjs --strict` still fails on two old points: the kit of Sargans faces along the Zürich side of its curve (112.8° from the way to Buchs), and five land points at km 108.8 to 109.1 lie 155 to 192 m under the rail, in the valley floor.
- 35 mapped bridges of the line stay a bank, most of them shorter than 20 m: the map shows nothing under them. `npm run audit:loop -- --leg sargans` lists them.
- Streets cross the bed at the level crossings of the map: 33 places.
- Station buildings and platforms of the stations on the way.
- Fine ground beside the line: the cuttings and galleries of the Arlberg ramps are a 320 m estimate.
