# Galesburg to Chicago Union Station

Galesburg lies **261,096 m** (`261.1 km`, `162.2 mi` vs `162.4 mi` official Amtrak timetable) southwest of [Chicago Union Station](chicago-south-bend.md) along the **Amtrak California Zephyr** (`Train 5/6`) / **BNSF Mendota Subdivision & Chicago Subdivision ("The Racetrack")** (`EPSG:32616`).
In the global loop (`src/world/GlobalRailNetwork.ts`), station `149` (`galesburg`) precedes station `150` (`chicago-union`), so the surveyed line runs eastbound (`from: "galesburg", to: "chicago-union"`), extending the US open section westward through `chicago-union` with continuous `setsOutTailFirst` consist orientation.

Departing Galesburg Amtrak Station (`237.9 m`) NNE (`37.4°`), the line crosses over East Main Street and the BNSF Chillicothe Subdivision (former Santa Fe Transcon) flyover (`1.1 km`), passes over East Fremont Street (`2.47 km`, `-4.9 m` underpass) and beneath the I-74 / US-34 divided highway (`4.04 km`), runs across the Illinois prairie through Wataga, Galva, Kewanee (`260 m` divide), crosses Big Bureau Creek on a 122 m multi-span steel deck plate-girder viaduct (`89.89 km`) west of Princeton, continues through Mendota (`129 km`) and Plano, spans the wide Fox River at Aurora on an 80 m riveted steel Warren through-truss bridge (`199.89 km`), races east along the triple-track BNSF Racetrack through Naperville, Downers Grove, La Grange, crosses the Des Plaines River at Riverside/Lyons (`242.88 km`), runs along the raised Pilsen embankment over South Ashland Ave, South Halsted St, South Union Ave (`256.3–258.5 km`), passes beneath the elevated Dan Ryan Expressway (`258.55 km`), and curves north into Chicago Union Station (`179.5 m`).

## A. Inputs, references, and distance

