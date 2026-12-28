# Chicago Union Station to South Bend

Chicago Union Station lies 135,005 m west of [South Bend](south-bend-toledo.md) along the Amtrak Lake Shore Limited / Norfolk Southern Chicago Line (`EPSG:32616`).
In the global loop, station 150 (`chicago-union`) precedes station 151 (`south-bend`), so the surveyed line runs eastbound (`from: "chicago-union", to: "south-bend"`).
Departing Chicago Union Station passes through the concourse tunnel (`0.2–0.7 km`), crosses the South Branch Chicago River on an 81 m vertical-lift steel truss bridge (`pastM 2529`), passes beneath the Stevenson Expressway and Dan Ryan Expressway along the 196 m Englewood Corridor Viaduct (`pastM 10950`), spans the Calumet River on a 102 m twin-tower vertical-lift bridge (`pastM 20968`), skirts the Lake Michigan shoreline through Hammond, Whiting, Gary, and Chesterton, climbs the Valparaiso Moraine (`255 m`), passes under Saint Joseph Valley Parkway, and arrives at South Bend (`219.3 m`).

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik Illinois (`us_illinois.osm.pbf`) and Indiana (`us_indiana.osm.pbf`) extracts, merged and clipped to WGS84 bounds −87.74, 41.52, −86.20, 41.94 via `osmium`.
- Traced with [the line settings](../../../tools/station-refs/lines/chicago-south-bend.json) and `openline.py` in UTM 16N (`EPSG:32616`): **135,005 m** (`135.0 km`), max grade 10 ‰, stop `179.4 m`, ground vs rail p95 `0.6 m`, tunnel `0.2–0.7 km`.
- `profile.ts`, `scape.ts`, `crossings.ts`, `rivers.ts`, `towns.ts`, `roads.ts`, and `landmarks.ts` are all lazy-loaded (zero static line imports in `src/generated/lines/index.ts`).

## B. Ground and railway

- Chicago Union Station frame: `41.878641, −87.639093`, travel bearing `357.7°`.
- `startLiftM: 176.6589` aligns seamlessly with South Bend's `216.6689` handoff (`check:heights -- --fetch`: `ok`, 68 places, rail rises `76.7 m` vs ground `77.2 m`, median error `0.9 m`, worst `9.2 m`).
- `public/stations/chicago-union.terrain.json`: `n = 121`, `cellM = 150`, `minM = −18`, `maxM = +16`, `voidsFixed = 0`.
- `public/stations/chicago-union.json`: `656 KB` (`a = 165`, `b = 5,216`, `c = 75`, `d = 148`, `roads = 5,257`, `canopies = 66`).
- `docs/landscape/stations/streets/chicago-union.json`: `631 KB` (`5,795` ways, `4,087` junctions, `659` signals, `4,514` crossings, `400` stops).

## C. Roads, crossings, buildings, and water

- `crossings.ts`: **126 crossings**, 0 mouths (`9,238 B raw / 6,169 B gz`, AWS Terrain Tiles `terrarium`).
- `roads.ts`: **8,394 rows**, **940 km** of road polylines (`146,359 B raw / 93,585 B gz`), `0` bridges left to kits, `122` level crossings.
- `towns.ts`: **46,938 houses**, **2,554 wings** (`517 KB raw / 251 KB gz`).
- `rivers.ts`: **4.7 KB raw**.
- `scape.ts`: **1,319 cross-sections** (`134 KB raw / 46.3 KB gz`).

### Chicago underpasses

