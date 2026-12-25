# Rochester to Syracuse

Rochester lies 128,413 m west of [Syracuse](syracuse-albany.md) along the Amtrak Empire Corridor / Water Level Route (Lake Shore Limited / CSX Rochester Subdivision).
In the global loop, station 156 (`rochester`) precedes station 157 (`syracuse`), so the surveyed line runs eastbound (`from: "rochester", to: "syracuse"`).
Going westbound (heading `−1`) from Syracuse to Rochester skirts Onondaga Lake past the New York State Fairgrounds, crosses the Erie Canal and the 542 m Seneca River Bridge through the Montezuma wetlands, follows the Clyde River, Erie Canal, and Ganargua Creek through Lyons, Newark, Palmyra, and Fairport (past the Fairport Lift Bridge), crosses NY 590 (Outer Loop) and Goodman Street Yard, and arrives at the Louise M. Slaughter Rochester Station in downtown Rochester.
The open shuttle runs between Rochester and Brunswick without reversing at intermediate stops, passing through Syracuse, Albany-Rensselaer, Poughkeepsie, New York Penn, New Haven, Providence, Boston South, Portland, and Freeport.

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik New York extract `us_new-york.osm.pbf` (2026-12-25).
  Clip complete ways to WGS84 bounds −77.72, 42.96, −76.08, 43.26 for the open line and 12 km around Rochester for the station kit.
