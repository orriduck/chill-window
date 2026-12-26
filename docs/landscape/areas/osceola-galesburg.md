# Osceola to Galesburg

Osceola, Iowa lies **317,277 m** (`317.3 km`, `197.1 mi` vs `198.0 mi` official Amtrak timetable, ratio `0.996`) west of [Galesburg](galesburg-chicago-union.md) along the **Amtrak California Zephyr** (`Train 5/6`) / **BNSF Ottumwa Subdivision** (`EPSG:32615`).
In the global loop (`src/world/GlobalRailNetwork.ts`), station `148` (`osceola`) precedes station `149` (`galesburg`), so the surveyed line runs eastbound (`from: "osceola", to: "galesburg"`), extending the US open section westward from `galesburg` through Iowa with continuous `setsOutTailFirst` consist orientation and zero height shift at `galesburg` or `chicago-union`.

Departing Osceola's historic 1907 CB&Q brick depot (`347.3 m`) ENE (`55.2°`), the double-track BNSF main line curves east across Clarke County over Kansas Street (`3.03 km` underpass) and beneath US-34 (`4.29 km` concrete overbridge), winds along Brush Creek and White Breast Creek past Lucas and Chariton (`41.5 km`), crosses Monroe County past Albia (`89.5 km`), spans the wide Des Moines River north of Ottumwa (`121.55 km`, riveted Warren through-truss & plate-girder viaduct), skirts downtown Ottumwa (`128 km`), runs across the southern Iowa prairie through Fairfield (`167 km`), crosses the Skunk River near Rome (`193.74 km`, riveted steel Warren through-truss bridge) and Big Creek (`199.12 km`) into Mount Pleasant (`202 km`), descends the Mississippi River limestone bluffs at Burlington (`248.8 km`), crosses the Mississippi River on the iconic weathering Cor-Ten steel **Burlington Rail Bridge** (`249.12 km`, BNSF Bridge 204.66 vertical-lift span + twin 37 m sheave towers & fixed Warren truss spans) into Gulfport, Illinois, climbs the Illinois prairie through Monmouth (`290 km`), and arrives smoothly into Galesburg Amtrak Station (`237.8 m`).

## A. Inputs, references, and distance

- **Map & terrain**: [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0, Geofabrik `us_iowa.osm.pbf` + `us_illinois.osm.pbf` clipped to the corridor bbox, merged & deduplicated via `osmium time-filter`) and AWS Terrain Tiles (`terrarium`, relative relief only; full 3,141-row scape audit confirms **`voidCells === 0`**, `min -57.0 m`, `max +56.0 m`, `maxRowJump 50.0 m` at the Burlington Mississippi River limestone bluff).
- **Real-world & YouTube / photo references**:
  - Wikimedia Commons `Category:Osceola station`: `File:Osceola_station,_July_2016.jpg` (1907 Prairie/Craftsman CB&Q reddish-brown brick depot, continuous cream limestone water table & window-sill belt course, projecting trackside telegraph bay window, steep dark-green shingled cross-gable over double freight doors, deep overhanging hipped roof supported by heavy angled wood knee brackets, brick chimney, twin-post Amtrak `Osceola, IA` sign), `File:Osceola_Iowa_Station_Amtrak.jpg` (trackside view from eastbound California Zephyr showing twin-post Amtrak sign + route-map kiosk), `File:Chicago,_Burlington_and_Quincy_Railroad_(CB&Q)_Depot_Osceola,_IA_(38231893714).jpg` (251 N Main St street facade with matching cross-gable & ADA ramp), `File:Osceola_Amtrak_Station_platform.jpg` (Superliner boarding on low concrete platform).
  - Wikimedia Commons bridge photo: `File:Burlington_Lift_Span_Open.JPG` (BNSF Bridge 204.66 weathering Cor-Ten steel 370-ft curved-top vertical-lift truss span with central grey machinery house, twin sheave towers, and fixed Warren through-truss east channel spans).
  - YouTube references (`docs/landscape/stations/refs/osceola.json`): `Exploring Osceola, Iowa Amtrak Station` (`8DkBcL0uebU`), `Amtrak California Zephyr arriving in Osceola, IA` (`hWanm7VzfAs`), `Amtrak California Zephyr #6 ride Ottumwa to Burlington, Iowa` (`UTUGS45JCSY`), `Amtrak California Zephyr west over Mississippi River & through Burlington, Iowa` (`awkCJ2-cfTk`), `Crossing the Mighty MISSISSIPPI River, into BURLINGTON, Iowa` (`ZgLpellaA48`), `Amtrak California Zephyr Part 8: Ottumwa, IA to Chicago, IL` (`sfLMqxOsQU4`).
