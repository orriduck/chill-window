# Cleveland to Erie

Cleveland lies 152,302 m west of [Erie](erie-buffalo.md) along the Amtrak Lake Shore Limited / CSX Erie West Subdivision (Water Level Route).
In the global loop, station 153 (`cleveland`) precedes station 154 (`erie`), so the surveyed line runs eastbound (`from: "cleveland", to: "erie"`).
Going westbound (heading `−1`) from Erie to Cleveland departs under I-79 (Raymond P. Shafer Highway) past Erie International Airport, spans Walnut Creek, Elk Creek, Crooked Creek, Raccoon Creek, Turkey Creek, and Conneaut Creek gorge (`−21.7 m`) with Lake Erie shimmering continuously on the right, crosses the 81 m 1904 LS&MS closed-spandrel stone/concrete arch viaduct over the Ashtabula River gorge beside CSX Ashtabula Yard, passes Cowles Creek, spans the monumental 116 m 1908 LS&MS reinforced-concrete open-spandrel multi-arch viaduct ~30 m above the Grand River gorge at Painesville, passes under SR 44, crosses the 69 m riveted steel deck-truss Chagrin River bridge at Willoughby, passes under I-90 Euclid Spur, runs past CSX Collinwood Yard and Collinwood Power Plant, crosses over I-90 Innerbelt beside Burke Lakefront Airport, Rock & Roll Hall of Fame, and Great Lakes Science Center with the downtown Cleveland skyline (Key Tower, Terminal Tower, 200 Public Square, Erieview Tower) rising on the left, and arrives at 1977 Modernist Cleveland Lakefront Station.
The open shuttle runs between Cleveland and Brunswick without reversing at intermediate stops, passing through Erie, Buffalo-Depew, Rochester, Syracuse, Albany-Rensselaer, Poughkeepsie, New York Penn, New Haven, Providence, Boston South, Portland, and Freeport.

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik Ohio (`us_ohio.osm.pbf`) and Pennsylvania (`us_pennsylvania.osm.pbf`) extracts (2026-12-25), merged and deduplicated via `osmium merge` / `osmium time-filter`.
  Clip complete ways to WGS84 bounds −81.82, 41.38, −79.95, 42.22 for the open line and 12 km around Cleveland for the station kit.
  Lake Erie water surface (`relation/4039900`, 94,229 shoreline vertices) exported directly from the merged Ohio/PA extract into `legscape.py`.
