# Poughkeepsie to New York Penn

[Poughkeepsie](../stations/poughkeepsie.md) lies 116,959 m north of [New York Penn](new-york-penn.md) along the Metro-North / Amtrak Hudson Line and Empire Connection.
In the global loop, station 159 (`poughkeepsie`) precedes station 160 (`new-york-penn`), so the surveyed line runs southbound (`from: "poughkeepsie", to: "new-york-penn"`).
Going westbound (northbound) from Penn to Poughkeepsie puts the Hudson River on the left; returning southbound puts it on the right.
The open shuttle runs between Poughkeepsie and Boston South, passing through New York Penn without reversing.

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik New York extract `us_new-york.osm.pbf`, MD5 `46f18a6ccdb4afc158a63da242c73559` (2026-12-25).
  Clip complete ways to WGS84 bounds −74.08, 40.70, −73.80, 41.80 for the open line and 12 km around Poughkeepsie for the station kit.
- Trace connected main-line railway ways with [the line settings](../../../tools/station-refs/lines/poughkeepsie-penn.json)
  and `openline.py` in UTM 18N (`EPSG:32618`). The path measures 116,959 m from Poughkeepsie platform track [way 319621427](https://www.openstreetmap.org/way/319621427)
  to New York Penn. Major rail bridges and tunnels along the trace include Wappinger Creek (73 m), Breakneck Tunnel (163 m),
  Foundry Cove (25 m), Bear Mountain Bridge tunnel (106 m), Anthony's Nose tunnel (77 m), Croton River (125 m), Yonkers viaduct (160 m),
  Spuyten Duyvil Swing Bridge (188 m), Riverside viaduct (618 m), Freedom Tunnel (6,372 m), West Side tunnels (511 m, 53 m),
  and the Empire Connection (clipped at −600 m to meet Penn's existing western tunnel gallery).
- The 120 m route grid places the stops 117,009 m apart in the game (50 m difference). The difference fits smoothly into the release interval `110,000–116,359 m` inside Freedom Tunnel.
  All bridge, road, water and tunnel records remain in surveyed metres.

## B. Ground and railway

The Poughkeepsie station frame is 41.7070398, −73.9379658, travel bearing 180.2° (due south along main platform track [way 319621427](https://www.openstreetmap.org/way/319621427)).
In game, Track 1 lies at `left = 0`, platform on the left (`platformSide = 1`), and Track 2 at `right = 4.2 m` (`left = -4.2 m`).
The real-track curvature table (`track --only poughkeepsie --no-settle`) stays within p90 1.0 m / max 23.9 m inbound and p90 0.7 m / max 9.3 m outbound; settling was omitted because it diverged on the curved Hudson shore.

The 75 m station terrain grid (`public/stations/poughkeepsie.terrain.json`, `n = 309, cellM = 75`) is baked from USGS 3DEP 1/3 arc-second NAD83/NAVD88 tiles (`n42w074`, `n42w075`), replacing a −3,043 m bathymetry void in AWS Terrain Tiles in the Hudson River. Channel depths below −1.0 m are clamped to −0.50 m NAVD88 (`baseM = 11.69 m`, `relMin = −12.2 m`, `relMax = +328.7 m`).

Rail elevation starts at Poughkeepsie with `startLiftM: 6` (+6 m over the regional 10.8 m baseline, putting Poughkeepsie rail at +16.8 m world Y) so the low Hudson shoreline (0.1–3.9 m NAVD88) remains above the global `WATER_LEVEL_Y = 0` plane (`+4.62 m` estuary water surface, `>= +5.42 m` dry banks) and vegetation/grass render cleanly along the shore.
Rail heights along the open line are smoothed estimates from AWS Terrain Tiles capped at 10‰ grade, easing back down to Penn's unchanged 10.8 m baseline over `110,000–116,359 m` inside Freedom Tunnel. Freedom Tunnel and the Empire Connection use Manhattan city-cover boxes (`onPennWestApproach`) rather than alpine rock-bore massifs.

## C. Roads and water

At km 104.04 the George Washington Bridge carries two superposed pairs of roadways.
The rounded pier keys of each pair are too close to identify one level alone.
`doubleDecks` pairs the half-metre crossing centres, lower first. The lower bents carry
both levels via posts along the kerbs, keeping the lower lanes open. The bearing spacing
and post dimensions are model estimates. See the [bridge references](../../../REFERENCES.md).

Over water, the two levels stay separate to the edge of the mapped road extract.
A common end coordinate there represents a cut through the frame. It provides
no road connection between levels.

At Arden Point (km 39.196) the mapped trail reaches the bridge at the junction.
A graded landing connects the path to the deck. At Riverbank State Park and
five other overpasses the high approach carries across the deck. The pavement,
parapets and underside follow the same raised profile.

Road benches follow the encoded road vertices. Esri World Imagery and the OSM extract
locate the shore roads. The 2026-12-27 check of 3DEP samples along Breakneck Road
gave ground heights about 7.1 to 9.5 m above the estimated rail profile between
km 30.413 and 30.547. The game blends these heights into the coarser hillside.
The other benches fit the local approaches, shoulders and water surface.
They do not establish surveyed road or deck elevations.

The [53 USGS 3DEP tiles](../../../tools/station-refs/3dep/poughkeepsie-penn.txt) provide 1 m bare-earth LiDAR (NAD83 UTM 18N, NAVD88 metres: `NY_SouthEast4County_A22`, `NY_FEMAR2_Central_2018_D19`, `NY_CMPG_2013`, `NY_Sandy_Ul_Du_Or_2013`, `NJ_NE6County_B23`) covering Manhattan through Poughkeepsie.
Along the open line, `legcrossings.py` resolves 96 road/rail crossings and bridges (including Mid-Hudson Bridge, Bear Mountain Bridge, Tappan Zee / Gov. Mario M. Cuomo Bridge, and George Washington Bridge approaches) and `legroads.py` maps 3,975 road rows (389 km).
At Poughkeepsie, `streets --only poughkeepsie` extracts 1,461 street ways, 93 traffic signals, and 336 crossings into the Road Stage B1 graph. Main Street Bridge ([way 479614133](https://www.openstreetmap.org/way/479614133)) uses an explicit 6.8 m rail-deck rise in `roadGraph.mjs` to clear Track 2 cleanly; deck heights without tagged clearance remain DEM-estimated.

The Hudson River is a tidal estuary at sea level along the entire leg. Thirty-eight OSM Hudson River water polygons were merged into the open-line estuary cover (`banks.geojsonl`) with estuary level −1.2 m NAVD88 (`overStopM = −12.18 m`, world Y `+4.62 m`, `fromM = 2800` to `toM = 109000`). Outside Poughkeepsie's 2.8 km flat station apron, tidal Hudson kit water polygons clamp flat to −12.18 m in `bakeGlb.mjs` so shoreline vertices do not climb steep 75 m bluff cells. In `legscape.py`, tidal estuary DEM grids clamp below `min(tide.levelM) - 2 m` so AWS Terrarium NOAA bathymetry voids (−100 to −3,000 m) along the Hudson and Spuyten Duyvil Creek cannot produce synthetic shoreline cliff spikes.

## D. Station and town

The [Poughkeepsie station model](../../../tools/asset-studio/blender/stations/poughkeepsie.py) models the 1918 Warren & Wetmore Beaux-Arts headhouse aligned to OSM `building:part` outlines (`way/1456418584`–`1456418587`), featuring limestone/buff masonry walls, three arched Palladian windows per elevation, gabled slate roof with oculus pediments, Main Street portico, enclosed steel-and-glass pedestrian overpass (`y = 6.32–9.75 m`, clearing the 5.8 m kinematic envelope), and east/west platforms with canopies and benches (`5,318` tris, `8` draw calls, `27` sockets, `66.9 KB` raw / `15.8 KB` gz). Exact façade cornice and roof dimensions are inferred from architectural proportions and public photographs (not LiDAR-measured).

## E. Open line, dedicated landmarks, suspects and build steps

The open line builds 1,418 scape sections, 19,624 mapped houses (`towns.ts`), 3,975 road rows (`roads.ts`), 96 crossings (`crossings.ts`), 3 dedicated per-leg landmark GLBs (`landmarks.ts`), and named tributaries (`rivers.ts`, with Croton River at 120 m and Spuyten Duyvil Creek carried by the estuary polygon).

### Dedicated per-leg large building landmarks (Leg asset class)

Built with `tools/asset-studio/blender/landmarks/hudson_landmarks.py` + `tools/asset-studio/build-leg-landmarks.mjs` into `src/generated/lines/poughkeepsie-penn/landmarks/` (`82.7 KB` raw / `14.8 KB` gz total, 0 embedded textures, counted in Leg budget and preloaded one leg ahead by `legDownload.ts`):

- **North River Wastewater Treatment Plant & Riverbank State Park** (`km 107.06`, `lat +192 m`, `109,597 m²`, OSM `height: 29.5 m`): `north-river-riverbank.glb` (`40.2 KB` raw / `4.5 KB` gz, `3,216` tris, `6` draws) — precast concrete arched bay arcade over Hudson water caissons (`-9 m`), rooftop green park, running track oval, athletic/natatorium/theater pavilions, and Denny Farrell glass greenhouse.
- **Dia:Beacon** (`km 24.03`, `lat -99 m`, `16,120 m²`, photo-estimated `9.4 m` eave / `12.6 m` sawtooth ridges / `13.8 m` south wing): `dia-beacon.glb` (`25.9 KB` raw / `4.3 KB` gz, `2,064` tris, `5` draws) — 1929 Nabisco Daylight Factory with red-brick pilasters, steel-sash factory windows, 12 north-facing sawtooth skylight monitors, loading canopy, and `-6 m` stone plinth.
- **Bannerman's Castle & Pollepel Island** (`km 28.92`, `lat +285 m`, `1,657 m²`, photo-estimated height): `bannerman-castle.glb` (`16.6 KB` raw / `6.0 KB` gz, `1,084` tris, `4` draws) — granite Pollepel Island plinth (`-7 m..+6.7 m`), east harbor crenellated stone rampart, roofless red-brick arsenal ruin walls, four corner turrets, and hilltop Bannerman Family Residence ruin.

Lower-priority large buildings audited in OSM and left on generic `towns.ts` for future follow-up: IBM Poughkeepsie Main Campus (`km 5.1–6.2`, `46,877 m²`, inland `-297..-385 m`), Croton-Harmon Yard & Shops (`km 63.6–64.8`, `22,023 m²` + `11,024 m²`), Yonkers Waterfront / Sugar Refinery (`km 93.3–94.4`, `11,086 m²` + `10,437 m²`), Sing Sing Correctional Facility (`km 69.3`, `9,958 m²`), and Riverside Drive high-rise (`km 107.64`, `13,219 m²`, `102 m`).

### Dual-light cruise audit & fixes (Round 4–5)

- **Spuyten Duyvil floating shards (`km 100.5`)**: Caused by `LegTowns` not invalidating cached `LegRoads_33` tiles when `new-york-penn.terrain.json` streamed in mid-build; fixed by keying `LegTowns`'s frame signature on `stationKitTerrainVersion()`.
- **Stray thin grey towers in the Hudson River off Riverbank State Park (`km 107.0`)**: Caused by `new-york-penn` Ring D Lower Manhattan towers (`d[104]`, `d[120]`, and `left < -3700`) projecting across the curved `WorldSpline` onto `poughkeepsie-penn`'s open-line Hudson River corridor (`km 106–109`); fixed universally via `KitPlacer.farBlocked()` in `StationSurroundings.ts` / `buildRingD()` (skipping Ring D towers in open-line lakes or on distant measured-line curl-backs while preserving the Midtown skyline).
- **Dual-light `ride-sweep.mjs` (`--hour 13` noon & `--hour 17.8` low sun, 37 places, 0 errors)**: Uncovered surface road clipping inside shallow Freedom Tunnel (`km 108.5`) and Ring 0 portal-cut floor sky gaps at Breakneck (`km 30.675`) & Bear Mountain (`km 45.85`) mountain tunnel mouths. Fixed universally via shallow-tunnel bore exclusion in `roadGround()` (`src/world/stations/legRoads.ts`) and a merged `stoneMat` portal floor apron on mountain `tunnel-portal` instances (`src/world/WorldStructures.ts`); re-verified clean at noon and `17.8`.
- **`verify:route-stability`**: 6/6 segments passed (`44.55–45.00 fps`, `p95 33.4 ms`, `p99 33.4 ms`, `max 33.5–50.1 ms`, `0–2` hitches > 50 ms, 0 errors). Moving Hudson cruises (`km 23.5` and `km 100.1`): `43.6–43.8 fps`, `p95 33.4 ms`, `max 50.1 ms`, `1` hitch, `maxDrawCalls 213–216`.

Round 4 (`node tools/station-refs/suspects.mjs poughkeepsie`) reported 11 suspects, checked against OSM/aerial context:
- Suspects 1–2 (`ends-in-water`, class 9 at `28, -203` and `-845, -885`): real waterfront boat ramps / Hudson docks (Kaal Rock / Upper Landing); keep as mapped.
- Suspects 3, 5, 8 (`bridge-end` / `bridge-on-water`, class 1 at `467, -654` / `509, 85` / `398, -1135`): the Mid-Hudson Bridge (US-44/NY-55, 786 m span across the Hudson) and its ramps; genuine landmark structure.
- Suspects 4, 6, 7 (`bridge-end`, class 6/0 at `-288, 690`, `288, 1313`, `1780, 146`): Fall Kill Creek / US-9 overpass decks at Ring B/corridor seams; no track intrusion.
- Suspects 9–10 (`house-on-street`, class 6 at `496, 1122` and `-1336, 935`): minor private driveway / garage overlaps > 900 m east of the line in residential Poughkeepsie; out of near-track view.
- Suspect 11 (`large-building`, `5,214 m²` at `-64, -58`): the real multi-level Metro-North Poughkeepsie Station Parking Garage west of the tracks; verified present in OSM and satellite imagery, height DEM/OSM-estimated.

Build sequence follows [TOOLS.md](TOOLS.md):
`osm --rederive --only poughkeepsie`, `streets --only poughkeepsie`, `track --only poughkeepsie --no-settle`, `rails --only poughkeepsie --line-m 2000`, `visual`, `palette`, `viewpoints`, `corridor`, `kit`, `farskyline.py`, USGS 3DEP 1/3" terrain grid (`'poughkeepsie': '3dep'`), `openline.py` → `railProfile.mjs` → `legscape.py` → `legtowns.py` → `legcrossings.py` → `legroads.py` → `lines:index` → `hashes` → `packs:bake`.