- **Traced profile**: [line settings](../../../tools/station-refs/lines/osceola-galesburg.json) + `openline.py` in UTM 15N (`EPSG:32615`): **317,277 m** (`317.3 km`, rail length ratio `0.996` vs timetable), max grade `10 ‰`, stop `347.3 m`, ground vs rail p95 `0.8 m`, `kitEndCoverM: 800`.
- **Lazy loading**: `profile.ts`, `scape.ts`, `crossings.ts`, `rivers.ts`, `towns.ts`, `roads.ts`, and `landmarks.ts` are all strictly lazy-loaded (`src/generated/lines/index.ts`, zero static imports).

## B. Ground and railway

- **Osceola station frame (`osm --rederive`)**: `41.037250, −93.765155`, **`travelBearingDeg: 55.2°`** (`stop track under the platform`, matching BNSF Ottumwa Sub ENE departure heading; `inbound` max error `0.9 m` / p90 `0.4 m`, `outbound` max error `1.1 m` / p90 `0.5 m` within 9.6 km; `platformSideInGame: "right"` / `-1`; guarded by `usStationAuditGuards.test.ts` `< 45°`).
- **Elevation continuity**: `startLiftM: 343.9289` hands off seamlessly into `galesburg` (`234.5289` lift, `0.0000 m` shift to `galesburg`, `chicago-union`, or any downstream leg). `npm run check:heights -- --fetch`: `osceola – galesburg` **`ok`** (`160` places, rail rises `185.4 m` vs ground `185.5 m`, median error `2.0 m`, worst `16.5 m`).
- `public/stations/osceola.terrain.json`: `n = 121`, `cellM = 150`, `minM = −67`, `maxM = +18`, `voidsFixed = 0`.
- `public/stations/osceola.json`: `141 KB` (`a = 152`, `b = 697`, `c = 66`, `e = 154`, `roads = 506`, `canopies = 2`).
- `docs/landscape/stations/streets/osceola.json`: `61 KB` (`439` ways, `666` junctions, `1` signal, `5` crossings).
- Station pack: `osceola` **489 KB raw / 216 KB gzip** (`<= 8 MB / 3 MB` cap, `files.hero` auto-discovered).

## C. Roads, crossings, buildings, and water

- `crossings.ts`: Pass-1 `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`, US `underM: { street: 4.8, lane: 4.2, path: 3.0, water: 3.5 }`, 4 `wideSpans` (`Des Moines River`, `Skunk River`, `Big Creek`, `Mississippi River`), `0` tunnel mouths.
- `roads.ts`: **4,457 rows**, **797 km** (`90 KB raw / 59 KB gz`), `widths: "mapped"` (`100%` OSM widths + `BRIDGE=128` on Pass 1), `skipDriveways: true`, `skipDeadEndService: true`, `396` level crossings.
- `towns.ts`: **6,041 houses**, **702 wings** (`80 KB raw / 43 KB gz`, `buildingTags: true`, `looks: [[0, "new_england"]]`).
- `rivers.ts`: 6 calibrated named rivers & creeks (`White Breast Creek` `18 m`, `Middle Avery Creek` `14 m`, `Des Moines River` `110 m`, `Skunk River` `72 m`, `Long Creek` `18 m`, `Mississippi River` `230 m` centered cleanly on the Burlington navigation channel at `km 249.12` so west-bank Burlington streets stay dry and cliff-free).
- `scape.ts`: **3,141 cross-sections** (`327 KB raw / 88.5 KB gz`, `0` void cells, `0` cliff spikes).

## D. Station building, photo-backed signage, and dedicated Leg landmarks

- **Osceola Amtrak Station** (`public/stations/osceola.hero.glb`, `tools/asset-studio/blender/stations/osceola.py`, `docs/landscape/stations/arch/osceola.arch.json`):
  - **46.2 KB meshopt / 9.4 KB gz**, `3,060 tris`, `11 draw calls`, `23 sockets`, `0 embedded images`.
  - **100% material-audited against `bindHeroStationGlb` in `StationBuilder.ts`** (`asphalt_platform`, `safety_tactile`, `osceola_concrete`, `osceola_brick`, `osceola_limestone`, `roof_slate`, `iron_dark`, `steel_brushed`, `window_glow`, `lamp_glow`, `sign_board` — **0 unmapped / Play-Doh materials**).
  - Passes `npm run check:station-heroes` (0 intruding triangles across Track 1 & Track 2, flush platform furniture within `[-20 mm, +5 mm]`, foundation plinth plunges `-2.4 m <= -1.0 m`).
  - Photo-backed Amtrak `Osceola, IA` signage (`src/stations/stationSignage.ts`, `File:Osceola_station,_July_2016.jpg`), twin-post brushed-aluminum platform signs & illuminated timetable/route-map kiosk verified upright & unclipped in close-up QA.
