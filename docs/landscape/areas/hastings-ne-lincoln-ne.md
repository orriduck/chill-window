# Hastings to Lincoln

Hastings, Nebraska lies **155,159 m** (`155.2 km`, `96.41 mi` vs `97.0 mi` official Amtrak California Zephyr timetable MP `652` → MP `555`, ratio `0.994`) west of [Lincoln](lincoln-ne-omaha.md) along the **Amtrak California Zephyr** (`Train 5/6`) / **BNSF Hastings Subdivision** (`EPSG:32614`).
In the global loop (`src/world/GlobalRailNetwork.ts`), station `145` (`hastings-ne`) precedes station `146` (`lincoln-ne`), so the surveyed line runs eastbound (`from: "hastings-ne", to: "lincoln-ne"`), launching **California Zephyr Westward Wave 2** (`hastings-ne` → `lincoln-ne` → `omaha` → `osceola` → `galesburg` → `chicago-union`) and opening the **26th** open station (`v2.4.26.0`) with continuous `setsOutTailFirst` consist orientation and `0.0000 m` height shift at `lincoln-ne`, `omaha`, `osceola`, `galesburg`, `chicago-union`, or any downstream station.

Departing Hastings' historic 1902 Thomas Rogers Kimball Spanish Colonial Revival Burlington Station (`587.4 m`, 501 W 1st St, NRHP 1978) eastbound (`86.9°`), the BNSF Hastings Subdivision runs parallel to **US-6** and **US-34** across the flat Adams, Clay, Fillmore, and Saline County Great Plains through Harvard, Saronville, Sutton (**School Creek** at `44.33 km`), Grafton, Fairmont (`US-81` overpass at `68.51 km`), Exeter, Friend (**South Fork Johnson Creek** at `88.54 km`), Dorchester (under the skewed **US-6** column-bent overpass at `105.64 km`), and **Crete** across the **Big Blue River** on the 120 m **1901 CB&Q Big Blue River Bridge** (`121.66–121.77 km`). Curving northeast up the **Haines Branch Salt Creek** valley past Denton (`130–145 km`, crossing **Cheese Creek** and **Holmes Creek**), the line descends under **US-77 / Homestead Expressway** (`151.74 km`), crosses **Salt Creek** on the 98 m **1908 CB&Q Salt Creek Bridge** (`153.08–153.17 km`) on South Lincoln's approach, and curves north into Lincoln's West Haymarket Amtrak station (`350.7 m`). No Platte River crossing occurs on this segment (the Platte River and I-80 lie farther north).

## A. Inputs, references, and distance

- **Map & terrain**: [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0, Geofabrik `us_nebraska.osm.pbf` clipped to corridor bbox `-98.498,40.504,-96.604,40.896`) and AWS Terrain Tiles (`terrarium`, relative relief only; full scape audit confirms **`voidCells === 0`**, **`cliffSpikes === 0`**, max rail grade `7 ‰`).
- **Real-world & Wikimedia / photo references** (`docs/landscape/stations/refs/hastings-ne.json`):
  - Wikimedia Commons `Category:Burlington Station (Hastings, Nebraska)` (12 photos, public domain by Ammodramus & CC BY 2.0): `File:Burlington_Station_(Hastings,_Nebraska)_from_SW_1.JPG` (trackside SW view of two-story hipped Spanish Colonial Revival central block with grey-taupe stucco upper story, deep chocolate-brown Spanish barrel-tile roofs, flanking wings, wrought-iron garden fence, covered breezeway, and gabled Y-braced platform canopy with `HASTINGS` gable sign), `File:Hastings_Amtrak_station.jpg` (dusk platform view with Y-braced posts, under-eave warm lanterns, brick edge strip, and `HASTINGS` gable board), `File:Burlington_Station_(Hastings,_Nebraska)_from_N.JPG` (north facade with central projecting gabled clock pediment, round clock, carved corbels, framed upper sash window, chimney, paired clerestory windows, and bracketed veranda colonnade).
  - Bridge & route references: 1901 CB&Q Big Blue River multi-span riveted deck plate-girder bridge at Crete (`~380 ft` / `118 m`), 1908 CB&Q Morava Construction Co. riveted through plate-girder Salt Creek bridge at South Lincoln (`94 m`), School Creek plate-girder bridge near Sutton (`51 m`), and Amtrak California Zephyr (`Train 5/6`) timetable (`MP 652` Hastings → `MP 555` Lincoln = `97.0 mi`).
  - Street-level & video references (`docs/landscape/stations/refs/hastings-ne.json`): 6 YouTube refs, 1 KartaView, 5-photo color palette (`docs/landscape/stations/palettes/hastings-ne.json`).
