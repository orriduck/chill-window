# Syracuse to Albany-Rensselaer

Syracuse lies 240,204 m west of [Albany-Rensselaer](albany-poughkeepsie.md) along the Amtrak Empire Corridor / Water Level Route (Lake Shore Limited).
In the global loop, station 157 (`syracuse`) precedes station 158 (`albany-rensselaer`), so the surveyed line runs eastbound (`from: "syracuse", to: "albany-rensselaer"`).
Going westbound (heading `−1`) from Albany-Rensselaer to Syracuse crosses the Livingston Avenue Bridge over the Hudson River, climbs West Albany Hill, crosses the Mohawk River at Schenectady, follows the Mohawk River and Erie Canal past Lock E10, Amsterdam, Little Falls, Utica, and Rome, and arrives at Syracuse's William F. Walsh Regional Transportation Center beside Onondaga Lake.
The open shuttle runs between Syracuse and Brunswick without reversing at intermediate stops, passing through Albany-Rensselaer, Poughkeepsie, New York Penn, New Haven, Providence, Boston South, Portland, and Freeport.

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik New York extract `us_new-york.osm.pbf` (2026-12-25).
  Clip complete ways to WGS84 bounds −76.30, 42.58, −73.65, 43.30 for the open line and 12 km around Syracuse for the station kit.