- **Dedicated Leg landmarks** (`src/generated/lines/osceola-galesburg/landmarks/*.glb`, `tools/asset-studio/blender/landmarks/osceola_galesburg_landmarks.py`):
  1. `des-moines-river-viaduct.glb` — **13.6 KB raw / 3.0 KB gz**, `940 tris`, `3 draws` (`pastM 121546`, 154 m riveted BNSF steel Warren through-truss & plate-girder river bridge centered squarely over the Des Moines River).
  2. `skunk-river-bridge.glb` — **13.2 KB raw / 2.9 KB gz**, `892 tris`, `3 draws` (`pastM 193736`, 136 m riveted BNSF steel Warren through-truss & plate-girder river bridge centered squarely over the Skunk River near Rome).
  3. `burlington-mississippi-lift-bridge.glb` — **28.4 KB raw / 6.0 KB gz**, `2,332 tris`, `4 draws` (`pastM 249124`, 254 m weathering Cor-Ten steel BNSF Bridge 204.66 vertical-lift bridge over the Mississippi River at Burlington, IA — 110 m curved-top Parker/Warren vertical-lift main span with central machinery house, twin 37.5 m sheave towers, twin fixed Warren through-truss channel spans, and battered concrete river piers).

## E. Inspector & 2-minute departure/arrival + `±1 km` landmark audit

- `node tools/station-refs/suspects.mjs --line osceola`: **170 suspects** across 317.3 km (`0.54`/km; **`0` `thing-in-train`, `0` `land-over-rail`, `0` `land-step`, `0` `street-in-water`, `0` `house-in-water`, `0` `house-in-air`/`land`/`street`**; reduced from `175 -> 170` after calibrating `Des Moines River` `140 -> 110 m` and `Mississippi River` `540 -> 230 m`).
- `node tools/station-refs/suspects.mjs osceola`: **1 suspect** (`ends-in-water` boat-ramp service stub into Grade Lake `1.89 km` away; `0` `street-in-water`, `0` `house-in-water`, `0` `street-in-house`, `0` `bridge-end`).
- **2-minute departure/arrival & `±1 km` landmark window inventory**:
  - Osceola 2-min departure (`0–5 km`): `1` (`km 4.34` `0.1 m` class-2 ramp tolerance, verified clean in `12`); **`0`** `street-in-water`, `house-in-water`, `street-gap`, `street-ends-at-line`, `street-cut-by-line`, `bridge-as-bank`.
  - Des Moines River `±1 km` (`120.4–122.5 km`): `1` (`km 122.11` far-right `584 m` valley bend `land-seam`); **`0`** `street-in-water`, `house-in-water`, broken roads (verified clean in `15`–`16`).
  - Skunk River `±1 km` (`192.6–194.7 km`): **`0` suspects total** (verified clean in `17`).
  - Burlington Mississippi River `±1 km` (`248.3–250.4 km`): **`0` suspects total** (verified clean in `18`–`20`).
  - Galesburg 2-min arrival (`312–317.3 km`): **`0` suspects total** (verified clean in `21`–`23`).
- `node tools/station-refs/verifySegment.mjs --segment osceola-galesburg-s01`: **`0` defects, `0` missing data** (`voids: 0`, `cliff spikes: 0`, `lazy import ok: true`).
- **4-Quadrant Full-Frame WebGPU QA** (`/tmp/zephyr-osceola-shots/`, `1280×800`, `kit.reveal = 1.00`, `0` console/page errors, steady **`58.7–60.7 FPS`** across 24 shots covering tri-light `13:00`/`18:36`/`21:18`, seated `WINDOW` + overviews, upright `Osceola, IA` sign close-up, Osceola 2-min dep/arr, Galesburg 2-min arr & handoff, and all 3 Leg bridges).

## F. Verification

- `npm run typecheck`, `npm run test:ci`, `legScape.test.ts`, `usStationAuditGuards.test.ts`, `pennNewHaven.test.ts`, `npm run check:station-heroes`, `npm run check:packs`, `npm run build`, `npm run check:budgets` (`Shared boot 11.46 MB`, `Init JS 495.2 KB gz`, `osceola-galesburg leg 1.78 MB`), `npm run check:release`, `npm run check:heights -- --fetch`, `npm run docs:check`, `npm run check:skills`, `npx wrangler deploy --dry-run`: **ALL PASS**.
