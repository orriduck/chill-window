# Erie to Buffalo-Depew

Erie lies 149,106 m west of [Buffalo-Depew](buffalo-rochester.md) along the Amtrak Lake Shore Limited / CSX Erie West Subdivision (Water Level Route).
In the global loop, station 154 (`erie`) precedes station 155 (`buffalo-depew`), so the surveyed line runs eastbound (`from: "erie", to: "buffalo-depew"`).
Going westbound (heading `−1`) from Buffalo-Depew to Erie departs across I-90 (New York State Thruway) beside Frontier Yard, passes under I-190 (Niagara Thruway) beside CSX Buffalo Jct Yard, crosses the 123 m Buffalo River Strauss heel-trunnion bascule bridge with Lake Erie and Buffalo Outer Harbor opening on the right, runs past Tifft Yard and Smoke Creek, passes under NY 179 (Milestrip Expressway), spans Eighteen Mile Creek gorge (41 m) and Big Sister Creek (77 m), crosses the 146 m Cattaraugus Creek Warren through-truss bridge right beside Sunset Bay and Lake Erie, continues past Silver Creek, Dunkirk, Canadaway Creek, Chautauqua Creek, and I-90 (AMVETS Memorial Highway) into Pennsylvania past the 1899 Lake Shore Railway Museum at North East, Sixteenmile Creek, Twelvemile Creek, Fourmile Creek, CSX Erie Yard, and PA 290 (Bayfront Connector), arriving at 1927 Art Deco Erie Union Station.
The open shuttle runs between Erie and Brunswick without reversing at intermediate stops, passing through Buffalo-Depew, Rochester, Syracuse, Albany-Rensselaer, Poughkeepsie, New York Penn, New Haven, Providence, Boston South, Portland, and Freeport.

## A. Inputs and distance

