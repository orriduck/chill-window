# Area card: the open line Innsbruck to Salzburg

State on 2026-12-23. The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill. Stops: [Innsbruck Hbf](innsbruck-hbf.md), [Salzburg Hbf](salzburg-hbf.md).

## 1. Place

| Field | Value |
| --- | --- |
| Line | Innsbruck, Wörgl, Kufstein, Rosenheim, Prien, Traunstein, Freilassing, Salzburg (the Deutsches Eck) |
| Why this line | The station card has the line in from Freilassing. The other Austrian way, over Zell am See, is much longer than the game leg |
| Range on the route | From the stop at Innsbruck to the stop at Salzburg. The game leg is 163,005 m; the real line is 193.0 km |
| Open side | None |

## 2. Inputs

| Input | State | File or source | Height datum, licence, trap |
| --- | --- | --- | --- |
| Traced line | have | OSM tracks of the Geofabrik extracts for Austria and Oberbayern | ODbL 1.0. `openline.py` traces it through the points in `innsbruck-salzburg.json` |
| Rail height | **estimated** | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), zoom 14, limit of 10 per mille | Above sea level, mixed national models: Austria DGM, Bavaria EU-DEM and SRTM, which carry tree tops. [Attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |
| Rail height at Innsbruck | have, **estimated**, to 11.5 km | `src/generated/stops/innsbruck-hbf.ts` | Land Tirol 5 m model, Adria. It differs from the tiles by up to 2 m |
| Height over the game water | have | `overM` 155 in `stops/innsbruck-hbf.json` | The line falls 158 m. With less, Salzburg lies under the water level of the game, and no tree or grass grows there |
| Land, lakes, houses, rivers | have | `legscape.py`, `legtowns.py` | ODbL 1.0. River widths and most house heights are **estimated** |
| Streets beside the line | have | `legroads.py`, `roads.ts` | ODbL 1.0. 1.5 km to each side up to 10 km from a stop, 0.7 km between |

## 3. Left over

- A street that passes under or over the line stops at the bed. A real opening needs `legcrossings.py` and fine ground tiles. Streets cross the bed at the level crossings of the map: 14 places.
- Station buildings and platforms of the stations on the way.
- Fine ground beside the line, and models for the bridges and tunnel mouths.
- The squeeze of 30 km between 14 and 150 km of the game leg makes the grades up to 12 per mille.