- **Map & terrain**: [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0, Geofabrik `us_illinois.osm.pbf` clipped via `osmium`) and AWS Terrain Tiles (`terrarium`, relative relief only; 17 corrupted AWS z12 ringing/void cells at `km 129.3–129.8` near Mendota scrubbed to `voidCells === 0`, `min -43.5 m`, `max +56.5 m`, `maxRowJump 21 m`).
- **Real-world & YouTube / photo references**:
  - Wikimedia Commons `Category:Galesburg station (Amtrak)`: `File:GalesburgStation3.JPG` (1984/2015 red-brown Purington brick wainscot, cream upper siding, steep central gable over 3-window bay, hipped dark-shingled roof, flanking portico wings, gooseneck eave lamps, `GALESBURG` nameplate), `File:GalesburgStation4.JPG` (brick-base & ribbed-glass trackside platform shelter + flanking curved-eave steel canopies), `File:GalesburgStation1.JPG` (concrete platform with wide yellow tactile warning edge & BNSF signal bridge), `File:Galesburg station (2284456408).jpg` (Seminary St commercial brick row & Galesburg Railroad Museum CB&Q #3006).
  - YouTube references (`docs/landscape/stations/refs/galesburg.json`): `A Walk to Amtrak 382 from Galesburg Station (GBB)` (`AF8VN1uVqDE`), `Galesburg, IL | A 4K City Walking Tour` (`pcBYLT0DgQI`), California Zephyr Train 5/6 BNSF Racetrack & Mendota Subdivision cab/window perspectives (Chicago Union Station → Naperville → Aurora Fox River → Mendota → Princeton → Galesburg).
- **Traced profile**: [line settings](../../../tools/station-refs/lines/galesburg-chicago-union.json) + `openline.py` in UTM 16N (`EPSG:32616`): **261,096 m** (`261.1 km`, rail length ratio `1.001` vs timetable), max grade `10 ‰`, stop `237.9 m`, ground vs rail p95 `1.0 m`, `kitEndCoverM: 800` (preventing false urban rock-mountain cover in downtown Chicago Loop).
- **Lazy loading**: `profile.ts`, `scape.ts`, `crossings.ts`, `rivers.ts`, `towns.ts`, `roads.ts`, and `landmarks.ts` are all strictly lazy-loaded (`src/generated/lines/index.ts`, zero static imports).

## B. Ground and railway

- **Galesburg station frame (`osm --rederive`)**: `40.944498, −90.363513`, **`travelBearingDeg: 37.4°`** (`stop track under the platform`, matching actual BNSF Mendota Sub departure heading `37.4°–40.1°` NNE; `inbound` max error `2.9 m` / p90 `0.3 m`, `outbound` max error `0.7 m` / p90 `0.1 m` within 9.6 km).
- **Elevation continuity**: `startLiftM: 234.5289` aligns seamlessly into `chicago-union` (`187.4589 m`, zero shift to `chicago-south-bend` or any downstream leg). `npm run check:heights -- --fetch`: `galesburg – chicago-union` **`ok`** (132 places, rail rises `84.4 m` vs ground `83.1 m`, median error `0.8 m`).
- `public/stations/galesburg.terrain.json`: `n = 121`, `cellM = 150`, `minM = −47`, `maxM = +22`, `voidsFixed = 0`.
- `public/stations/galesburg.json`: `124 KB` (`a = 127`, `b = 467`, `c = 164`, `e = 85`, `roads = 635`, `canopies = 0`).
- `docs/landscape/stations/streets/galesburg.json`: `68 KB` (`576` ways, `773` junctions, `22` signals, `127` crossings).
- Station pack: `galesburg` **512 KB raw / 221 KB gzip** (`files.hero` auto-discovered).

## C. Roads, crossings, buildings, and water

- `crossings.ts`: **348 crossings** (with `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`, US `underM: { street: 4.8, lane: 4.2, path: 3.0, water: 3.5 }`, and outer `bridge=yes` handoff so underpass approaches stop at bridge abutments and let `BRIDGE=128` span adjacent rivers cleanly), `0` mouths (`23.5 KB raw / 15.3 KB gz`).
- `roads.ts`: **9,876 rows**, **1,376 km** (`182 KB raw / 118 KB gz`), `widths: "mapped"` (`100%` OSM widths + `BRIDGE=128` on Pass 1), `skipDeadEndService: true` (drops dead-end loading alleys & bluff stubs; omits unmapped `highway=track` dirt stubs), `418` level crossings.
- `towns.ts`: **77,956 houses**, **7,619 wings** (`918 KB raw / 454 KB gz`, `buildingTags: true`, `looks: [[0, "new_england"], [235000, "nec_metro"]]`).
- `rivers.ts`: 13 named rivers & creeks (West/Big Bureau Creek, Indian/Somonauk/Little Rock/Big Rock/Blackberry Creek, Fox River `68 m` split channel at Hurds Island, West/East Branch DuPage River, Salt Creek, Des Plaines River `40 m`, South Branch Chicago River).
- `scape.ts`: **2,580 cross-sections** (`262 KB raw / 75.7 KB gz`, `0` void cells, `0` cliff spikes).

## D. Station building, photo-backed signage, and dedicated Leg landmarks

- **Galesburg Amtrak Station** (`public/stations/galesburg.hero.glb`, `tools/asset-studio/blender/stations/galesburg.py`, `docs/landscape/stations/arch/galesburg.arch.json`):
  - **52.0 KB meshopt / 10.7 KB gz**, `3,692 tris`, `12 draw calls`, `23 sockets`, `0 embedded images`.
  - **100% material-audited against `bindHeroStationGlb` in `StationBuilder.ts`** (`asphalt_platform`, `safety_tactile`, `galesburg_concrete`, `galesburg_brick`, `galesburg_trim_stone`, `roof_slate`, `iron_dark`, `steel_brushed`, `glass_ribbed`, `window_glow`, `lamp_glow`, `sign_board` — **0 unmapped / Play-Doh materials**).
  - Passes `npm run check:station-heroes` (0 intruding triangles, flush furniture, plinth plunges `<= -1.0 m`, clears Track 1, Track 2, the `+15.8 m` museum spur, and preserves adjacent Galesburg Railroad Museum `kit.a[1]`).
  - Photo-backed Amtrak `Galesburg, IL` signage (`src/stations/stationSignage.ts`, `File:GalesburgStation3.JPG`), outward-facing gable nameplate + freestanding twin-post & under-canopy boards.
- **Dedicated Leg landmarks** (`src/generated/lines/galesburg-chicago-union/landmarks/*.glb`, `tools/asset-studio/blender/landmarks/galesburg_chicago_union_landmarks.py`):
  1. `big-bureau-creek-viaduct.glb` — **12.5 KB raw / 2.3 KB gz**, `780 tris`, `3 draws` (`pastM 89892`, 122 m multi-span steel deck plate-girder viaduct over Big Bureau Creek near Princeton).
  2. `fox-river-aurora-bridge.glb` — **9.9 KB raw / 2.4 KB gz**, `512 tris`, `3 draws` (`pastM 199894`, 80 m riveted CB&Q/BNSF Warren through-truss bridge with limestone river piers over the Fox River at Aurora).
  3. `des-plaines-river-bridge.glb` — **10.8 KB raw / 2.2 KB gz**, `612 tris`, `3 draws` (`pastM 242880`, 94 m multi-span steel plate-girder bridge over the Des Plaines River at Riverside/Lyons).

## E. Inspector & 2-minute departure/arrival audit

- `node tools/station-refs/suspects.mjs --line galesburg`: **206 suspects** across 261.1 km (`0` `thing-in-train`, `0` `land-over-rail`, `1` `street-in-water` across the entire 261 km corridor; reduced from `278 -> 231 -> 206` after adding US `underM`, outer-bridge abutment handoff, `skipDeadEndService`, and river width calibration).
- `node tools/station-refs/suspects.mjs galesburg`: **6 suspects** (`4` minor residential `bridge-end` over Cedar Fork 264–1139 m out, `2` real downtown Galesburg buildings `2720 m²` & `3804 m²` 350 m left; `0` `street-in-water`, `0` `house-in-water`, `0` `street-in-house`).
- **2-minute departure/arrival & `±1 km` landmark window inventory**:
  - Galesburg (`0–5 km`): `0` `thing-in-train`, `0` `land-over-rail`, `0` `street-cut-by-line`, `0` `street-gap`, `0` `street-ends-at-line`, `0` `street-in-water`, `0` `house-in-water`; 4 `bridge-as-bank` inside the 2 km kit (`km 0.43, 0.93, 1.11, 1.45` — verified via `08`/`09`: kit rail/road bridges) + 1 `street-too-steep` (`km 2.48` East Fremont St underpass approach, verified clean via `12`).
  - Big Bureau Creek `±1 km` (`88.9–90.9 km`): `0` `street-in-water`, `0` `house-in-water`, `0` `street-gap`, `0` `street-ends-at-line` (2 valley-wall `land-step` + 1 minor `0.2 m` `street-under-land` 107 m left).
  - Fox River Aurora `±1 km` (`198.9–200.9 km`): `0` `street-in-water` (North Ave Fox River bridge handed off cleanly to `BRIDGE=128`), `0` `street-gap`, `0` `street-ends-at-line`.
  - Des Plaines River `±1 km` (`241.9–243.9 km`): `0` `house-in-water`, `0` `street-in-water`, `0` `street-gap`, `0` `street-ends-at-line`.
  - Chicago approach (`255–261.1 km`): `0` `thing-in-train`, `0` `land-over-rail`, `0` `street-cut-by-line`, `0` `street-gap`, `0` `street-ends-at-line`, `0` `street-in-water`, `0` `house-in-water`; 2 `house-in-land` (`km 258.25, 258.44` beside Dan Ryan/Union Ave cut), 3 `street-under-land` (`km 255.96, 258.56` Dan Ryan ramp tolerance), 6 `street-too-steep` Pilsen underpass ramp approaches (verified visually via `20`–`24`).
- `node tools/station-refs/verifySegment.mjs --segment galesburg-chicago-union-s01`: **`0` defects, `0` missing data** (`voids: 0`, `cliff spikes: 0`, `lazy import ok: true`).
- WebGPU QA (`1280×800`, `kit.reveal = 1.0`, `0` console/page errors, `53.4–61.0 FPS` across 24 shots covering tri-light `13:00`/`18:36`/`21:18`, seated `WINDOW` + overviews, Galesburg departure/arrival 2 min, Chicago approach 2 min + handoff, and all 3 Leg landmarks).

## F. Verification

- `npm run typecheck`, `npm run test:areas` (`97/97` files, `432/432` tests), `npm run check:station-heroes`, `npm run check:packs`, `npm run check:budgets`, `npm run check:release`, `npm run check:heights -- --fetch`, `npm run docs:check`, `npm run check:skills`, `npx wrangler deploy --dry-run`: **ALL PASS**.
