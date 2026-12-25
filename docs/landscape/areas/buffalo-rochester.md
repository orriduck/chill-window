# Buffalo-Depew to Rochester

Buffalo-Depew lies 97,907 m west of [Rochester](rochester-syracuse.md) along the Amtrak Empire Corridor / Water Level Route (Lake Shore Limited / CSX Rochester Subdivision).
In the global loop, station 155 (`buffalo-depew`) precedes station 156 (`rochester`), so the surveyed line runs eastbound (`from: "buffalo-depew", to: "rochester"`).
Going westbound (heading `−1`) from Rochester to Buffalo-Depew departs the Louise M. Slaughter Rochester Station across the 186 m Genesee River bridge above the High Falls gorge and dam, crosses State Street and I-490 (Western Expressway) past ESL Ballpark, spans the Erie Canal and I-390 (Outer Loop) in Chili/Gates, passes under I-490, crosses Black Creek at Churchville, descends from the I-90 (New York State Thruway) crossing and Tonawanda Creek bridge at Batavia across the Onondaga Escarpment plain, crosses Ellicott Creek, and arrives at Buffalo-Depew Station.
The open shuttle runs between Buffalo-Depew and Brunswick without reversing at intermediate stops, passing through Rochester, Syracuse, Albany-Rensselaer, Poughkeepsie, New York Penn, New Haven, Providence, Boston South, Portland, and Freeport.

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik New York extract `us_new-york.osm.pbf` (2026-12-25).
  Clip complete ways to WGS84 bounds −78.86, 42.82, −77.50, 43.26 for the open line and 12 km around Buffalo-Depew for the station kit.