- Trace connected main-line railway ways with [the line settings](../../../tools/station-refs/lines/syracuse-albany.json)
  and `openline.py` in UTM 18N (`EPSG:32618`). The path measures 240,204 m from Syracuse platform Track 1 ([way 20148027](https://www.openstreetmap.org/way/20148027))
  to Albany-Rensselaer platform track ([way 915242122](https://www.openstreetmap.org/way/915242122)). Major rail structures along the trace include
  64 rail bridges (including Livingston Avenue Bridge 395 m over the Hudson River, Mohawk River Bridge at Schenectady 221 m, and West Canada Creek 181 m) and 1 short unnamed tunnel (`7,579–7,638 m`, 59 m).
- The 120 m route grid places the stops 240,251 m apart in the game (47 m difference, fit smoothly across `12,000–224,000 m`, `easeOutM = 0`).
  All bridge, road, water and tunnel records remain in surveyed metres.

## B. Ground and railway

The Syracuse station frame is 43.077093, −76.1699481, travel bearing 31.8° (northeast along platform Track 1 [way 20148027](https://www.openstreetmap.org/way/20148027)).
In game, Track 1 lies at `left = 0`, platform on the left (`platformSide = +1`), with Platform 1 (`left = +1.68..+7.20 m`) serving Track 1, Platform 2 (`left = −12.00..−5.92 m`) beside Track 2 (`left = −4.20 m`), and an enclosed glazed skybridge (`y >= 6.45 m`) linking both platforms to the William F. Walsh Regional Transportation Center (`way/108167225`).
The real-track curvature table (`track --only syracuse`) settles to inbound p90 0.6 m / max 1.4 m (toward Rochester along Onondaga Lake) and outbound p90 0.8 m / max 1.7 m (toward DeWitt Yard / Albany).

The 75 m station terrain grid (`public/stations/syracuse.terrain.json`, `n = 309, cellM = 75`) is baked from USGS 3DEP 1/3 arc-second NAD83/NAVD88 tiles `USGS_13_n44w077_20260316.tif` and `USGS_13_n43w077_20230227.tif` (`'syracuse': '3dep'`), with `baseM = 116.14 m`, `relMin = −5.8 m` (Onondaga Lake at 110.3 m NAVD88), and `relMax = +275.2 m`.

Rail elevation starts at Syracuse with `startLiftM: 111.988` (+111.988 m over the regional 10.8 m baseline, putting Syracuse rail at +122.788 m world Y), climbs gently to the Rome Summit (`~144 m` NAVD88), descends steadily down the Mohawk River Valley (`128 m` at Utica, `112 m` at Little Falls, `70 m` at Schenectady), tops West Albany Hill (`104 m`), and descends across the Livingston Avenue Bridge to meet Albany-Rensselaer's exact `+12.500 m` world Y (preserving Albany–Poughkeepsie's `+16.807 m` handoff unchanged).
`npm run check:heights -- --fetch` verifies 122 reference places along `syracuse – albany-rensselaer` (rail rises 135.9 m, ground rises 195.1 m, median error 1.2 m, worst 191.7 m — `ok`).

## C. Roads and water

The [66 USGS 3DEP tiles](../../../tools/station-refs/3dep/syracuse-albany.txt) provide 1 m bare-earth LiDAR (NAD83 UTM 18N, NAVD88 metres) across all 33 UTM 18N 10 km blocks from Syracuse through Albany-Rensselaer.
Along the open line, `legcrossings.py` resolves 158 road/rail/water crossings and bridges (including I-90 New York State Thruway, I-87 Adirondack Northway, Schenectady downtown underpasses at Erie Blvd / Union St / State St / Broadway, Albany approaches at North Pearl / Broadway / Colonie St, and Mohawk River / Oneida Creek crossings) with zero train intrusions, and `legroads.py` maps 8,626 road rows (1,149 km, `reachM = 500 m`).
At Syracuse, `streets --only syracuse` extracts 1,367 street ways, 43 traffic signals, and 48 crossings into the Road Stage B1 graph. The I-81 BUS / Park Street overpass ramps (`way/42044192`, `42044193`, `42044201`, `43149224`) use explicit 6.9 m rail-deck rises in `roadGraph.mjs` to clear Track 2 cleanly. `roadMetrics.test.ts` confirms zero signal poles inside asphalt, junctions, or crosswalks with >= 4.5 m spacing and aligned stop bars across Syracuse.

Beyond Syracuse's inner apron (`rMin >= 1,200 m`), Onondaga Lake and Nine Mile Creek kit water polygons clamp flat to −5.84 m (110.3 m NAVD88) in `bakeGlb.mjs` (sampling ring vertices as well as interior cells so narrow creek inlets stay below rail level). Along the open line, `legscape.py` ends at `237,000 m` (inside Albany's 10 km 3DEP terrain disk, avoiding AWS Terrarium Hudson bathymetry voids), and `rivers.ts` renders the Mohawk River, Erie Canal, Enlarged Erie Canal, West Canada Creek, East Canada Creek, Schoharie Creek, Caroga Creek, and Chittenango Creek.

## D. Station and town

The [Syracuse station model](../../../tools/asset-studio/blender/stations/syracuse.py) ([arch spec](../stations/arch/syracuse.arch.json)) models the 1998 William F. Walsh Regional Transportation Center aligned to OSM `way/108167225`, featuring red-brick walls with limestone plinth and belt course, tall center-gabled standing-seam atrium roof with glazed clerestory lantern monitor, glazed gable curtain walls, west Centro/Greyhound bus wing, glazed concourse neck, elevated pedestrian skybridge (`y >= 6.45 m`, clearing the 5.8 m kinematic envelope of Track 1 and Track 2), and two Amtrak platforms with standing-seam canopies, benches, and yellow tactile strips (`3,228` tris, `8` draw calls, `27` sockets, `45.5 KB` meshopt / `8.9 KB` gz, `0` intruding triangles).
The station kit packs 30 Ring A, 5,701 Ring B, 363 Ring C, 18 Ring D, 7,884 Ring E corridor buildings, 1,852 road rows, and 1 canopy into a `1,786 KB` raw / `677 KB` gz station pack.

## E. Open line, dedicated landmarks, suspects and build steps

The open line builds 2,355 scape sections (`245 KB` raw / `78.1 KB` gz, lazy), 16,534 mapped houses (`towns.ts`, `91.9 KB` gz), 8,626 road rows (`roads.ts`, `161 KB` raw / `108 KB` gz), 158 crossings (`crossings.ts`, `12.0 KB` raw / `8.2 KB` gz), 4 dedicated per-leg landmark GLBs (`landmarks.ts`), and 8 named rivers/canals (`rivers.ts`).

### Dedicated per-leg landmark GLBs (Leg asset class)

Built with `tools/asset-studio/blender/landmarks/syracuse_albany_landmarks.py` + `tools/asset-studio/build-leg-landmarks.mjs --leg syracuse-albany` into `src/generated/lines/syracuse-albany/landmarks/` (`112.5 KB` raw / `19.3 KB` gz total, 0 embedded textures, counted in Leg budget and preloaded one leg ahead by `legDownload.ts`):

- **Livingston Avenue Bridge** (`km 238.58`, `lat 0 m`, `anchor: rail`): `livingston-avenue-bridge.glb` (`40.7 KB` raw / `7.7 KB` gz, `3,536` tris, `3` draws) — 1901–1902 American Bridge Co. dark-steel Pratt through-trusses and central rotating swing-span truss with overhead control house on 1866 dressed-granite Hudson River piers, sloped (`−0.33%`) and aligned strictly to the straight 280 m Hudson River channel (`238.43–238.72 km`) with 10.9 m inner clearance for both running tracks.
- **Mohawk River Railroad Bridge at Schenectady** (`km 210.73`, `lat 0 m`, `anchor: rail`): `mohawk-river-bridge-schenectady.glb` (`21.9 KB` raw / `3.6 KB` gz, `1,756` tris, `3` draws) — 220 m multi-span steel Pratt through-truss and riveted plate-girder railroad bridge on masonry river piers across the Mohawk River.
- **Utica Union Station / Boehlert Transportation Center** (`km 86.86`, `lat +45 m`, `anchor: ground`): `utica-union-station.glb` (`30.3 KB` raw / `4.2 KB` gz, `2,316` tris, `5` draws) — 1914 Stem & Fellheimer Italian Renaissance Revival landmark with rusticated granite ground story, 13-bay buff-brick arched facade, stone entablature cornice, rooftop clock pediment, and trackside canopy.
- **Lock E10 Cranesville Movable Bridge Dam** (`km 190.89`, `lat +76 m`, `anchor: ground`): `lock-e10-cranesville-dam.glb` (`19.6 KB` raw / `3.8 KB` gz, `1,364` tris, `4` draws) — 1915 NYS Barge Canal / Erie Canal Movable Dam E-6 steel Pratt-truss bridge-dam with suspended vertical steel sluice gates, mass-concrete river piers, concrete lock chamber with miter gates, and two-story concrete control house on the Mohawk River.

### Dual-light cruise audit & fixes (Round 4–5)

- **False 59 m highway-overpass tunnel (`7,579–7,638 m`, East Syracuse)**: OSM tagged the flat concrete I-690 overpass as `tunnel=yes`, creating a rocky mound and torn portal at noon and low sun; stripped via `profile.kitCoverM: 7650` and verified clean in both lights.
- **Livingston Avenue Bridge grade & deck clearance (`km 238.58`)**: Sloped the 280 m bridge GLB at `−0.33%` matching the rail descent into Albany, lowered under-track deck to `y <= rail − 1.05 m`, widened inner truss clearance to `10.9 m` (matched on Mohawk River Bridge), and terminated before the east Rensselaer curve; re-verified zero deck protrusion or track crowding in both lights.
- **Syracuse skybridge `z = 0` sightline**: Shifted Walsh RTC skybridge circulation towers to `z ∈ [−14.0, −7.6]` so `0 m` stop left/right views frame Platform 1 / Onondaga Lake and Walsh RTC's red-brick & glass facade cleanly.
- **Dual-light `ride-sweep.mjs` (`--hour 13` noon & `--hour 17.8` low sun, 31 places × 4 views + 10-place after-fix re-sweep, `0` errors)**: Verified Syracuse, East Syracuse, DeWitt Yard, Rome, Utica Union Station, West Canada Creek, Little Falls, Amsterdam, Lock E10 Cranesville Dam, Mohawk River Bridge & Schenectady, I-87 Northway, Livingston Avenue Bridge, and seamless arrival into Albany-Rensselaer.
- **Live moving cruise LoAF audit (`1280×800 @ 1.5x`, WebGPU, `0` errors)**: `0` Long Animation Frames `> 50 ms` on both noon (`13.5`, Utica/Mohawk Valley) and low-sun (`17.8`, Schenectady/Mohawk River Bridge) moving rides.
- **`verify:route-stability`**: All 6 segments `43.90–45.00 fps` (`p95 33.4 ms`, `p99 33.4 ms`, `0–3` hitches, `0` console/page errors).

Round 4 (`node tools/station-refs/suspects.mjs syracuse`) reported 26 suspects, verified against OSM/aerial context:
- `#1..17` (`bridge-end`, `bridge-on-water`): I-81, I-81 BUS, I-690, Park St, Bear St, and Hiawatha Blvd highway viaducts crossing Onondaga Creek and Onondaga Lake Parkway; genuine bridges.
- `#18..21` (`house-in-water` at `43.0659, -76.1777`): Syracuse Metropolitan Wastewater Treatment Plant clarifier tanks sitting inside mapped treatment basins; real water-treatment structures.
- `#22..23` (`house-on-street`): Destiny USA skybridge/deck over Hiawatha Blvd; real structure.
- `#24` (`-6, -48`, `2,560 m²`): William F. Walsh Regional Transportation Center; replaced by sculpted Tier 1 hero GLB (`syracuse.hero.glb`).
- `#25..26` (`9,261 m²`, `9,675 m²`): Centro Transit garage and **NBT Bank Stadium** right east of Syracuse station; genuine landmarks.

Build sequence follows [TOOLS.md](TOOLS.md):
`streets --only syracuse`, `osm --rederive --only syracuse`, `track --only syracuse`, `rails --only syracuse --line-m 2000`, `visual`, `palette`, `viewpoints`, `corridor`, `kit`, `farskyline.py`, USGS 3DEP 1/3" terrain grid (`'syracuse': '3dep'`), `openline.py` → `railProfile.mjs` → `legscape.py` → `legtowns.py` → `rideways.py` → `legcrossings.py` → `legroads.py` → `build-station-hero.mjs --only syracuse` → `build-leg-landmarks.mjs --leg syracuse-albany` → `lines.mjs` → `assets:hashes` → `packs:bake`.

### Open-line crossing repairs, 2026-12-27

Run `python3 tools/station-refs/empireGrades.py` after the crossing and river bakes. The controls in the [line settings](../../../tools/station-refs/lines/syracuse-albany.json) use survey metres. In `surveyGrades` each row gives crossing centres, type, axis and pairs of distance and height relative to the rail. Interpolation stops at the listed limits. The road and channel profiles are estimates from OSM geometry, [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) and [1 m USGS 3DEP bare earth](../../../tools/station-refs/3dep/syracuse-albany.txt) in NAVD88. Bare earth omits bridge decks. The high ground sampled on a rail embankment also obscures the streets below it.

- Carry the two I-90 decks at 49.4 km and the divided road near Rome at 66.4 km across the intervening low terrain. Use the approach grades under the tracks at Rome and Schenectady.
- The Rome arm of the Mohawk measures 26–27 m across in the OSM water polygon. Join its contiguous reaches and grade the bed along the mapped channel. Along Old Station Road near NY 80 use 84 m for the main channel, within the observed 73–100 m range. Return to the existing downstream width at the 146701 m vertex where the polygon widens to 105–114 m.
- Follow the mapped forks, approaches and side streets at 105.5, 107.5, 186, 206.6, 213.3 and 233.8 km. Blend the steep Albany bank through the measured heights at offsets of 27, 45, 68 and 100 m. Keep the skewed streets clear under the rail deck near 237.9 km.