From Union Station, the track crosses the [north](https://www.openstreetmap.org/way/31445634) and [south](https://www.openstreetmap.org/way/435379907) carriageways of West Garfield Boulevard at 9,338.5 and 9,380 m. Keep both Garfield streets in the same 62 m railway opening. The [Skyway ramp](https://www.openstreetmap.org/way/31449333) at 16,155.5 m crosses at a shallow angle. Pairs of columns keep the space under the ramp open where a continuous wall would run beside the tracks.

Checked the Illinois OSM extract against [Esri World Imagery](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) on 2026-12-27. Use the mapped ways to locate these structures. The in-game route positions can differ from the map. The 4.8 m street depression below the rail and the pier shapes are modelling estimates. Aerial imagery does not establish field clearances or the exact pier locations.

Leave [West Pershing Road](https://www.openstreetmap.org/way/1326376760) at 6,092.5 m out of this rebuild. The service roads alongside the tracks need their own bridge treatment. Cutting the street alone leaves a retaining wall across it.

For a local rebuild, pass `9327:9389,16154:16154` to `legcrossings.py`, then run `legroads.py` in a scratch tree with those crossings. Use the Illinois roads and water extract from −87.72, 41.705 to −87.548, 41.909. Select the column setting at 16,154 m only. Keep the existing ramp alignment and support sites. The automatic skew spacing would move the two nearest supports away from the tracks. Keep the existing longitudinal roads. A long road can change its segmentation outside a cut and overlap the original mesh. Apply the following to the original and rebuilt `roads.ts` text to keep only the two transverse carriageways.

```python
from crossing_windows import merge_road_windows

streets = "9336:9341,9378:9382"
edges = "9336:9336,9341:9341,9378:9378,9382:9382"
local = merge_road_windows(original, rebuilt, streets)
result = merge_road_windows(local, original, edges)
```

## D. Station building, photo-backed signage, and dedicated Leg landmarks

- **Chicago Union Station** (`public/stations/chicago-union.hero.glb`, `tools/asset-studio/blender/stations/chicago_union.py`, `docs/landscape/stations/arch/chicago-union.arch.json`):
  - **80.9 KB meshopt / 11.1 KB gz**, `6,804 tris`, `11 draw calls`, `23 sockets`, `0 embedded images`.
  - Passes `npm run check:station-heroes` (0 intruding triangles, flush furniture, plinth plunges `<= −1.0 m`).
  - Photo-verified against Wikimedia Commons (`File:Chicago_(ILL)_Union_Station_1925,_South_Canal_St._(4788473859).jpg`, `File:Chicago_-_Union_Station_(6250580549).jpg`, `File:20160904_04_Metra_@_Union_Station_(38370868876).jpg`): 1925 Graham, Anderson, Probst & White Beaux-Arts Indiana Bedford limestone headhouse (`#c9beaa`), 16-column colonnade with classical entablature & cornice, stepped 4-story attic office wing, raised barrel-vaulted Great Hall clerestory skylight monitor, dark-steel Amtrak concourse canopy, twin-globe lamps, glazed wind shelters, slatted benches, and backlit double-sided `Chicago · Union Station` hanging nameplates.
- **Dedicated Leg landmarks** (`src/generated/lines/chicago-south-bend/landmarks/*.glb`, `tools/asset-studio/blender/landmarks/chicago_south_bend_landmarks.py`):
  1. `south-branch-chicago-river-bridge.glb` — **15.5 KB raw / 3.2 KB gz**, `996 tris`, `3 draws` (`pastM 2529`, 81 m vertical-lift steel truss).
  2. `englewood-corridor-viaduct.glb` — **14.0 KB raw / 2.1 KB gz**, `996 tris`, `3 draws` (`pastM 10950`, 196 m steel plate-girder viaduct).
  3. `calumet-river-lift-bridge.glb` — **15.5 KB raw / 3.1 KB gz**, `996 tris`, `3 draws` (`pastM 20968`, 102 m vertical-lift rail bridge with twin counterweight towers).

## E. Original station verification

- `npm run check:station-heroes`: PASS.
- `npm run check:heights -- --fetch`: `chicago-union – south-bend` `ok` (68 places, median error `0.9 m`, worst `9.2 m`).
- `npm run typecheck`, `npm run docs:check`, `vitest`: PASS.

## Chicago bridge joints (2026-12-27)

Survey metres below refer to the frozen Chicago Line profile. Checked the OSM ways against [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) at [I-55](https://www.openstreetmap.org/#map=18/41.84734/-87.63673) and [Englewood](https://www.openstreetmap.org/#map=18/41.78134/-87.63080). AWS Terrain Tiles give relative relief here. Deck and shoulder heights are estimates.

- The five I-55 ways share the 3434–3489 opening. Carry Stewart Avenue across the adjoining slopes for 18 m on each side of its tagged deck. Keep the mapped road alignment. The two decks at 3609.5 and 3626 have about 15.65 m of perpendicular centre spacing, so allow 15.5 m per carriageway including the edges.
- Refresh the 10860–11043 crossing window with the line's OSM and terrain inputs. This restores the other two Dan Ryan ways, ramp and Wentworth Avenue under the existing viaduct. The elevated path crossing at 11226.5 continues to its next mapped joint at (11213.5, −25.5) across 63rd Street. The same segment must appear only once.

After the window bake, run `python3 tools/station-refs/usBridgeJoints.py` on the frozen road rows. It checks the source vertices, joins the path and sets the local deck widths and ends. The settings in the line JSON govern the common opening, columns and shoulder. Check any changed source against the map before reapplying.