- Trace connected main-line railway ways with [the line settings](../../../tools/station-refs/lines/buffalo-rochester.json)
  and `openline.py` in UTM 17N (`EPSG:32617`). The path measures 97,907 m from Buffalo-Depew Track 1 ([way 52095964](https://www.openstreetmap.org/way/52095964))
  to Rochester Track 1 ([way 48732003](https://www.openstreetmap.org/way/48732003)), matching the 97.5 km corridor reference in Issue #574 (comment `8052110569`).
  Major rail structures along the trace include 26 rail bridges ≥ 20 m (including the Genesee River / High Falls viaduct, I-490 downtown bridge, Erie Canal bridge, I-390 Outer Loop bridges, Black Creek bridge, I-90 New York State Thruway bridges, Tonawanda Creek bridge at Batavia, and Ellicott Creek bridge) and 0 tunnels.
- The 120 m route grid places the stops 97,960 m apart in the game (53 m difference, fit smoothly across `12,000–84,000 m`, `easeOutM = 0`).
  All bridge, road, water and tunnel records remain in surveyed metres.

## B. Ground and railway

The Buffalo-Depew station frame is 42.9073312, −78.7266268, travel bearing 81.1° (east-northeast along Track 1 [way 52095964](https://www.openstreetmap.org/way/52095964)).
In game, Buffalo-Depew is an odd station (`platformSideInGame = +1`, platform on the left): Track 1 lies at `left = 0`, Track 2 lies at `left = −4.20 m`, the north player platform sits at `left = +1.68..+7.20 m`, `along = −158..+58 m`, the south platform sits at `left = −11.80..−6.00 m`, and the 1979 Amtrak Standard Stations Program headhouse ([way/93551693](https://www.openstreetmap.org/way/93551693)) stands south of Track 2 (`left = −33.4..−17.3 m`, `along = −15.5..+17.7 m`) linked by a covered south breezeway and an enclosed glazed concourse skybridge (`y_soffit = 6.55 m >= 5.80 m`).
The real-track curvature table (`track --only buffalo-depew`) settles to inbound max 1.1 m / p90 0.2 m and outbound max 0.6 m / p90 0.1 m within 9.6 km.

The 75 m station terrain grid (`public/stations/buffalo-depew.terrain.json`, `n = 309, cellM = 75`) is baked from USGS 3DEP 1/3 arc-second NAD83/NAVD88 tiles `USGS_13_n43w079_20220429.tif` and `USGS_13_n44w079_20260316.tif` (`'buffalo-depew': '3dep'`), with `baseM = 206.5 m`, `relMin = −46.7 m`, and `relMax = +60.5 m`.

Rail elevation starts at Buffalo-Depew with `startLiftM: 202.6587` (+202.6587 m over the regional 10.8 m baseline, putting Buffalo-Depew rail at `+213.4587 m` world Y), climbs onto the Batavia / Onondaga Escarpment plain (`274 m` at km 45), descends through Byron, Churchville, and Chili (`171 m` at km 85), and arrives at Rochester's exact `+161.3153 m` world Y (preserving Rochester–Syracuse's `+122.7880 m` and Syracuse–Albany's `+12.5001 m` handoffs unchanged).
`npm run check:heights -- --fetch` verifies `buffalo-depew – rochester` against AWS Terrain Tiles (`ok`, median error 0.8 m, worst 8.0 m).

## C. Roads and water

The [127 USGS 3DEP tiles](../../../tools/station-refs/3dep/buffalo-rochester.txt) provide 1 m bare-earth LiDAR (NAD83 UTM 17N & 18N, NAVD88 metres) across the full 97.9 km corridor (`tools/station-refs/3dep/tiles.py` generalized to compute native UTM zone dynamically across 78°W).
Along the open line, `legcrossings.py` resolves 70 road/rail/water crossings and bridges (`gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`) including Ellicott Creek (`-6.5 m`), Tonawanda Creek (`-2.5 m`), I-90 New York State Thruway twin carriageways (`-5.9 / -5.8 m`), Black Creek (`-2.7 m`), I-490 Western Expressway twin overpasses (`+9.5 / +9.5 m`), I-390 Outer Loop twin underpasses (`-5.2 / -5.5 m`), Erie Canalway Trail (`+8.4 m`), and Erie Canal (`-8.5 m`), with flat double-track aprons at every US MUTCD level crossing (0 `thing-in-train`, 0 `land-over-rail`).
`legroads.py` exports 2,192 road ribbons (316 km, 29 KB gzip) with OSM `lanes`/`width`/`surface`, `skipDriveways: true`, `BRIDGE=128` grade-separated highway overpasses, and 78 real OSM level crossings.
`legtowns.py` exports 4,266 building footprints (26 KB gzip) with OSM `buildingTags` (`flags` roof/kind/material metadata) plus river ribbons for Genesee River, Erie Canal, Black Creek, Tonawanda Creek, Ellicott Creek, Murder Creek, Oatka Creek, and Cayuga Creek.
`legscape.py` exports 948 cross-sections (27 KB gzip, lazy-loaded). Ring D `farBlocked()` checks `legScape` water masks and kit water polygons so zero distant towers spawn in Genesee River or Erie Canal.

## D. Station building and dedicated Leg landmarks

- **Buffalo-Depew Amtrak Station** (`public/stations/buffalo-depew.hero.glb`, Pack v2 `files.hero`): 41.9 KB meshopt / 7.8 KB gzip, 2,980 tris, 9 draw calls, 0 embedded images, 27 sockets. Modeled in Blender 5.3 from `tools/asset-studio/blender/stations/buffalo_depew.py` and `docs/landscape/stations/arch/buffalo-depew.arch.json`: 1979 Amtrak Standard Stations Program Type 300B red-brown brick & bronze-steel modernist terminal with cantilevered flat fascia roof overhang, central raised clerestory daylight monitor, south drop-off canopy, covered breezeway, elevated glazed track skybridge, and full-length Amtrak platform canopies.
- **Dedicated Leg landmarks** (`src/generated/lines/buffalo-rochester/landmarks/*.glb`, Leg asset class, built from `tools/asset-studio/blender/landmarks/buffalo_rochester_landmarks.py`):
  1. `genesee-river-high-falls-bridge.glb` (33.5 KB raw / 4.5 KB gz, 2,676 tris, 5 draws) — 186 m multi-span steel deck-truss & Rochester limestone-pier viaduct over the Genesee River High Falls gorge with High Falls Dam stepped cascade (km 97.4 E / 0.5 W of Rochester).
  2. `erie-canal-bridge-chili.glb` (13.3 KB raw / 2.9 KB gz, 752 tris, 3 draws) — 48 m riveted steel Warren through-truss rail bridge & concrete canal abutments over the Erie Canal (km 92.4 E / 5.5 W of Rochester).
  3. `tonawanda-creek-bridge-batavia.glb` (14.3 KB raw / 3.2 KB gz, 848 tris, 3 draws) — 54 m riveted steel Pratt through-truss rail bridge over Tonawanda Creek at Batavia (km 45.7 E / 52.2 W of Rochester).

## E. Open line and verification

- `rideways.py` writes the 29-point trace into `tools/station-refs/rideWays.json` so the Itinerary map renders `buffalo-depew – rochester` as solid real map data.
- Open-line inspector (`suspects.mjs --line buffalo-depew`): 0 `thing-in-train`, 0 `land-over-rail`, 0 `bridge-end-in-air`, 0 `street-in-water`, 0 `house-in-water`, 133 total rows across 97.9 km; 0 new rows on `rochester – syracuse`. Station inspector (`suspects.mjs buffalo-depew`): 11 rows (0 water/street intrusions).
- Verified with `npm run typecheck`, `npm run test:areas`, `npm run check:heights -- --fetch`, `node tools/station-refs/corridorCheck.mjs`, `npm run build` (`packs:bake`), `npm run check:budgets`, `npm run check:release`, `npm run docs:check`, `npx wrangler deploy --dry-run`, dual-light `ride-sweep.mjs` (noon + `--hour 17.8`), `npm run verify:route-stability`, and WebGPU screenshots.