- Trace connected main-line railway ways with [the line settings](../../../tools/station-refs/lines/rochester-syracuse.json)
  and `openline.py` in UTM 18N (`EPSG:32618`). The path measures 128,413 m from Rochester Track 1 ([way 48732003](https://www.openstreetmap.org/way/48732003))
  to Syracuse Track 1 ([way 20148027](https://www.openstreetmap.org/way/20148027)). Major rail structures along the trace include
  27 rail bridges (including the 543 m Seneca River Bridge at Montezuma, 62 m Erie Canal Bridge at Montezuma, 149 m NY 590 Outer Loop Bridge,
  Erie Canal bridges at Lyons and Newark, four Ganargua Creek crossings, Owasco River, Canandaigua Outlet, Irondequoit Creek, and Onondaga Creek) and 0 tunnels.
- The 120 m route grid places the stops 128,398 m apart in the game (15 m difference, fit smoothly across `12,000–114,000 m`, `easeOutM = 0`).
  All bridge, road, water and tunnel records remain in surveyed metres.

## B. Ground and railway

The Rochester station frame is 43.1636069, −77.6086477, travel bearing 52.6° (northeast along Track 1 [way 48732003](https://www.openstreetmap.org/way/48732003)).
In game, Rochester is an even station (`platformSideInGame = -1`, platform on the right): Track 1 lies at `left = 0`, Track 2 lies at `left = −8.76 m` (S-curving to `−4.20 m` past `+55 m`), the player island platform sits at `left = −7.08..−1.68 m`, `along = −156..+48 m`, and the Louise M. Slaughter Rochester Station headhouse ([relation/15654037](https://www.openstreetmap.org/relation/15654037)) stands south of Track 2 (`left = −40.0..−11.4 m`) linked by an enclosed glazed concourse skybridge (`y_soffit = 6.45 m >= 5.80 m`).
The real-track curvature table (`track --only rochester`) settles to inbound p90 0.9 m (west toward Chili / Buffalo-Depew) and outbound p90 0.6 m / max 4.6 m (east toward Fairport / Syracuse).

The 75 m station terrain grid (`public/stations/rochester.terrain.json`, `n = 309, cellM = 75`) is baked from USGS 3DEP 1/3 arc-second NAD83/NAVD88 tile `USGS_13_n44w078_20260316.tif` (`'rochester': '3dep'`), with `baseM = 157.8 m`, `relMin = −83.4 m` (Lake Ontario at 74.4 m NAVD88), and `relMax = +58.8 m`.

Rail elevation starts at Rochester with `startLiftM: 150.5153` (+150.5153 m over the regional 10.8 m baseline, putting Rochester rail at `+161.3153 m` world Y), descends gently down the Irondequoit and Erie Canal plain (`138 m` at Fairport, `131 m` at Palmyra, `124 m` at Lyons, `116 m` at the Seneca River / Montezuma Marsh), and arrives at Syracuse's exact `+122.7880 m` world Y (preserving Syracuse–Albany's `+12.5001 m` handoff unchanged).
`npm run check:heights -- --fetch` verifies `rochester – syracuse` against AWS Terrain Tiles (`ok`).

## C. Roads and water

The [85 USGS 3DEP tiles](../../../tools/station-refs/3dep/rochester-syracuse.txt) provide 1 m bare-earth LiDAR (NAD83 UTM 18N, NAVD88 metres) across all UTM 18N 10 km blocks from Rochester through Syracuse.
Along the open line, `legcrossings.py` resolves 87 road/rail/water crossings and bridges (including NY 590 Outer Loop, I-90 New York State Thruway, NY 695, I-690, NY 14, NY 31, Seneca River, Erie Canal, Ganargua Creek, Irondequoit Creek, Canandaigua Outlet, Owasco River, and Onondaga Creek).
`legroads.py` exports 3,520 road ribbons (514 km, 47 KB gzip) with OSM `lanes`/`width`/`surface` and `BRIDGE=128` grade-separated highway overpasses plus 66 US MUTCD grade crossings.
`legtowns.py` exports 9,985 building footprints (56 KB gzip) plus river ribbons for Seneca River, Erie Canal, Enlarged Erie Canal, Clyde River, Ganargua Creek, Irondequoit Creek, Owasco River, and Canandaigua Outlet.
`legscape.py` exports 1,253 cross-sections (39 KB gzip, lazy-loaded). Ring D `farBlocked()` checks `legScape` water masks and kit water polygons so zero distant towers spawn in Onondaga Lake, Seneca River, or Rochester waterways.

## D. Station building and dedicated Leg landmarks

- **Louise M. Slaughter Rochester Station** (`public/stations/rochester.hero.glb`, Pack v2 `files.hero`): 51.3 KB meshopt / 10.4 KB gzip, 4,080 tris, 7 draw calls, 0 embedded images, 27 sockets. Modeled in Blender 5.3 from `tools/asset-studio/blender/stations/rochester.py` and `docs/landscape/stations/arch/rochester.arch.json`: modernized Beaux-Arts buff-limestone & warm-brick headhouse with barrel-vaulted patina-copper central concourse, semi-circular arched clerestory lunettes, arched colonnade bays, east wing, elevated glazed concourse bridge over Track 2, and full-length arched Amtrak island platform canopy.
- **Dedicated Leg landmarks** (`src/generated/lines/rochester-syracuse/landmarks/*.glb`, Leg asset class, built from `tools/asset-studio/blender/landmarks/rochester_syracuse_landmarks.py`):
  1. `seneca-river-bridge.glb` (25.1 KB raw / 3.7 KB gz, 2,200 tris, 3 draws) — 542 m multi-span steel Pratt through-truss & plate-girder rail bridge over Seneca River / Montezuma Marsh (km 82.1).
  2. `erie-canal-bridge-montezuma.glb` (11.6 KB raw / 2.6 KB gz, 644 tris, 3 draws) — 62 m riveted steel through-truss rail bridge over the Erie Canal (km 83.2).
  3. `fairport-lift-bridge.glb` (15.8 KB raw / 3.8 KB gz, 740 tris, 5 draws) — 1914 NRHP Fairport Main Street vertical lift bridge & operator tower over the Erie Canal (km 15.8, 145 m right of eastbound / left of westbound track).
  4. `nys-fairgrounds-colonnade.glb` (14.2 KB raw / 3.0 KB gz, 720 tris, 5 draws) — New York State Fairgrounds Exposition Center & Classical Colonnade beside Onondaga Lake (km 122.2).

## E. Open line and verification

- `rideways.py` writes the 86-point trace into `tools/station-refs/rideWays.json` so the Itinerary map renders `rochester – syracuse` as solid real map data.
- Verified with `npm run typecheck`, `npm run test:areas`, `npm run check:heights -- --fetch`, `node tools/station-refs/corridorCheck.mjs`, `npm run build` (`packs:bake`), `npm run check:budgets`, `npm run check:release`, `npm run docs:check`, `npx wrangler deploy --dry-run`, dual-light `ride-sweep.mjs` (noon + `--hour 17.8`), `npm run verify:route-stability`, and WebGPU screenshots.
