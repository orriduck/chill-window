# Area card: Innsbruck Hbf

State on 2026-12-23, v2.4.278. Packages A, B, C and E are done. **D is on hold and ready to start:** [brief](brief-alpine-stations.md). The method is in the [`area-design`](../../../.agents/skills/area-design/SKILL.md) skill.

## 1. Place

| Field | Value |
| --- | --- |
| Station | `innsbruck-hbf`, Austria, regional, through station |
| Stop and range | Route 281,266 m (`GLOBAL_STATIONS`). Area 10,500 m on both sides of the stop |
| Travel bearing | 10.9° at the platform. In game the platform is on the left |
| Line in | Arlbergbahn from the west: 47.2637, 11.2631 at 11.8 km before the stop |
| Line out | Lower Inn valley to the east: 47.2821, 11.5391 at 11.5 km after the stop |
| Stops before and after | Sargans, 190 km before. Salzburg Hbf, 163 km after |
| Reference card | [`stations/innsbruck-hbf.md`](../stations/innsbruck-hbf.md) |

Why the pins of this station exist: [`NOTES.md`](../stations/NOTES.md).

## 2. Inputs

| Input | State | File or source | Height datum, licence, trap |
| --- | --- | --- | --- |
| Traced line | have | [`osm/innsbruck-hbf.line.json`](../stations/osm/innsbruck-hbf.line.json) | ODbL. The tool reports 2.7 m largest error in, 2.5 m out. Confirm the line out with the map |
| Rail height | have, **estimated**, ±11.5 km | `src/generated/stops/innsbruck-hbf.ts`, from `stoprail.py` | Land Tirol, Adria. Ground model on open ground, deck of the surface model on the viaduct. Raw against smoothed: 6 cm at p90, 1.1 m at most |
| Ground, whole disk | have, to 10 km | `public/stations/innsbruck-hbf.terrain.json`, 75 m | Land Tirol 5 m model, Adria |
| Ground beside the line | have, in the game | `trackside` in `innsbruck-hbf.terrain.json`: every 10 m from -8.5 to 8.5 km, not in the yard (-800 to 230 m). From `stoprail.py`. Raw data: `tools/station-refs/tirol/tiles.py`, 148 cut-outs of 500 m at 1 m, pinned in `innsbruck-hbf.tiles`. Source: [Digitales Geländemodell Tirol](https://www.data.gv.at/api/hub/search/datasets/0454f5f3-1d8c-464e-847d-541901eb021a), WCS coverage 7 (ground, 50 cm), 8 (surface, 50 cm) and 1 (ground, 5 m) | CC BY 4.0. Write "Datenquelle: Land Tirol - data.tirol.gv.at" in `REFERENCES.md` when you use it ([terms](https://tirol.gv.at/data/nutzungsbedingungen)). Grid: MGI GK West, EPSG:31254 (Central: 31255). Heights: Gebrauchshöhen Adria, EPSG:5778. This is not the Swiss LN02: never mix the two without a correction |
| Tracks of the yard and beside the line | have | Kit fields `rails`, `railUse`, `railM` | ODbL. 848 rows, 388 before. Out to 9.5 km along the line, with the yard at Hall (7.4 to 9.0 km) |
| Buildings, roads, water | have | `public/stations/innsbruck-hbf.json` | ODbL. 51 % of the heights are tagged |
| Mountains beyond 9 km | have | `skyline.mountains`, from `farskyline.py innsbruck-hbf 47.263831 11.4011382` | Low directions: 19 before, 1 after (66°, down the Inn valley) |
| Land beside the open line | have, from 8 km out to Salzburg and 4 to 44 km in | `src/generated/lines/{sargans-innsbruck,innsbruck-salzburg}/scape.ts`, from `openline.py` and `legscape.py` ([`TOOLS.md`](TOOLS.md)) | Track and land areas ODbL, ground Land Tirol 5 m and AWS tiles. The rail height under it is **estimated** |
| Streets beside the open line | have, both sides | `legroads.py`, `roads` in both line files | ODbL. From the Geofabrik extracts for Austria and Oberbayern |
| Houses beside the open line | have, 34,486 houses, barns and sheds, to 43 km on both sides | `towns.ts` in the same folders, from `legtowns.py` | ODbL. Needs the Austrian OSM extract (818 MB) |
| Viaduct and rivers | have | `viaduct` and `rivers` in the same block. Deck edges, streets and river banks from OSM. Water level from the ground model | Arch pitch 9.3 m, the arch shape and the three spans over the Inn are **estimated** |
| Station building | have, parametric | `public/stations/innsbruck-hbf.hero.glb`, [`arch` file](../stations/arch/innsbruck-hbf.arch.json) | OSM has one level for the hall. Do not trust 4 m as its height |
| Track survey of the data branch | have, not opened | `data/rail-network/stations/innsbruck-hbf.json.gz` on branch `data/global-rail-network` (Git LFS) | The content is not checked here |

## 3. Videos and pictures

| Link | Shows | Valid |
| --- | --- | --- |
| [Cab ride Innsbruck to Salzburg](https://www.youtube.com/watch?v=eT4PZ663qbU) | Line out: 2:00 yard end, 2:30 to 3:00 viaduct, 6:20 open valley | Yes, looked at to 6:20. Red-brown noise walls on both sides of the viaduct, single concrete masts, fields without a fence |
| [Cab ride Innsbruck Hbf to Schwarzach-St. Veit](https://www.youtube.com/watch?v=5RBCCqstLsY) | Line out | **Not checked.** It may leave the line of the game later |
| [Cab ride Bregenz to Innsbruck](https://www.youtube.com/watch?v=Z0QdYUBzCLI) | Line in: 2:08:20 to 2:15:00, the last 15 km | Yes, looked at five places. Flat green valley, a road beside the line on the right, a steep wall on the left before Zirl, no field fence |
| Wikimedia Commons: "Bahnhof Innsbruck Messe (IMG 20220318 …)", "Innsbruck Messe station 2021 2", "Ing.-Etzel-Straße (IMG 0428)", "Innsbruck, Bahnunterführung Dreiheiligenstr, 1", "Graffiti in Innsbruck (IMG 20231110 140635 …)" | Viaduct: stone arches with closing walls, grey metal parapet on brackets, street arches | Yes. Used for package C |
| [Viaduct arches](https://www.discover-innsbruck.at/en/?p=67064) | Text: built 1855 to 1858, 1.8 km, bars and workshops in the arches | Yes |
| River bridge | **Missing.** No photo found. A search result of Structurae gives a segmental arch bridge of 1857, 102 m long; the page itself did not open | |
| 35 photos | [`refs/innsbruck-hbf.json`](../stations/refs/innsbruck-hbf.json) | Station and city |

There is no matched picture yet for arrival, departure, skyline or horizon. The five known camera points all show the station square.

## 4. Views

Use the sheet of [`CHECKS.md`](CHECKS.md) with its 12 distances. Taken on 2026-12-23, it shows:

| Fault today | Where | Check |
| --- | --- | --- |
| Some pale houses still stand alone on the mountain side. Since v2.4.255 the slope rule removes most of them | -3, 0 and 3 km, both sides | 2 |
| Short pieces of road beside the line: the real road is cut where it comes near the tracks | 9.55 km right | 3 |
| Portals over the tracks. The real line has a single concrete mast at each side | Whole line | |
| Faint stripes on the far ridge | -9.5 km left | 1 |
| A thin dark line in the grass where two ground layers meet | 1.5 km left, river path | |
| Bare brown ground beside the tracks | -1 to 1 km | |
| Shape and crop of each field are made up. The map gives only forest, building land and open land | Open line | |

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
| **265 to 2,150** | **The railway itself is on a viaduct**, 5.3 to 7 m over the streets (surface model against ground model). Roads pass under it at 279, 293, 527, 726, 961, 1,184 and 1,578 m | Rail: bridge and viaduct |
| 2,132 | Primary road | None |
| 2,789 | Residential road | Bridge |
| 6,262, 6,265 | Primary ramp, tertiary road | Bridge |
| 7,169, 8,932 | Primary road | Bridge |

Height of the ground against the rail in metres, from the laser scan, 20 m to each side:

| At (m) | Left | Right | What it is |
| --- | --- | --- | --- |
| -10,000 to -8,000 | -2 | -2 | Low bank |
| -6,000 | 2 | 1 | Level |
| -3,000 | 0 | 7 | Foot of the hill on the right |
| -1,300 to -900 | 4 to 6 | 6 to 7 | Cutting |
| -600 to 200 | 0 | 0 | Yard |
| 265 to 2,150 | -5 to -7 | -5 to -7 | Viaduct over the streets |
| 2,300 to 2,700 | 6 to 11 | 0 to -6 | Hillside: cut on the left, fall on the right |
| 3,000 to 4,000 | -5 | -5 | Bank |
| 4,500 | 10 | 4 | Cutting |
| 6,000 to 9,000 | -1 to 1 | -2 to 1 | Level |

## 6. Known traps

- The tracer first took the Brenner line to the south. `LINE_VIA` pins the line in. Check the end points again after each `track` run.
- The stop slides 60 m along a curved platform. Another value moves the stop to another track.
- A new `kit` run keeps the far mountains and `gardenCover`. A new terrain bake drops `trackside`: run `stoprail.py` after it.
- Lake code does not apply: there is no lake, and the Inn needs its own level.
- The mountains rise to 17.4° from the stop. Look up from the seat, not only ahead.

## 7. Budget left

- Pack: 1,436 of 1,536 KB gzip (sum of the files, v2.4.278). 100 KB are left for the station building (D).
- First script: 533 of 550 KB gzip.
- Draw calls from the seat, with the private grass, ten places from -11 to 20 km: 174 to 208 on a parked train, from 197 to 234 before the grass tiles were drawn in blocks. Up to 217 on the moving train. Without the grass library the numbers are lower, so counts before package E were too low. Triangles: up to 2.95 million. Frame rate on the moving train at -9.5, 0, 4, 9.5, 11 and 20 km, 20 s each: 45 fps (the cap), slowest frame 50 ms (production build, 1440 x 900 at 2x, off screen, M4 Max).

## 8. Work packages

| Package | State | Next step |
| --- | --- | --- |
| Shared step | done, v2.4.256 | Line file with `arrive`, when a rail height exists ([`TOOLS.md`](TOOLS.md)) |
| A Data | done |  |
| B Ground and tracks | done | |
| C Roads and edges | done | Left: the small side arches at the streets, the station Innsbruck Messe |
| D Station building | on hold, ready | Seen on 2026-12-23: the hall is a flat grey box, 175 m long, with one dark glass wall to the tracks. A dark band crosses its roof. [Brief](brief-alpine-stations.md) |
| E Line to the next stop | done near the city | Real land and houses to 43 km on both sides. After that the general landscape goes on. The stops Sargans and Salzburg have no real rail height on this side |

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
13. The card asks for a line file for each side. A line file needs a survey for the whole leg: 165 km to Sargans. The new file for one stop does not.
14. The method says "no rail height on the viaduct". The surface model of the same scan shows the deck, so the height exists there too. The card did not name the surface model.
15. `TOOLS.md` did not say that the real line ends 9.8 km from the stop. True ground at 11 km put the train between two cliffs.
16. The rule "a 75 m survey shows real slopes, so its houses stay" is wrong for ring C. Its boxes stand at made-up places. They now follow the slope rule on each grid.
17. A new source needs entries in four places that no document lists: `terrainGrid.mjs`, `REFERENCES.md`, `generate-about-page.mjs`, and the list of allowed addresses in `aboutPage.test.ts`.
18. `gardenCover` is "set by hand, your eye". A number helps: the built share of the blocks is 0.35 at the median within 800 m of the stop and 0.14 at 2 km. With 0.35 only the dense centre keeps its paving.
19. The ground beside the track looked up its class by the distance along the line and not by its place on the map. In the curve at -0.9 km it was the class of another block. Fixed for each kit with `gardenCover`. The other kits keep the old way, because the fix changes `boston-district.glb`. The card should say which shared code goes into that file.
20. Real yards need real ground. The yard at Hall lay on a false hill with the coarse grid. Take new tracks and new ground in one step, or stop the tracks before the first false hill.
21. The card gives the viaduct as a range and a height only. To build it, I also needed the deck width, the arch pitch, the streets under it and photos. A strip list needs these fields for a long bridge.
22. The method has no rule for a river. A 75 m grid cannot hold a bed of 60 to 100 m between banks of 5 m: the water sheet broke into pieces when the ground became real. `rivers` now gives a centre line, a width and a water level, and the ground is cut down to it.
23. The method asks for a comparison with a cab video. A cab shows the parapet only. For a viaduct, photos from the street are the better reference.
24. `EdgeStyle` is "after cab views". No cab video of this line was checked, so `AUSTRIAN_EDGES` comes from the photos and is an estimate.
25. The rules for edges do not know the end of a yard. A wall crossed the tracks at 240 m. Edges now start after the viaduct.
26. Two systems draw a railing on a bank: the area edges and the shared `RailwayContinuity`. On the viaduct both appeared. The card should list the shared layers that see a drop beside the track.
27. No check looks at the line from the street. The seat view shows a viaduct only as a parapet and as lower houses. Take two views from below.
28. The card and the method said that E needs a survey for the whole leg (question 13). It does not: the track of the map and a ground model are enough for land and houses. `openline.py` does this.
29. The new start of the ride (Boston to Portland) broke the test jumps of the picture scripts. The script stopped, the old pictures stayed, and I judged them as new. The test jumps now leave that ride first, and `CHECKS.md` says to delete the old sheet.
30. No rule says what the land does when the line curls back near itself. Two stretches 10 km apart had two heights and met in a cliff. The level now looks at all stretches near a point.
31. Nothing says that a country has its own field fence. The wooden fence came from the general landscape. A line file can now turn it off.
32. Street photos show the outside of the noise walls (grey metal), the cab video shows the track side (red-brown). Use both.
33. `boston-district.glb` is in git and must not change, but it is baked from the shared kit code. A shared fix needs a switch for it (`committed` in `KitPlacer`). A better rule: bake that file again in one planned PR.
34. True land was empty land: a flat valley filled half of the window with one green. No rule asks for cover beside the open line. `openFields.ts` now draws fields, and tree rows stand between them.
35. At 9.5 and 11 km on the left the map has building land, not fields. The open ground there gets plots of grass and garden trees. Look at the land type before you judge an empty view.
36. A count of draw calls without the private grass library is too low. The method should ask for the library first.

The tools made here are in [`TOOLS.md`](TOOLS.md): `tirol/bake.py`, `stoprail.py`, `openline.py`, `stops.mjs` and `--jobs`.
