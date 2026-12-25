# Albany-Rensselaer to Poughkeepsie

Albany-Rensselaer lies 110,106 m north of [Poughkeepsie](poughkeepsie-penn.md) along the Amtrak Empire Corridor / Hudson Line.
In the global loop, station 158 (`albany-rensselaer`) precedes station 159 (`poughkeepsie`), so the surveyed line runs southbound (`from: "albany-rensselaer", to: "poughkeepsie"`).
Going westbound (northbound) from Poughkeepsie to Albany-Rensselaer puts the Hudson River on the left; returning southbound puts it on the right.
The open shuttle runs between Albany-Rensselaer and Brunswick, passing through Poughkeepsie, New York Penn, New Haven, Providence, Boston South, Portland and Freeport without reversing.

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik New York extract `us_new-york.osm.pbf` (2026-12-25).
  Clip complete ways to WGS84 bounds −74.05, 41.68, −73.65, 42.68 for the open line and 12 km around Albany-Rensselaer for the station kit.
- Trace connected main-line railway ways with [the line settings](../../../tools/station-refs/lines/albany-poughkeepsie.json)
  and `openline.py` in UTM 18N (`EPSG:32618`). The path measures 110,106 m from Albany-Rensselaer platform Track 1 ([way 915242122](https://www.openstreetmap.org/way/915242122))
  to Poughkeepsie platform track ([way 319621427](https://www.openstreetmap.org/way/319621427)). Major rail bridges and tunnels along the trace include
  22 rail bridges (including Stockport Creek 158 m and Roeliff Jansen Kill 106 m) and 1 short rock-cut tunnel (`81,484–81,552 m`, 68 m).
- The 120 m route grid places the stops 110,082 m apart in the game (24 m difference, fit smoothly across `12,000–96,000 m`, `easeOutM = 0`).
  All bridge, road, water and tunnel records remain in surveyed metres.

## B. Ground and railway

The Albany-Rensselaer station frame is 42.6412829, −73.7415552, travel bearing 189.9° (south-southwest along platform Track 1 [way 915242122](https://www.openstreetmap.org/way/915242122)).
In game, Track 1 lies at `left = 0`, platform on the right (`platformSide = -1`), with two island platforms (`left = -1.68..-7.08 m` and `-16.80..-22.50 m`) serving four platform tracks and western yard sidings.
The real-track curvature table (`track --only albany-rensselaer`) settles to inbound p90 1.6 m / max 2.7 m and outbound p90 0.3 m / max 0.8 m.

The 75 m station terrain grid (`public/stations/albany-rensselaer.terrain.json`, `n = 309, cellM = 75`) is baked from USGS 3DEP 1/3 arc-second NAD83/NAVD88 tile `USGS_13_n43w074_20260331.tif` (`'albany-rensselaer': '3dep'`), avoiding Hudson River bathymetry voids. Channel depths below −1.0 m are clamped to −0.50 m NAVD88 (`baseM = 6.52 m`, `relMin = −7.1 m`, `relMax = +230.1 m`).

Rail elevation starts at Albany-Rensselaer with `startLiftM: 1.7` (+1.7 m over the regional 10.8 m baseline, putting Albany-Rensselaer rail at +12.50 m world Y) and rises +4.30 m along the smoothed AWS Terrain Tiles relief profile (capped at 10‰ grade) to meet Poughkeepsie's +16.80 m world Y within 7 mm (`16.807 m`).
`npm run check:heights -- --fetch` verifies 57 reference places along `albany-rensselaer – poughkeepsie` (rail rises 11.3 m, ground rises 26.3 m, median error 1.8 m, worst 21.1 m — `ok`).

## C. Roads and water

The [49 USGS 3DEP tiles](../../../tools/station-refs/3dep/albany-poughkeepsie.txt) provide 1 m bare-earth LiDAR (NAD83 UTM 18N, NAVD88 metres) across all 16 UTM 18N blocks from Albany through Poughkeepsie.
Along the open line, `legcrossings.py` resolves 49 road/rail crossings and bridges (including I-90 Berkshire Thruway / Castleton-on-Hudson viaducts at `km 15.2`, Rhinecliff passenger overpass, and 42 level crossings) with zero train intrusions, and `legroads.py` maps 1,058 road rows (193 km, `reachM = 550 m`).
At Albany-Rensselaer, `streets --only albany-rensselaer` extracts 1,736 street ways, 105 traffic signals, and 597 crossings into the Road Stage B1 graph. US-9/20 ([way 33104246](https://www.openstreetmap.org/way/33104246), [way 385064470](https://www.openstreetmap.org/way/385064470)) and Riverside Avenue ([way 131813362](https://www.openstreetmap.org/way/131813362), [way 5640051](https://www.openstreetmap.org/way/5640051)) use explicit 7.2 m / 6.8 m rail-deck rises in `roadGraph.mjs` to clear the lowered yard tracks cleanly. `roadMetrics.test.ts` confirms zero signal poles inside asphalt, junctions, or crosswalks with >= 4.5 m spacing and aligned stop bars across Albany-Rensselaer.

The Hudson River is a tidal estuary along the entire leg. Sixty OSM Hudson River and Schodack Creek water polygons were merged into the open-line estuary cover (`banks.geojsonl`) with estuary level `overStopM = −8.35 m` (world Y `+4.15 m`, `fromM = 2800` to `toM = 106600`, safely above `WATER_LEVEL_Y = 0` and >= 1.36 m below lowest rail everywhere). Outside Albany-Rensselaer's 2.8 km flat station apron, tidal Hudson kit water polygons clamp flat to −8.35 m in `bakeGlb.mjs`.

## D. Station and town

The [Albany-Rensselaer station model](../../../tools/asset-studio/blender/stations/albany_rensselaer.py) ([arch spec](../stations/arch/albany-rensselaer.arch.json)) models the 2002 Berger Lehman Neo-Classical red-brick and Indiana limestone headhouse aligned to OSM `way/86977282`, featuring arched brick-and-stone facade bays, a central glazed copper clerestory cupola (`y = 22.85 m`), East Street entrance portico, elevated enclosed track skybridge (`y >= 6.42 m`, clearing the 5.8 m kinematic envelope), and two island platforms (`left = -7.08..-1.68 m` and `-22.50..-16.80 m`, terminating at `z = +46 m` before Track 2's S-curve) with pitched standing-seam copper canopies, benches, and yellow tactile strips (`5,700` tris, `9` draw calls, `31` sockets, `70.6 KB` meshopt / `12.3 KB` gz, `0` intruding triangles).
The station kit packs 108 Ring A, 2,350 Ring B, 228 Ring C, 28 Ring D, 4,813 Ring E corridor buildings, 2,222 road rows, and 7 canopies into a `1,635 KB` raw / `678 KB` gz station pack.

## E. Open line, dedicated landmarks, suspects and build steps

The open line builds 1,343 scape sections (`140 KB` raw / `44 KB` gz, lazy), 1,511 mapped houses (`towns.ts`), 1,058 road rows (`roads.ts`, `26 KB` raw / `19 KB` gz), 49 crossings (`crossings.ts`, `4.8 KB` raw / `3.3 KB` gz), 7 dedicated per-leg landmark GLBs (`landmarks.ts`), and named tributaries (`rivers.ts`: Stockport Creek 158 m, Roeliff Jansen Kill 106 m).

### Dedicated per-leg landmark GLBs (Leg asset class)

Built with `tools/asset-studio/blender/landmarks/albany_poughkeepsie_landmarks.py` + `tools/asset-studio/build-leg-landmarks.mjs --leg albany-poughkeepsie` into `src/generated/lines/albany-poughkeepsie/landmarks/` (`121.7 KB` raw / `25.4 KB` gz total, 0 embedded textures, counted in Leg budget and preloaded one leg ahead by `legDownload.ts`):

- **Walkway Over the Hudson** (`km 109.71`, `lat +380 m`, `yaw 12.2°`, `anchor: water`): `walkway-over-the-hudson.glb` (`42.1 KB` raw / `6.6 KB` gz, `4,012` tris, `3` draws) — 1889 Poughkeepsie-Highland Railroad Bridge steel cantilever deck-truss with A-frame steel towers on granite masonry piers above Poughkeepsie's north throat.
- **Rip Van Winkle Bridge** (`km 49.57`, `lat +440 m`, `yaw 12.3°`, `anchor: water`): `rip-van-winkle-bridge.glb` (`35.5 KB` raw / `6.4 KB` gz, `3,352` tris, `3` draws) — 1935 double-peak steel cantilever through-truss across Rogers Island and the Hudson River on twin-column concrete piers; generic concrete crossing slab split around `[49500, 49650]` so the sculpted truss carries the crossing cleanly.
- **Hudson-Athens Lighthouse** (`km 45.27`, `lat +288 m`, `anchor: water`): `hudson-athens-lighthouse.glb` (`8.7 KB` raw / `2.6 KB` gz, `156` tris, `5` draws) — 1874 Second Empire red-brick lighthouse with mansard roof and central lantern on granite caisson.
- **Saugerties Lighthouse** (`km 68.04`, `lat +593 m`, `anchor: water`): `saugerties-lighthouse.glb` (`8.6 KB` raw / `2.5 KB` gz, `144` tris, `5` draws) — 1869 red-brick keeper's house and white/black lantern tower on stone pier.
- **Rondout Lighthouse** (`km 85.31`, `lat +798 m`, `anchor: water`): `rondout-lighthouse.glb` (`8.0 KB` raw / `2.3 KB` gz, `132` tris, `5` draws) — 1915 Kingston / Rondout II buff-brick cube and cylindrical white beacon tower on stone caisson.
- **Esopus Meadows Lighthouse** (`km 91.57`, `lat +1140 m`, `anchor: water`): `esopus-meadows-lighthouse.glb` (`8.1 KB` raw / `2.3 KB` gz, `144` tris, `5` draws) — 1871 "Maid of the Meadows" white clapboard Victorian lighthouse with red mansard roof on granite pier.
- **Rhinecliff-Kingston Station** (`km 85.00`, `lat -36 m`, `anchor: ground`): `rhinecliff-station.glb` (`10.7 KB` raw / `2.7 KB` gz, `344` tris, `5` draws) — 1914 Warren & Wetmore Mission Revival cream-stucco station with terracotta hipped roofs, corner bell tower, and trackside canopy.

### Dual-light cruise audit & fixes (Round 4–5)

- **Alphabetical `legScape.ts` `locate()` shadowing**: Because `'albany-poughkeepsie' < 'poughkeepsie-penn'`, the 8 km `FAR_HOLD_M + FADE_OUT_M` tail (`share = 0`) of `albany-poughkeepsie` shadowed `poughkeepsie-penn` between `2.8–6.8 km`; fixed in `src/world/legScape.ts` by selecting the scape with highest `share` (falling back to highest `farShare`).
- **Shallow-angle crossing track ballast hole in `albany-rensselaer` (`113 m along, -15 m left`)**: Fixed universally in `src/world/trackNetwork.ts` `borders()` with a `0.14 m` cross-padding guard when equal-height tracks intersect (`signed <= 0 && Math.abs(dy) < 0.05`), clearing all 43 station packs with zero new track faults.
- **Dual-light `ride-sweep.mjs` (`--hour 13` noon & `--hour 17.8` low sun, 41 places × 4 views, 0 errors)**: Verified Albany-Rensselaer departure (`0–2 km`), I-90 Castleton viaduct (`15.2 km`), Stockport Creek (`37.8 km`), Hudson & Hudson-Athens Lighthouse (`44.4–45.3 km`), Rip Van Winkle Bridge (`49.5–49.7 km`), Roeliff Jansen Kill (`54.4 km`), Saugerties (`68.0 km`), short rock tunnel (`81.44–81.58 km` every 20 m — zero sky/light leaks or road clipping), Rhinecliff & Rondout (`85.0–85.4 km`), Esopus Meadows (`91.6 km`), and Walkway Over the Hudson into Poughkeepsie (`108.9–110.1 km`).
- **Live moving Hudson cruise LoAF/FPS audit (`1280×800 @ 1.5x`, WebGPU, 0 errors)**:
  - Noon (`13.5`, `km 44.8`, Hudson → Rip Van Winkle): `44.35 fps`, `held 0.95`, `p95 33.4 ms`, `p99 33.4 ms`, `max 50.1 ms`, `1` hitch, `maxDC 205`.
  - Low sun (`17.8`, `km 84.5`, Rhinecliff → Esopus): `44.44 fps`, `held 1.00`, `p95 33.4 ms`, `p99 33.4 ms`, `max 50.0 ms`, `0` hitches, `maxDC 207`.
- **`verify:route-stability`**: 5/6 segments `44.26–44.99 fps` (`p95/p99 33.4 ms`, `0–5` hitches); `border plain` `35.68 fps` under shared host GPU contention; 0 console/page errors.

Round 4 (`node tools/station-refs/suspects.mjs albany-rensselaer`) reported 41 suspects, checked against OSM/aerial context:
- Bridge-on-water / bridge-end items west of the station: Dunn Memorial Bridge (US-9/20) and I-787 Hudson waterfront interchange ramps spanning the Hudson River into downtown Albany; genuine highway viaducts.
- Waterfront items (`ends-in-water` west bank): Albany waterfront docks and USS Slater mooring along the Hudson River; genuine riverfront features.
- `large-building` (`9,413 m²` immediately east of headhouse): the real multi-level Albany-Rensselaer Amtrak Station Parking Garage; verified in OSM and aerial imagery.

Build sequence follows [TOOLS.md](TOOLS.md):
`osm --rederive --only albany-rensselaer`, `streets --only albany-rensselaer`, `track --only albany-rensselaer`, `rails --only albany-rensselaer --line-m 2000`, `visual`, `palette`, `viewpoints`, `corridor`, `kit`, `farskyline.py`, USGS 3DEP 1/3" terrain grid (`'albany-rensselaer': '3dep'`), `openline.py` → `railProfile.mjs` → `legscape.py` → `legtowns.py` → `legcrossings.py` → `legroads.py` → `build-leg-landmarks.mjs --leg albany-poughkeepsie` → `lines:index` → `hashes` → `packs:bake`.
