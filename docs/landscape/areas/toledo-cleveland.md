# Toledo to Cleveland

Toledo lies 172,021 m west of [Cleveland](cleveland-erie.md) along the Amtrak Lake Shore Limited / Norfolk Southern Chicago Line (historic New York Central / Lake Shore & Michigan Southern Water Level Route).
In the global loop, station 152 (`toledo`) precedes station 153 (`cleveland`), so the surveyed line runs eastbound (`from: "toledo", to: "cleveland"`).
Going westbound (heading `−1`) from Cleveland to Toledo departs Cleveland Lakefront Station under the Cleveland Memorial Shoreway (SR 2) beside Huntington Bank Field and Lake Erie, crosses the monumental 104 m 1956 vertical-lift **"Iron Curtain"** bridge (NYC/NS Bridge #1) over the Cuyahoga River mouth, runs above Edgewater Beach, passes under I-90, I-71, and I-480 beside Cleveland Hopkins International Airport, crosses the East and West Branches of the Rocky River at Berea, passes under the Ohio Turnpike (I-80), crosses the East and West Branches of the Black River at Elyria, rejoins Lake Erie past Vermilion River and Huron River, runs through Sandusky and across the open water of **Sandusky Bay** on the 1944 Bethlehem Steel single-leaf rolling-lift bascule and causeway bridges, crosses the Portage River at Port Clinton, runs across the Lake Erie coastal plain past Toussaint Creek and Crane Creek under I-280, spans the 233 m steel through-truss **Maumee River Swing Bridge**, and arrives at 1950 Streamline Moderne **Toledo Martin Luther King Jr. Plaza** (Central Union Terminal).
The open shuttle runs between Toledo and Brunswick without reversing at intermediate stops, passing through Cleveland, Erie, Buffalo-Depew, Rochester, Syracuse, Albany-Rensselaer, Poughkeepsie, New York Penn, New Haven, Providence, Boston South, Portland, and Freeport.

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik Ohio extract (`us_ohio.osm.pbf`, 2026-12-25).
  Clip complete ways to WGS84 bounds −83.72, 41.28, −81.55, 41.78 for the open line and 12 km around Toledo for the station kit.
  Lake Erie & Sandusky Bay water surface (`relation/4039900`, 94,229 shoreline vertices) exported directly into `legscape.py` so open water renders continuously on both sides of the Sandusky Bay causeway and along the Lake Erie shore.
- Trace connected main-line railway ways with [the line settings](../../../tools/station-refs/lines/toledo-cleveland.json)
  and `openline.py` in UTM 17N (`EPSG:32617`). The path measures 172,021 m from Toledo (`way/192855923`)
  to Cleveland Lakefront Track 1 (`way/93771788`), matching the 171.8 km corridor reference in Issue #574 (comment `8052112710`, within 0.13%).
  Major rail structures along the trace include 51 rail bridges (including Maumee River 233 m, Sandusky Bay causeway bridges 90 m / 121 m / 219 m / 130 m, Portage River 112 m, Huron River 97 m, Vermilion River 86 m, West/East Branch Black River 144 m / 74 m, East/West Branch Rocky River 86 m / 70 m, and Cuyahoga River "Iron Curtain" 104 m) and 0 tunnels.
- The 120 m route grid places the stops within 60 m of surveyed length (`fitM: [12000, 158000]`, `easeOutM = 0`).
  All bridge, road, water and tunnel records remain in surveyed metres.
- `profile.ts`, `scape.ts`, `crossings.ts`, `rivers.ts`, `towns.ts`, `roads.ts`, and `landmarks.ts` are all lazy-loaded (PR #605 pattern; zero static line imports in `src/generated/lines/index.ts`).

## B. Ground and railway

The Toledo station frame is 41.6373608, −83.5421015, travel bearing 107.9° (east-southeast along Track 1 `way/192855923`).
In game, Toledo is an even station (`platformSideInGame = −1`, player island platform on the right): Track 1 lies at `left = 0`, Track 2 lies at `left = −8.76 m` (S-curving toward `−4.20 m` beyond `+55 m`), the south player island platform (`platform0`) sits at `left = −7.08..−1.68 m`, `along = −152..+48 m`, the north station-side platform (`platform1`) sits at `left = +1.70..+7.80 m`, `along = −154..+90 m`, and the 1950 Streamline Moderne Martin Luther King Jr. Plaza headhouse (`way/430121151`) stands on the north side (`left = +14.0..+47.5 m`, `along = −34..+46 m`) connected over both running tracks by its vaulted glass-block concourse skybridge (`y = 6.60..11.45 m`).
The real-track curvature table (`track --only toledo`) settles outbound (toward Cleveland) to max 0.5 m / p90 0.6 m within 9.6 km.

The 75 m station terrain grid (`public/stations/toledo.terrain.json`, `n = 309, cellM = 75`) is baked from USGS 3DEP 1/3 arc-second NAD83/NAVD88 tile `USGS_13_n42w084_20230717.tif` (`'toledo': '3dep'`), with `baseM = 179.8 m`, `relMin = −6.0 m` (Maumee Bay / Lake Erie flat at `173.8 m` NAVD88 across 1,088 lake cells), and `relMax = +43.1 m`.

Rail elevation starts at Toledo with `startLiftM: 176.9089` (putting Toledo rail at `+187.7089 m` world Y, 6.3 m above Lake Erie at `+181.41 m`), crosses the Maumee River (+7.0 m above water), stays low across the western Lake Erie coastal plain and Sandusky Bay causeway (+4.1..+4.6 m above Sandusky Bay), climbs the Elyria/Berea glacial beach ridge (+66 m above Lake Erie near Berea / Hopkins Airport), drops down to the Cuyahoga River mouth (+4.3 m above water), and arrives at Cleveland's exact `+186.1131 m` world Y (preserving Cleveland–Erie and all eastern handoffs unchanged).
`npm run check:heights -- --fetch` verifies `toledo – cleveland` against AWS Terrain Tiles (`ok`, 88 places, rail rise 68.3 m vs ground rise 70.4 m, median error 0.5 m, worst 13.3 m).

## C. Roads and water

The [24 USGS 3DEP 1 m GeoTIFF tiles](../../../tools/station-refs/3dep/toledo-cleveland.txt) provide bare-earth LiDAR (NAD83 UTM 17N, NAVD88 metres) across all 22 10-km cells of the 172.0 km northern Ohio corridor.
Along the open line, `legcrossings.py` resolves 219 road/rail/water crossings and bridges (`gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`) including East Broadway, I-280, SR 2, I-80/I-90 Ohio Turnpike, I-480, I-71, I-90 Northwest Freeway, Cleveland Memorial Shoreway (US 6 / SR 2), and every mapped river/creek crossing, with flat aprons at every real US MUTCD level crossing (0 `thing-in-train`, 0 `land-over-rail`).
Generic rail bridge piers/girders (`legCrossings.ts`) are suppressed wherever a dedicated Blender 5.3 rail-bridge landmark GLB spans the crossing (`skipLineBridge`), preventing doubled piers.
`legroads.py` exports 7,005 road ribbons (about 908 km in the line frame, 88 KB gzip) with OSM `lanes`/`width`/`surface`, `skipDriveways: true`, `BRIDGE=128` grade-separated highway overpasses, and 206 real OSM level crossings.
`legtowns.py` exports 13,679 building footprints (80.0 KB gzip) with OSM `buildingTags` (`flags` roof/kind/material metadata) plus river ribbons for Maumee River, Crane Creek, Toussaint Creek, Portage River, Mills Creek, Pipe Creek, Huron River, Vermilion River, West/East Branch Black River, West/East Branch Rocky River, and Cuyahoga River.
`legscape.py` exports 1,689 cross-sections (46.2 KB gzip, lazy-loaded) with Lake Erie & Sandusky Bay water plane (`levelM: 173.8`, `overStopM: −6.3`, km 1.6 to 170.4).

### Huron, Elyria and I-90

Checked 2026-12-27 against [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer), the Ohio OSM extract above and the 1 m USGS bare-earth grid. The imagery was used for visual comparison only. The positions below use the survey profile in UTM 17N.

- At [Huron](https://www.openstreetmap.org/#map=18/41.423157/-82.639474), the continuous two-lane US 6 crosses a short stream. Carry the approaches over the coarse lake cells. At [SR 2](https://www.openstreetmap.org/#map=18/41.406026/-82.603263), use pairs of columns with a cap at the skew crossings. The column section and cap dimensions are estimates.
- At [West Bridge Street](https://www.openstreetmap.org/#map=18/41.370553/-82.117444) and [East Bridge Street](https://www.openstreetmap.org/#map=18/41.369633/-82.097873), approximate the channels as 20 and 26 m wide. The bare-earth transects put the banks roughly 5–8 m below the local rail profile. The Washington Avenue junction with Depot Street is about 5 m below it. Use bank grades where road decks meet underpass approaches, with limited shoreline variation in these cuts.
- On [I-90](https://www.openstreetmap.org/#map=18/41.467380/-81.783774), the inner eastbound branch has `lanes:forward=2`. Keep it clear of the opposing four-lane deck. The 3.5 m design allowance for the median includes rounding and parapet clearance. Approach profiles interpolate the two embankments sampled on either side of the lower streets. The transitions into the coarser terrain are estimated. The DEM does not measure the deck.

For a windowed bake use `85960:85961,130025:130040,130942:130950,131600:131760,163490:163540` for crossings and `82325:82500,130001:130013,130920:130970,131600:131685,163400:163720` for streets. Recompute the river ribbons with `legtowns.py` using the same water extract. Preserve the existing house bake.

## D. Station building, photo-backed signage, and dedicated Leg landmarks

- **Toledo Martin Luther King Jr. Plaza** (`public/stations/toledo.hero.glb`, Pack v2 `files.hero`): 92.8 KB meshopt / 13.1 KB gzip, 7,824 tris, 11 draw calls, 0 embedded images, 27 sockets. Modeled in Blender 5.3 from `tools/asset-studio/blender/stations/toledo.py` and `docs/landscape/stations/arch/toledo.arch.json`, photo-verified against Wikimedia Commons (`File:Martin_Luther_King_Jr._Plaza.jpg`, `File:Toledo_Amtrak_station_(1).png`, `File:Toledo_Amtrak_station_(10).png`, `File:Toledo_Amtrak_station_(20).png`, `File:Toledo_Amtrak_Sign.JPG`, `File:AmtrakToledo1.JPG`, `File:AmtrakToledo2.JPG`): 1950 Robert Crosbie Streamline Moderne 4-story buff-brick terminal with continuous horizontal glass-block ribbons, vaulted corrugated-roof glass-block concourse skybridge spanning above both tracks (`y = 6.60..11.45 m`), verdigris/seafoam-green curved-bracket riveted steel butterfly canopies with industrial pendant lamps, benches, glazed Amtrak shelters, and photo-verified double-sided `Toledo, OH` Amtrak hanging nameplates (`stationSignage.ts`).
- **Dedicated Leg landmarks** (`src/generated/lines/toledo-cleveland/landmarks/*.glb`, Leg asset class, built from `tools/asset-studio/blender/landmarks/toledo_cleveland_landmarks.py`):
  1. `maumee-river-swing-bridge.glb` (27.5 KB raw / 5.3 KB gz, 2,244 tris, 3 draws) — 233 m 1902 NYC/NS double-track steel Pratt through-truss swing bridge on circular cut-limestone pivot drum pier with plate-girder approach spans over the Maumee River (`pastM 1,070`).
  2. `sandusky-bay-bascule-bridge.glb` (21.1 KB raw / 3.7 KB gz, 1,688 tris, 3 draws) — 219 m 1944 Bethlehem Steel single-leaf rolling-lift bascule drawbridge with towering overhead counterweight truss, bridge-tender cabin, through-plate girder approaches & concrete causeway piers over Sandusky Bay (`pastM 65,764`).
  3. `cuyahoga-river-iron-curtain.glb` (22.8 KB raw / 5.3 KB gz, 1,612 tris, 3 draws) — 104 m 1956 NYC/NS Bridge #1 "Iron Curtain" Warren through-truss vertical-lift bridge with twin 38 m steel lift towers, sheave machinery houses & counterweights over the Cuyahoga River mouth entering Cleveland (`pastM 170,784`).

## E. Open line and verification

- `rideways.py` writes the 48-point trace into `tools/station-refs/rideWays.json` so the Itinerary map renders `toledo – cleveland` as solid real map data.
- Open-line inspector (`suspects.mjs --line toledo`): 0 `thing-in-train`, 0 `land-over-rail`, 355 total rows across 172.0 km; 0 new / 0 gone rows on `cleveland – erie` (186 before / 186 after).
- Verified with `npm run typecheck`, `npm run check:skills`, `npm run test:areas`, `npm run check:heights -- --fetch`, `node tools/station-refs/corridorCheck.mjs`, `npm run build` (`packs:bake`), `npm run check:budgets`, `npm run check:release`, `npm run docs:check`, `npx wrangler deploy --dry-run`, dual-light `ride-sweep.mjs` (noon + `--hour 17.8`), `npm run verify:route-stability`, and WebGPU screenshots.

## Ohio approach grades (2026-12-27)

Compared the frozen OSM ways with [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) and the USGS 3DEP 1 m bare-earth transects (NAVD88). The line JSON stores survey metres and heights relative to rail. Bridge elevations and the interpolated shoulders are estimates from the existing decks and ground samples.

- Follow Newberry Avenue across the low bank near 66543, and meet the underpasses at Tenney Street and Desmond Avenue. At 133574 the divided road climbs onto fill, about 9 m above the railway at 70 m to the right.
- The [I-71 bridge](https://www.openstreetmap.org/#map=18/41.42434/-81.82012) ends on a raised approach at 157901. Match its deck and ease the descent along the mapped carriageway to 158030. The column settings change the supports under the tall skew decks around Cleveland.
