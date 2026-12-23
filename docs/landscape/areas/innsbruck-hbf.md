# Area card: Innsbruck Hbf

In work. State on 2026-12-23. The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill.

## 1. Place

| Field | Value |
| --- | --- |
| Station | `innsbruck-hbf`, Austria, regional, through station |
| Stop and range | Route 268,186 m. Area 257,686 to 278,686 m |
| Travel bearing | 10.9° at the platform. In game the platform is on the left |
| Line in | Arlbergbahn from the west: 47.2637, 11.2631 at 11.8 km before the stop |
| Line out | Lower Inn valley to the east: 47.2821, 11.5391 at 11.5 km after the stop |
| Stops before and after | Sargans, 177 km before. Salzburg Hbf, 163 km after |
| Reference card | [`stations/innsbruck-hbf.md`](../stations/innsbruck-hbf.md) |

The earlier kit work and its lessons: [`scale-out`](../../../.agents/skills/scale-out/SKILL.md), "Innsbruck Hbf (station 3)".

## 2. Inputs

| Input | State | File or source | Height datum, licence, trap |
| --- | --- | --- | --- |
| Traced line | have | [`osm/innsbruck-hbf.line.json`](../stations/osm/innsbruck-hbf.line.json) | ODbL. The tool reports 2.7 m largest error in, 2.5 m out. Confirm the line out with the map |
| Rail height | **missing** | No survey found yet. The game uses its general profile | Without it, do not start package C. The game can read it on both sides of a through station ([`TOOLS.md`](TOOLS.md), "Rail height at a through station") |
| Ground, whole disk | have, coarse | `public/stations/innsbruck-hbf.terrain.json`, 150 m | AWS height tiles, zoom 12. It blurs every bank and viaduct |
| Ground beside the line | **have, not downloaded** | [Digitales Geländemodell Tirol](https://www.data.gv.at/api/hub/search/datasets/0454f5f3-1d8c-464e-847d-541901eb021a): [50 cm sheets](https://www.tirol.gv.at/als) of 1.25 km², or free cut-outs at 50 cm and 5 m from the WCS service | CC BY 4.0. Write "Datenquelle: Land Tirol - data.tirol.gv.at" in `REFERENCES.md` when you use it ([terms](https://tirol.gv.at/data/nutzungsbedingungen)). Grid: MGI GK West, EPSG:31254 (Central: 31255). Heights: Gebrauchshöhen Adria, EPSG:5778. This is not the Swiss LN02: never mix the two without a correction |
| Tracks of the yard and beside the line | have | Kit fields `rails`, `railUse`, `railM` | ODbL. 699 rows, 388 before. Out to 6.5 km along the line; the yard at Hall (7.4 to 9.0 km) waits for the fine ground |
| Buildings, roads, water | have | `public/stations/innsbruck-hbf.json` | ODbL. 51 % of the heights are tagged |
| Mountains beyond 9 km | have | `skyline.mountains`, from `farskyline.py innsbruck-hbf 47.263831 11.4011382` | Low directions: 19 before, 1 after (66°, down the Inn valley) |
| Land beside the open line | **missing** | `legscape.py` ([`TOOLS.md`](TOOLS.md)) | Needs a rail height for each leg |
| Houses beside the open line | **missing** | `legtowns.py` | Needs the Austrian OSM extract (818 MB) |
| Station building | have, parametric | `public/stations/innsbruck-hbf.hero.glb`, [`arch` file](../stations/arch/innsbruck-hbf.arch.json) | OSM has one level for the hall. Do not trust 4 m as its height |
| Track survey of the data branch | have, not opened | `data/rail-network/stations/innsbruck-hbf.json.gz` on branch `data/global-rail-network` (Git LFS) | The content is not checked here |

## 3. Videos and pictures

| Link | Shows | Valid |
| --- | --- | --- |
| [Cab ride Innsbruck to Salzburg](https://www.youtube.com/watch?v=eT4PZ663qbU) | Line out | **Not checked.** Confirm the line first |
| [Cab ride Innsbruck Hbf to Schwarzach-St. Veit](https://www.youtube.com/watch?v=5RBCCqstLsY) | Line out | **Not checked.** It may leave the line of the game later |
| Line in, from Landeck | **Missing.** One search found no video | |
| 35 photos | [`refs/innsbruck-hbf.json`](../stations/refs/innsbruck-hbf.json) | Station and city |

There is no matched picture yet for arrival, departure, skyline or horizon. The five known camera points all show the station square.

## 4. Views

Use the sheet of [`CHECKS.md`](CHECKS.md) with its 12 distances. Taken on 2026-12-23, it shows:

| Fault today | Where | Check |
| --- | --- | --- |
| Some pale houses still stand alone on the mountain side. Since v2.4.255 the slope rule removes most of them | -3, 0 and 3 km, both sides | 2 |
| The far ridge has a vertical step, like a cut-out | -3 km right, 3 km right | 1 |
| The horizon is flat and blue, like a sea | -10, -6 and 6 km | 1 |
| The city stops, then only forest | Between 10 and 11.6 km, both sides | 3 |
| The line runs on flat ground where the map has a viaduct | 0.4 and 1 km | Strip list |
| Bare brown ground beside the tracks | -1 to 1 km | |

## 5. Strip list (start)

Computed from OSM: roads that cross the traced line. **Level** is only what the tags say. Footpaths are left out. No tag means that the level is not known.

| At (m) | What crosses | Level by tag |
| --- | --- | --- |
| -6,478 | Residential road | None |
| -5,909 | Secondary road | Bridge |
| -4,587 | Small road | None |
| -3,407, -3,392 | Secondary road | Bridge |
| -3,096 to -2,976 | Motorway and ramp | Bridge |
| -2,509 | Residential road | Road in a tunnel |
| -1,307 | Tertiary road | Bridge |
| -1,136, -743 | Primary roads | Bridge |
| **265 to 2,112** | **The railway itself is on a viaduct.** Roads pass under it at 279, 293, 527, 726, 961, 1,184 and 1,578 m | Rail: bridge and viaduct |
| 2,132 | Primary road | None |
| 2,789 | Residential road | Bridge |
| 6,262, 6,265 | Primary ramp, tertiary road | Bridge |
| 7,169, 8,932 | Primary road | Bridge |

Still to fill: both sides within 50 m, and the heights.

## 6. Known traps

- The tracer first took the Brenner line to the south. `LINE_VIA` pins the line in. Check the end points again after each `track` run.
- The stop slides 60 m along a curved platform. Another value moves the stop to another track.
- A new `kit` run drops the far mountains. Run `farskyline.py` after it.
- Lake code does not apply: there is no lake, and the Inn needs its own level.
- The mountains rise to 17.4° from the stop. Look up from the seat, not only ahead.

## 7. Budget left

- Pack: 921 of 1,536 KB gzip. 615 KB are left. At Zürich the finished area needed 1,496 KB.
- Draw calls and frame rate: **not measured** for this area.

## 8. Work packages

| Package | State | Next step |
| --- | --- | --- |
| Shared step | done, v2.4.256 | Line file with `arrive`, when a rail height exists ([`TOOLS.md`](TOOLS.md)) |
| A Data | in work | `rails`, `kit` and `farskyline.py` are done. Next: Land Tirol ground model with a `tiles.py`, then rail height |
| B Ground and tracks | first part done | Yard grass and ballast come from `railM`. The viaduct needs package C |
| C Roads and edges | waits for A | **Top gap:** the viaduct from 265 to 2,112 m. It needs an Austrian `EdgeStyle` |
| D Station building | can start now | Compare the hall with the photos |
| E Hand-over | waits for A | A line file for each side: `sargans-innsbruck` and `innsbruck-salzburg` |

**If the rail height stays missing:** take the ground height from the laser scan on the open line, where the rail lies on the ground. Do not do this on the viaduct. Mark the result as estimated.

## 9. Record

### Questions that the method or the card left open

1. `npm ci` fails on a Mac whose registry does not mirror each version in the lockfile. The method does not say what to do. Here `node_modules` was copied from another checkout with the same lockfile.
2. `rails` takes almost 5 minutes, because it waits for the public map server. `TOOLS.md` gave no time, so it looked as if it hung.
3. `TOOLS.md` calls the first view of a sheet "today" but does not say that the first view needs a warm-up. Put it twice.
4. `CHECKS.md` has no check for a tree on a track. New tracks from `rails` at -10 km had a tree on them. The tracks of a kit now keep trees away, at each station.
5. A new `skyline.mountains` broke a unit test that used the Innsbruck kit as its case without far data. `TOOLS.md` should say: run the tests after `farskyline.py`.
6. The view sheet has no views to the horizon at 5 km and more. The city ring fades out from 3 to 7 km, so -10, -6, 6 and 10 km stay flat and blue. `farskyline.py` alone cannot fix them.
7. No check compared the seat view of the open line before and after. Two tracks that the map splits into several ways counted as a yard: ballast took the grass and the fence at 4 km. The yard rule now counts tracks side by side, not ways.
8. The map has the second running track on the left from Zirl to the yard. The game draws it on the right, so there were three tracks. `rails` now leaves the left one out on the open line.
9. The view sheet fixed the hour but not the date. Two sheets then had a different sun and grass. `probe-track-joins.mjs` now has a fixed date.
10. The method did not say who raises the version.
11. A new `kit` run dropped the far mountains, and the horizon was open again. `TOOLS.md` had a warning, but no test failed. `kit` now keeps them, and a test guards the horizon of Innsbruck.
12. The wood fence beside the line is sometimes red and sometimes grey in the same view, also on the old code. The cause is not known.