- **Traced profile**: [line settings](../../../tools/station-refs/lines/hastings-ne-lincoln-ne.json) + `openline.py` in UTM 14N (`EPSG:32614`): **155,159 m** (`155.2 km`, rail length ratio `0.994` vs timetable), max grade `7 ‰`, stop `587.4 m`, ground vs rail p95 `0.4 m`, `kitEndCoverM: 800`.
- **Lazy loading**: `profile.ts`, `scape.ts`, `crossings.ts`, `rivers.ts`, `towns.ts`, `roads.ts`, and `landmarks.ts` are all strictly lazy-loaded (`src/generated/lines/index.ts`, zero static imports).

## B. Ground and railway

- **Hastings station frame (`osm --rederive` + BNSF `LINE_VIA`)**: `40.5838217, −98.3876133` (snapped onto through mainline `way/1050713600`), **`travelBearingDeg: 86.9°`** (`stop track under the platform`, matching BNSF Hastings Sub departure heading `Δ0.1°`; `inbound` settled `0.7 m` / p90 `0.3 m`, `outbound` settled `0.3 m` / p90 `0.1 m` within 9.6 km; `platformSideInGame: "left"` / `+1` matching real North-side platform & 1902 Burlington depot; guarded by `usStationAuditGuards.test.ts` `< 45°`).
- **Elevation continuity**: `startLiftM: 581.7372` hands off seamlessly into `lincoln-ne` (`355.9473` game level, `0.0000 m` shift to `lincoln-ne`, `omaha`, `osceola`, `galesburg`, `chicago-union`, or any downstream leg). `npm run check:heights -- --fetch`: `hastings-ne – lincoln-ne` **`ok`** (`middle error 0.8 m`, `worst 8.3 m`).
- `public/stations/hastings-ne.terrain.json`: `n = 121`, `cellM = 150`, `minM = −30`, `maxM = +24`, `voidsFixed = 0`.
- `public/stations/hastings-ne.json`: `126 KB` (`a = 132`, `b = 574`, `c = 83`, `d = 2`, `e = 173`, `roads = 706`, `canopies = 0`).
- `docs/landscape/stations/streets/hastings-ne.json`: `86 KB` (`659` ways, `1,219` junctions, `33` signals, `2` crossings).

## C. Roads, crossings, buildings, and water

- `crossings.ts`: Pass-1 `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`, `trimLevelBridges: true`, `columnBents: [[105500, 105790]]` (open column bents under the skewed US-6 overpass near Dorchester, removing `support-too-big`), US `underM: { street: 4.8, lane: 4.2, path: 3.0, water: 3.5 }`, 131 crossings, 0 tunnel mouths, 1 `wideSpan` (`Salt Creek` `153079..153173 m`).
- `roads.ts`: `widths: "mapped"` (`BRIDGE=128: 55/1526` on Pass 1), `skipDriveways: true`, `skipDeadEndService: true`, `150` level crossings, `0` loose ends.
- `towns.ts`: **1,395 houses**, **162 wings** (`21.3 KB raw / 10.9 KB gz`, `buildingTags: true`, `looks: [[0, "plains_town"]]`), wired into `src/world/stations/usHouseLegs.json` for residential lot dressing (`usYards.test.ts` parity).
- `rivers.ts`: 7 calibrated Great Plains waterways (`School Creek` `10 m`, `South Fork Johnson Creek` `10 m`, `Big Blue River` `42 m`, `Haines Branch Salt Creek` `14 m`, `Cheese Creek` `10 m`, `Holmes Creek` `10 m`, `Salt Creek` `28 m`) — **`0` `house-in-water`, `0` `street-in-water`**.
- `scape.ts`: **1,520 cross-sections** (`158.5 KB raw / 35.2 KB gz`, `0` void cells, `0` cliff spikes).