- Trace connected main-line railway ways with [the line settings](../../../tools/station-refs/lines/cleveland-erie.json)
  and `openline.py` in UTM 17N (`EPSG:32617`). The path measures 152,302 m from Cleveland Lakefront Track 1 ([way 93771788](https://www.openstreetmap.org/way/93771788))
  to Erie Track 1 ([way 133197286](https://www.openstreetmap.org/way/133197286)), matching the 152.1 km corridor reference in Issue #574 (comment `8052111970`, within 0.13%).
  Major rail structures along the trace include 31 rail bridges (including Grand River 116 m, Ashtabula River 81 m, Chagrin River 69 m, Vine Street 63 m, Conneaut Creek 58 m, Martin Luther King Jr. Drive 52 m, I-90 Innerbelt 44 m) and 0 tunnels.
- The 120 m route grid places the stops within 60 m of surveyed length (`fitM: [12000, 138000]`, `easeOutM = 0`).
  All bridge, road, water and tunnel records remain in surveyed metres.
- `profile.ts`, `scape.ts`, `crossings.ts`, `rivers.ts`, `towns.ts`, `roads.ts`, and `landmarks.ts` are all lazy-loaded (PR #605 pattern; zero static line imports in `src/generated/lines/index.ts`).

## B. Ground and railway

The Cleveland station frame is 41.5053241, −81.6961609, travel bearing 58.6° (east-northeast along Track 1 [way 93771788](https://www.openstreetmap.org/way/93771788)).
In game, Cleveland is an odd station (`platformSideInGame = +1`, platform on the left / Lake Erie side): Track 1 lies at `left = 0`, Track 2 lies at `left = −4.20 m`, the north player side platform (`platform0`, aligning OSM [way/41020406](https://www.openstreetmap.org/way/41020406)) sits at `left = +1.68..+7.60 m`, `along = −154..+168 m`, and the 1977 Modernist Cleveland Lakefront Station headhouse ([way/131429481](https://www.openstreetmap.org/way/131429481)) stands north of the platform (`left = +26.4..+56.6 m`, `along = −23.8..+23.8 m`).
The real-track curvature table (`track --only cleveland`) settles to inbound max 1.3 m / p90 0.4 m and outbound max 0.3 m / p90 0.1 m within 9.6 km.

The 75 m station terrain grid (`public/stations/cleveland.terrain.json`, `n = 309, cellM = 75`) is baked from USGS 3DEP 1/3 arc-second NAD83/NAVD88 tile `USGS_13_n42w082_20230911.tif` (`'cleveland': '3dep'`), with `baseM = 178.7 m`, `relMin = −4.9 m` (Lake Erie flat at `173.8 m` NAVD88 across 26,104 lake cells), and `relMax = +121.9 m`.

Rail elevation starts at Cleveland with `startLiftM: 175.3131` (putting Cleveland rail at `+186.1131 m` world Y, 4.7 m above Lake Erie at `+181.4 m`), climbs gently across the Cuyahoga / Lake County glacial beach ridge (`220 m` NAVD88 at km 60, max grade 8 ‰), crosses Ashtabula (`198 m`) and Conneaut (`197 m`), rises to Fairview (`225 m`), and arrives at Erie's exact `+218.6915 m` world Y (preserving Erie–Buffalo-Depew, Buffalo-Depew–Rochester, Rochester–Syracuse, and Syracuse–Albany handoffs unchanged).
`npm run check:heights -- --fetch` verifies `cleveland – erie` against AWS Terrain Tiles (`ok`, 78 places, rail rise 46.8 m vs ground rise 47.8 m, median error 0.8 m, worst 12.2 m).

## C. Roads and water

The [27 USGS 3DEP 1 m GeoTIFF tiles](../../../tools/station-refs/3dep/cleveland-erie.txt) provide bare-earth LiDAR (NAD83 UTM 17N, NAVD88 metres) across all 25 10-km cells of the 152.3 km Ohio/PA corridor.
Along the open line, `legcrossings.py` resolves 131 road/rail/water crossings and bridges (`gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`) including I-90 Innerbelt (`−7.3 m`), East 55th St (`−5.9 m`), MLK Jr. Dr (`−9.7 m`), I-90 Euclid Spur (`+9.0 m`), S.O.M. Center Rd (`+9.0 m`), Vine St (`−7.0 m`), Chagrin River (`−15.6 m`), Grand River (`−25.1 m`), Ashtabula River (`−6.7 m` / `−22.5 m` gorge), Conneaut Creek (`−21.7 m`), and I-79 Raymond P. Shafer Highway (`+6.8 m`), with flat aprons at every real US MUTCD level crossing (0 `thing-in-train`, 0 `land-over-rail`).
`legroads.py` exports 5,763 road ribbons (774 km, 72 KB gzip) with OSM `lanes`/`width`/`surface`, `skipDriveways: true`, `BRIDGE=128` grade-separated highway overpasses, and 155 real OSM level crossings.
`legtowns.py` exports 6,602 building footprints (41.7 KB gzip) with OSM `buildingTags` (`flags` roof/kind/material metadata) plus river ribbons for Chagrin River, Grand River, Cowles Creek, Ashtabula River, Conneaut Creek, Turkey Creek, Raccoon Creek, Crooked Creek, Elk Creek, and Walnut Creek.
`legscape.py` exports 1,492 cross-sections (52.5 KB gzip, lazy-loaded) with Lake Erie water plane (`levelM: 173.8`, `overStopM: −4.7`, km 1.6 to 150.7).

## D. Station building, photo-backed signage, and dedicated Leg landmarks

- **Cleveland Lakefront Station** (`public/stations/cleveland.hero.glb`, Pack v2 `files.hero`): 55.2 KB meshopt / 10.2 KB gzip, 4,164 tris, 11 draw calls, 0 embedded images, 23 sockets. Modeled in Blender 5.3 from `tools/asset-studio/blender/stations/cleveland.py` and `docs/landscape/stations/arch/cleveland.arch.json`, photo-verified against Wikimedia Commons (`File:Cleveland_Lakefront_Amtrak.jpg`, `File:Cleveland_Lakefront_Station_overview_(February,_2021).png`, `File:Cleveland_Lakefront_Station_platform.jpg`): 1977 Modernist single-story reddish-brown split-face masonry pavilion with vibrant Amtrak royal-blue parapet fascia, sawtooth roof skylight monitor, east drive-under exposed white steel space-frame truss porte-cochère on cylindrical columns, blue-trimmed covered trackside walkway, concrete Amtrak boarding platform with iconic white globe lamp posts, blue-trimmed canopy, wind shelters, benches, and photo-verified double-sided `Cleveland, OH` Amtrak hanging nameplates (`stationSignage.ts`).
- **Dedicated Leg landmarks** (`src/generated/lines/cleveland-erie/landmarks/*.glb`, Leg asset class, built from `tools/asset-studio/blender/landmarks/cleveland_erie_landmarks.py`):
  1. `chagrin-river-bridge-willoughby.glb` (16.8 KB raw / 2.7 KB gz, 1,188 tris, 3 draws) — 69 m riveted steel deck-truss & plate-girder rail bridge on battered cut-limestone river piers over Chagrin River at Willoughby, OH (`pastM 28,906`).
  2. `grand-river-viaduct-painesville.glb` (16.6 KB raw / 4.6 KB gz, 1,176 tris, 3 draws) — 116 m 1908 Lake Shore & Michigan Southern reinforced-concrete open-spandrel multi-arch viaduct ~30 m above the Grand River gorge at Painesville, OH (`pastM 46,860`).
  3. `ashtabula-river-arch-bridge.glb` (11.8 KB raw / 4.1 KB gz, 792 tris, 3 draws) — 81 m 1904 Lake Shore & Michigan Southern closed-spandrel stone & concrete multi-arch viaduct over the Ashtabula River gorge (`pastM 87,008`).

## E. Open line and verification

- `rideways.py` writes the 40-point trace into `tools/station-refs/rideWays.json` so the Itinerary map renders `cleveland – erie` as solid real map data.
- Open-line inspector (`suspects.mjs --line cleveland`): 0 `thing-in-train`, 0 `land-over-rail`, 410 total rows across 152.3 km; 0 new / 0 gone rows on `erie – buffalo-depew` (211 before / 211 after). Station inspector (`suspects.mjs cleveland`): 48 rows (0 near-rail faults).
- Verified with `npm run typecheck`, `npm run check:skills`, `npm run test:areas` (88/88 files, 386/386 tests), `npm run check:heights -- --fetch`, `node tools/station-refs/corridorCheck.mjs`, `npm run build` (`packs:bake`, 48 packs), `npm run check:budgets` (Initial JS 516.3 KB gz, Shared 17.43 MB, `cleveland-erie` leg 3.86 MB, `cleveland` pack 1,522 KB raw / 642 KB gz), `npm run check:release`, `npm run docs:check`, `npx wrangler deploy --dry-run`, dual-light `ride-sweep.mjs` (noon + `--hour 17.8`), `npm run verify:route-stability`, and WebGPU screenshots.