- [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL 1.0. Geofabrik New York (`us_new-york.osm.pbf`) and Pennsylvania (`us_pennsylvania.osm.pbf`) extracts (2026-12-25), merged and deduplicated via `osmium merge` / `osmium time-filter`.
  Clip complete ways to WGS84 bounds −80.22, 42.02, −78.60, 43.00 for the open line and 12 km around Erie for the station kit.
  Lake Erie water surface (`relation/4039900`) polygonized from the 111 real OSM outer shoreline ways in that bbox (including Presque Isle Bay, Sunset Bay, Dunkirk Harbor, and Buffalo Outer Harbor).
- Trace connected main-line railway ways with [the line settings](../../../tools/station-refs/lines/erie-buffalo.json)
  and `openline.py` in UTM 17N (`EPSG:32617`). The path measures 149,106 m from Erie Track 1 ([way 133197286](https://www.openstreetmap.org/way/133197286))
  to Buffalo-Depew Track 1 ([way 52095964](https://www.openstreetmap.org/way/52095964)), matching the 148.9 km corridor reference in Issue #574 (comment `8052111229`).
  Major rail structures along the trace include 27 rail bridges ≥ 20 m (including Buffalo River 123 m, Cattaraugus Creek 146 m, Big Sister Creek 77 m, I-90 NYS Thruway 63 m, Fourmile Creek 46 m, Eighteen Mile Creek 41 m, Silver Creek 38 m, Canadaway Creek 26 m, Sixteenmile Creek 23 m, Smoke Creek 21 m) and 0 tunnels.
- The 120 m route grid places the stops within 60 m of surveyed length (`fitM: [12000, 134000]`, `easeOutM = 0`).
  All bridge, road, water and tunnel records remain in surveyed metres.
- `profile.ts` is lazy-loaded (`"lazy": true`) via `loadProfile` in `loadScapes()` to keep the Initial JS bundle under the 550 KB gzip cap.

## B. Ground and railway

The Erie station frame is 42.1205288, −80.0820363, travel bearing 68.7° (east-northeast along Track 1 [way 133197286](https://www.openstreetmap.org/way/133197286)).
In game, Erie is an even station (`platformSideInGame = −1`, platform on the right): Track 1 lies at `left = 0`, Track 2 lies at `left = −8.76 m` (S-curving to `−4.20 m` past `+55 m`), the south player island platform sits at `left = −7.08..−1.68 m`, `along = −152..+48 m` (terminating before the Track 2 S-curve), the north station-side platform sits at `left = +1.70..+7.80 m`, `along = −154..+84 m`, and the 1927 Art Deco Erie Union Station headhouse ([way/841499506](https://www.openstreetmap.org/way/841499506)) stands north of Track 1 (`left = +15.0..+50.2 m`, `along = −135.5..+63.5 m`).
The real-track curvature table (`track --only erie`) settles to inbound max 1.1 m / p90 0.2 m and outbound max 0.5 m / p90 0.1 m within 9.6 km.

The 75 m station terrain grid (`public/stations/erie.terrain.json`, `n = 309, cellM = 75`) is baked from USGS 3DEP 1/3 arc-second NAD83/NAVD88 tiles `USGS_13_n43w081_20210630.tif` and `USGS_13_n43w080_20211122.tif` (`'erie': '3dep'`), with `baseM = 211.4 m`, `relMin = −37.6 m` (Lake Erie at `173.8 m` NAVD88), and `relMax = +246.2 m`.

Rail elevation starts at Erie with `startLiftM: 207.8915` (putting Erie rail at `+218.6915 m` world Y), climbs the glacial beach ridge through North East, PA (`253 m` at km 25), descends along Lake Erie through Westfield, Dunkirk (`183 m`), Cattaraugus Creek (`178 m`), Angola (`213 m`), and South Buffalo / Buffalo River (`177 m`), and arrives at Buffalo-Depew's exact `+213.4587 m` world Y (preserving Buffalo-Depew–Rochester `+161.3153 m`, Rochester–Syracuse `+122.7880 m`, and Syracuse–Albany `+12.5001 m` handoffs unchanged).
`npm run check:heights -- --fetch` verifies `erie – buffalo-depew` against AWS Terrain Tiles (`ok`, 76 places, rail rise 76.1 m vs ground rise 75.5 m, median error 1.1 m, worst 11.4 m).

## C. Roads and water

The [39 USGS 3DEP tiles](../../../tools/station-refs/3dep/erie-buffalo.txt) provide 1 m bare-earth LiDAR (NAD83 UTM 17N, NAVD88 metres) across the full 149.1 km corridor across western NY and NW PA.
Along the open line, `legcrossings.py` resolves 136 road/rail/water crossings and bridges (`gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`) including PA 290 Bayfront Connector (`+6.9 m`), Fourmile Creek (`−7.8 m`), Twelvemile Creek (`−6.9 m`), Sixteenmile Creek (`−12.7 m`), I-90 AMVETS Memorial Highway (`+9.3 / +9.0 m`), Big Sister Creek (`−20.6 m`), Eighteen Mile Creek gorge (`−3.9 m` / `−29.8 m` far banks), NY 179 Milestrip Expressway (`+7.3 / +7.4 m`), Smoke Creek (`−5.2 m`), Buffalo River (`−2.4 m`), I-190 Niagara Thruway (`+6.8 m`), and I-90 NYS Thruway (`−5.0 m`), with road-width-padded flat aprons at every US MUTCD level crossing (0 `thing-in-train`, 0 `land-over-rail`).
`legroads.py` exports 3,675 road ribbons (567 km, 48 KB gzip) with OSM `lanes`/`width`/`surface`, `skipDriveways: true`, `BRIDGE=128` grade-separated highway overpasses, and 159 real OSM level crossings.
`legtowns.py` exports 13,888 building footprints (78.7 KB gzip) with OSM `buildingTags` (`flags` roof/kind/material metadata) plus river ribbons for Buffalo River, Cattaraugus Creek, Big Sister Creek, Eighteen Mile Creek, Silver Creek, Canadaway Creek, Chautauqua Creek, Twentymile Creek, Sixteenmile Creek, Twelvemile Creek, Sevenmile Creek, Sixmile Creek, Fourmile Creek, and Smoke Creek.
`legscape.py` exports 1,460 cross-sections (46.6 KB gzip, lazy-loaded) with Lake Erie water plane (`levelM: 173.8`, `overStopM: −37.4`, km 1.6 to 141.0). Ring D `farBlocked()` checks `legScape` water masks and all 4 Erie + 9 Buffalo-Depew Ring D points sit strictly on dry land (`in_lake = False`).

## D. Station building and dedicated Leg landmarks

- **Erie Union Station** (`public/stations/erie.hero.glb`, Pack v2 `files.hero`): 76.0 KB meshopt / 9.9 KB gzip, 6,240 tris, 10 draw calls, 0 embedded images, 31 sockets. Modeled in Blender 5.3 from `tools/asset-studio/blender/stations/erie.py` and `docs/landscape/stations/arch/erie.arch.json`: 1927 Fellheimer & Wagner Art Deco tan/buff brick & Indiana-limestone terminal with three-story concourse rotunda pavilion, fluted limestone pilasters, geometric terracotta Art Deco parapet frieze, projecting W 14th Street entrance marquee, long two-story west express wing, covered trackside arcade, and full-length Amtrak platform canopies.
- **Dedicated Leg landmarks** (`src/generated/lines/erie-buffalo/landmarks/*.glb`, Leg asset class, built from `tools/asset-studio/blender/landmarks/erie_buffalo_landmarks.py`):
  1. `buffalo-river-bascule-bridge.glb` (20.4 KB raw / 4.4 KB gz, 1,376 tris, 4 draws) — 123 m 1915 Strauss heel-trunnion riveted steel truss bascule rail bridge with overhead concrete counterweight box, A-frame trunnion tower, and bridge-tender operator house over Buffalo River (pastM 136,748 / 12.3 km W of Buffalo-Depew).
  2. `cattaraugus-creek-bridge-irving.glb` (25.5 KB raw / 4.1 KB gz, 1,996 tris, 3 draws) — 146 m twin-span riveted steel Warren through-truss & plate-girder viaduct on battered cut-limestone icebreaker piers over Cattaraugus Creek near Sunset Bay / Lake Erie (pastM 94,262 / 54.8 km W of Buffalo-Depew).
  3. `lake-shore-railway-museum-northeast.glb` (12.7 KB raw / 3.3 KB gz, 534 tris, 5 draws) — 1899 Lake Shore & Michigan Southern brick & limestone passenger depot with sloped overhanging hipped slate roof, glazed depot windows, and Pullman-green heritage display coach at North East, PA (pastM 22,420, 22 m north / Lake Erie side of track / 126.7 km W of Buffalo-Depew).

## E. Open line and verification

- `rideways.py` writes the 38-point trace into `tools/station-refs/rideWays.json` so the Itinerary map renders `erie – buffalo-depew` as solid real map data.
- Open-line inspector (`suspects.mjs --line erie`): 0 `thing-in-train`, 0 `land-over-rail`, 0 `street-in-water`, 211 total rows across 149.1 km; 0 new rows on `buffalo-depew – rochester` (133 before / 133 after). Station inspector (`suspects.mjs erie`): 14 rows (0 near-rail faults).
- Verified with `npm run typecheck`, `npm run test:areas`, `npm run check:heights -- --fetch`, `node tools/station-refs/corridorCheck.mjs`, `npm run build` (`packs:bake`), `npm run check:budgets`, `npm run check:release`, `npm run docs:check`, `npx wrangler deploy --dry-run`, dual-light `ride-sweep.mjs` (noon + `--hour 17.8`), `npm run verify:route-stability`, and WebGPU screenshots.

### Open-line crossing repairs, 2026-12-27

Reapply `python3 tools/station-refs/empireGrades.py` after baking crossings and rivers. Distances below use the survey line in metres. See the [3DEP source list](../../../tools/station-refs/3dep/erie-buffalo.txt) and [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer). OSM gives the branches and shared endpoints. Imagery confirms their arrangement. The 1 m USGS bare earth samples are NAVD88. Deck profiles between banks are estimates relative to the rail.

- Join contiguous Sixteenmile Creek ways at their mapped endpoints so extended ends do not overlap.
- The ramp and I-90 share a slab at 27833. Carry the through grade to the fork and ease it into the ramp. Open column bents support this crossing and the roads at 40959 and 47252.
- At 115430 the low Eighteen Mile Creek samples on both sides of the rail are about 180 m NAVD88. Interpolate the channel through the ravine and blend its bed back to the banks. Broadway's two carriageways in Buffalo share one opening between 142617 and 142657.