## D. Station building, photo-backed signage, and dedicated Leg landmarks

- **Hastings Burlington Station** (`public/stations/hastings-ne.hero.glb`, `tools/asset-studio/blender/stations/hastings_ne.py`, `docs/landscape/stations/arch/hastings-ne.arch.json`):
  - **98.0 KB meshopt / 14.2 KB gz**, `8,732 tris`, `12 draw calls`, `23 sockets`, `0 embedded images`.
  - **100% material-audited against `bindHeroStationGlb` in `StationBuilder.ts`** (`asphalt_platform`, `safety_tactile`, `hastings_concrete`, `hastings_brick`, `hastings_stone`, `sandstone_warm`, `roof_slate`, `iron_dark`, `window_glow`, `lamp_glow`, `clock_face`, `sign_board` — **12/12 bound, 0 Play-Doh fallback**).
  - Passes `npm run check:station-heroes` (0 intruding triangles across Track 1 & Track 2, flush platform furniture within `[-20 mm, +5 mm]`, foundation plinth plunges `-2.4 m <= -1.0 m`).
  - Photo-backed Amtrak `Hastings, NE` signage (`src/stations/stationSignage.ts`, `File:Burlington_Station_(Hastings,_Nebraska)_from_SW_1.JPG`), `HASTINGS` canopy gable boards & twin-post platform signs.
- **Dedicated Leg landmarks** (`src/generated/lines/hastings-ne-lincoln-ne/landmarks/*.glb`, `tools/asset-studio/blender/landmarks/hastings_ne_lincoln_ne_landmarks.py`):
  1. `school-creek-sutton-bridge.glb` — **12.9 KB raw / 3.3 KB gz**, `924 tris`, `3 draws` (`pastM 44329`, 56 m weathering-steel deck plate-girder bridge over School Creek near Sutton).
  2. `big-blue-river-crete-bridge.glb` — **18.7 KB raw / 3.7 KB gz**, `1,644 tris`, `3 draws` (`pastM 121714`, 120 m historic 1901 CB&Q multi-span riveted deck plate-girder viaduct over the Big Blue River at Crete).
  3. `salt-creek-lincoln-bridge.glb` — **17.2 KB raw / 3.6 KB gz**, `1,204 tris`, `3 draws` (`pastM 153126`, 98 m historic 1908 CB&Q Morava riveted through plate-girder bridge over Salt Creek on South Lincoln's approach).

## E. Pass-1 v3 Gate, Finder (`runLeg.mjs`), and WebGPU QA

- `node tools/station-refs/verifyPass1.mjs --leg hastings-ne-lincoln-ne --strict`: **0 failures** (`Pre-bake config` PASS, `Hero GLB materials` PASS `hastings-ne 12/12` + `lincoln-ne 12/12`, `Station bearings` PASS `hastings-ne:86.9° Δ0.1°` / `lincoln-ne:0° Δ3.2°`, `Urban tunnel cover` PASS, `Terrain voids/grade` PASS `voidCells=0 cliffSpikes=0 maxGrade=7‰`, `Lazy line imports` PASS `0 static / 7 lazy`).
- `node tools/station-refs/verifyPass1.mjs --station hastings-ne --strict`: **PASS** (`0` failures, `0` warnings).
- `node tools/station-refs/runLeg.mjs hastings-ne-lincoln-ne`: **`0` P0, `0` high-severity suspects across all 7 windows**, `89` total suspects across `155.16 km` (`0.57`/km; `0` `thing-in-train`, `0` `land-over-rail`, `0` `street-in-water`, `0` `house-in-water`, `0` `support-too-big`).
- **WebGPU QA** (`/tmp/zephyr-w2-hastings/`, `1280×800`, `kit.reveal >= 0.99`, `0` console/page errors): Hastings Burlington Station exterior & signage close-up, moving seated `WINDOW` view departing Hastings, Big Blue River Crete Bridge (`km 121.7`), and Salt Creek Lincoln Bridge (`km 153.1`).
