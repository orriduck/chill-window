# Area card: the open line Innsbruck to Salzburg

State on 2026-12-24. The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill. Stops: [Innsbruck Hbf](innsbruck-hbf.md), [Salzburg Hbf](salzburg-hbf.md).

## 1. Place

| Field | Value |
| --- | --- |
| Line | Innsbruck, Wörgl, Kufstein, Rosenheim, Prien, Traunstein, Freilassing, Salzburg (the Deutsches Eck) |
| Why this line | The station card has the line in from Freilassing. The other Austrian way, over Zell am See, does not pass Freilassing |
| Range on the route | From the stop at Innsbruck to the stop at Salzburg. 193,005 m in the game, 192,990 m on the real line |
| Open side | None |

## 2. Inputs

| Input | State | File or source | Height datum, licence, trap |
| --- | --- | --- | --- |
| Traced line | have | OSM tracks of the Geofabrik extracts for Austria and Oberbayern | ODbL 1.0. `openline.py` traces it through the points in `innsbruck-salzburg.json` |
| Rail height | **estimated** | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), zoom 14, limit of 10 per mille | Above sea level, mixed national models: Austria DGM, Bavaria EU-DEM and SRTM, which carry tree tops. [Attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |
| Rail height at Innsbruck | have, **estimated**, to 11.5 km | `src/generated/stops/innsbruck-hbf.ts` | Land Tirol 5 m model, Adria. It differs from the tiles by up to 2 m |
| Height over the game water | have | `overM` 155 in `stops/innsbruck-hbf.json` | The line falls 158 m. With less, Salzburg lies under the water level of the game, and no tree or grass grows there |
| Land, lakes, houses, rivers | have | `legscape.py`, `legtowns.py` | ODbL 1.0. River widths and most house heights are **estimated** |
| Streets beside the line | have | `legroads.py`, `roads.ts` | ODbL 1.0. 1.5 km to each side up to 10 km from a stop, 0.7 km between. Width **mapped** from `width` or `lanes`, else **estimated** by class. Farm tracks **mapped**, up to 160 m from the line |
| Look of the houses | have | `townLooks.ts`, `looks` in the line file | Tyrol, Bavaria from 75.8 km, Austria from 189 km. Share of roof shapes and roof colours **mapped** from the OSM tags. Eaves, timber gables, balconies and wall colours **estimated** from photos |
| Bridges of the line | have to 184 km, 174 crossings, room under them **estimated** | `legcrossings.py`, `crossings.ts` | Place, street and river: ODbL 1.0. Ground: AWS Terrain Tiles. The room under a bridge is at least 5.7 m over a street, 4.8 m over a lane, 3.4 m over a path and 3 m over water |

## 3. Left over

- Houses within 220 m of the line are Blender models or stand on their real outline with modelled windows. Which model stands at a place, its colours, balconies, hedges, fences and cars are **estimated**: the map gives the outline, some roof shapes and some heights.
- The motorways A12, A93, A8 and A1 beside the line follow the map with even grades, medians, guard rails, noise walls and exit signs. Heights of decks and the room under them are **estimated**. The height of a noise wall is 3.5 m where the map has none.
- 22 mapped bridges of the line stay a bank. The map shows nothing under 12 of them, all shorter than 15 m. One is the viaduct at Innsbruck, which has its own model. The other 9 stand in the last 8.8 km before Salzburg, where the station has no measured ground: there the water of the Saalach lies on the slope of the coarse land. `node tools/station-refs/suspects.mjs --line innsbruck-hbf --kind bridge-as-bank` lists them.
- Streets and farm tracks cross the bed at the level crossings of the map: 28 places.
- 302 of the 9,155 houses within 150 m stand more than 1 m in a street, most of them a service street. The house is a box around the mapped outline.
- No signal stands on the open line. The map holds 57 of them, too few to place the rest.
- Station buildings and platforms of the stations on the way.
- Fine ground beside the line, and models for the tunnel mouths.
