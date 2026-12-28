# Brunswick to Waterville

Waterville, Maine lies **84,874 m** (`84.9 km`, `52.74 mi` rail vs `76.0 km` geodesic) northeast of Brunswick along the historic **Maine Central Railroad Lower Road** & **East Augusta Industrial Track / Waterville Subdivision** (`EPSG:32619`), continuing the **Amtrak Downeaster** Maine corridor north from Boston South, Portland, Freeport, and Brunswick toward the US–Canada border (`Issue #611`, Track B Leg 1, opening the **27th** open station at `v2.4.27.0`).

Departing Brunswick across **US 1** (`1.33 km`), the line crosses the **Androscoggin River** between Brunswick and Topsham on the 280 m **Androscoggin River Rail Bridge** (`1.62–1.90 km`), passes beneath **Route 196 / Brunswick-Topsham Bypass** (`2.69 km`), crosses the tidal **Cathance River** at Bowdoinham (`12.56–13.00 km`) and **Abagadasset River** (`17.98 km`), runs up the Kennebec River valley past Richmond, Dresden, and Gardiner across **Cobbosseecontee Stream** (`42.95–43.24 km`) and beneath **US 201 / Bridge Street** (`43.53 km`), hugs the granite river bluff through Hallowell (`48.61–50.47 km`), passes beneath **Memorial Bridge** (`53.29 km`) and Water Street (`54.08 km`) into Augusta, crosses the **Kennebec River** on the 404 m **Augusta Kennebec River Rail Bridge** (`54.04–54.44 km`) beneath **US 201 / US 202** (`56.11 km`), runs up the east bank through Vassalboro and Winslow beneath **Carter Memorial Drive** (`80.57 km`), crosses the **Sebasticook River** (`82.16–82.25 km`) and recrosses the **Kennebec River** on the 196 m **Ticonic Kennebec River Rail Bridge** (`83.33–83.52 km`), and arrives at Waterville's red-brick Maine Central station on College Avenue (`35.3 m`).

## A. Inputs, references, and distance

- **Map & terrain**: [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0, Geofabrik `us_maine.osm.pbf`) and AWS Terrain Tiles (`terrarium`, relative relief only; full scape audit confirms **`voidCells === 0`**, **`cliffSpikes === 0`**, max rail grade `9.7 ‰`).
- **Real-world & photo references** (`docs/landscape/stations/refs/waterville-me.json`):
  - Historic **Maine Central Railroad Waterville Station** (College Avenue, Waterville, ME — classic northern New England red-brick depot with slate-hipped roof, stone sills/stringcourses, arched passenger bays, and covered Downeaster boarding canopy on the `+X` left platform side).
  - Kennebec Valley bridge references: **Androscoggin River Rail Bridge** (Brunswick–Topsham, 280 m steel truss & plate-girder crossing), **Augusta Maine Central Railroad Bridge** (404 m multi-span steel truss & girder crossing over the Kennebec River), **Sebasticook River Rail Bridge** (Winslow, 84 m steel girder span), and **Ticonic Railroad Bridge** (Winslow–Waterville, 196 m steel truss over the Kennebec River).
  - Palette grounded in 11 real station/corridor photos (`docs/landscape/stations/palettes/waterville-me.json`).
- **Traced profile**: [line settings](../../../tools/station-refs/lines/brunswick-waterville-me.json) + `openline.py` in UTM 19N (`EPSG:32619`): **84,874 m** (`84.9 km`), max grade `9.7 ‰`, `kitEndCoverM: 800`.
- **Lazy loading**: `profile.ts`, `bends.ts`, `scape.ts`, `crossings.ts`, `rivers.ts`, `towns.ts`, `roads.ts`, and `landmarks.ts` are all strictly lazy-loaded (`src/generated/lines/index.ts`, zero static imports).

## B. Ground, railway, and Brunswick branch↔mainline handoff

- **Brunswick branch↔mainline handoff** (`src/stations/PortlandMotion.ts`, `src/world/boston/ProvidenceApproach.ts`, `src/world/WorldSpline.ts`):
  - `PortlandMotion.serves(s)` reads `OPEN_SECTIONS[1]` dynamically so future Track A & Track B stations never collide on `PortlandMotion.ts`.
  - Symmetric branch↔mainline handoff at `brunswick` mirrors `boston-south`: arriving northbound from Freeport transfers onto the global mainline at `BRUNSWICK_S` (`startLiftM: 14.1504` matches branch elevation `25.5504 m` to `< 0.1 mm`), with `registerBrunswickApproach` lazily matching branch curvature across the consist (`0` bytes in Initial JS) and `WorldSpline.follow()` aligning pre/post-handoff poses with zero jumps in both directions (`seamlessRide.test.ts` + `portlandMotion.test.ts` pass).
  - `src/store/trainStore.ts` saved-ride snap band `(PORTLAND_S, BRUNSWICK_S)` verified not to clobber rides north of Brunswick.
- **Waterville station frame (`osm --rederive` + `LINE_VIA`)**: `44.561128, −69.625914` (Maine Central College Ave site on the active Waterville Subdivision mainline), **`travelBearingDeg: 24.1°`** (`Δ10.4°` vs traced corridor), `platformSideInGame: "left"` (`+1`).
- **Elevation continuity**: `npm run check:heights -- --fetch`: `brunswick – waterville-me` **`ok`** (`middle error 2.7 m`, `worst 19.5 m`).
- `public/stations/waterville-me.terrain.json`: `39.2 KB`, `n = 121`, `cellM = 150`, `minM = −29`, `maxM = +126`, `voidsFixed = 0`.
- `public/stations/waterville-me.json`: `159.0 KB` (`a = 34`, `b = 498`, `c = 45`, `d = 8`, `e = 248`, `roads = 1,020`).
- `docs/landscape/stations/streets/waterville-me.json`: `109.5 KB`.

## C. Roads, crossings, buildings, and water

- `crossings.ts`: Pass-1 `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`, US `underM: { street: 4.8, lane: 4.2, path: 3.0, water: 3.5 }`, **74 crossings** (`5.8 KB raw / 4.0 KB gz`), `overAt: [[2640, 2700]]` for Route 196 overpass, `inferredLevelRanges: [[2000, 53550], [54500, 82740]]` for paved public roads across the disused Lower Road, `columnBents: [[2600, 2750], [48550, 48750]]`, 4 `wideSpans` (`Androscoggin River`, `Augusta Kennebec River`, `Ticonic Kennebec River`).
- `roads.ts`: **2,011 rows** (`37.7 KB raw / 25.6 KB gz`), `widths: "mapped"` (`BRIDGE=128: 29/2011`), `dividedWidths` on `Brunswick-Topsham Bypass` & `Route 196`, `skipDriveways: true`, `skipDeadEndService: true`.
- `towns.ts`: **1,816 houses**, **512 wings** (`27.0 KB raw / 16.2 KB gz`, `buildingTags: true`, `looks: [[0, "new_england"]]`, `usHouseLegs.json` enabled).
- `rivers.ts`: 8 calibrated rivers & streams (`Androscoggin River` `120 m`, `Cathance River` `10 m`, `Abagadasset River` `16 m`, `Cobbosseecontee Stream` `14 m`, `Bond Brook` `12 m`, `Kennebec River` `65 m`, `Sebasticook River` `26 m`, `Goff Brook` `10 m`) + tidal Kennebec lake sheet (`overStopM: -19.75`, `fromM: 2200`, `toM: 53400`) — **`0` `street-in-water`, `0` `house-in-water`**.
- `scape.ts`: **831 cross-sections** (`86.8 KB raw / 29.6 KB gz`, `0` void cells, `0` cliff spikes).

## D. Station building, photo-backed signage, and dedicated Leg landmarks

- **Waterville Maine Central Station** (`public/stations/waterville-me.hero.glb`, `tools/asset-studio/blender/stations/waterville_me.py`, `docs/landscape/stations/arch/waterville-me.arch.json`):
  - **55.4 KB meshopt / 9.7 KB gz**, `3,590 tris`, `12 draw calls`, `23 sockets`, `0 embedded images`.
  - **12/12 materials bound** in `StationBuilder.ts` (`0` unmapped materials); passes `npm run check:station-heroes` (`0` intruding triangles, flush furniture, plinth `-2.4 m`).
  - Amtrak Downeaster signage (`src/stations/stationSignage.ts` + `StationDwellCraft.ts` Downeaster dwell profile).
- **Dedicated Leg landmarks & 2K UASTC KTX2 PBR library** (`src/generated/lines/brunswick-waterville-me/landmarks/`, `tools/asset-studio/blender/landmarks/brunswick_waterville_me_landmarks.py`, `tools/asset-studio/build-brunswick-waterville-textures.py`):
  - **14 sculpted Blender 5.3 + Meshopt GLBs** (`462.7 KB raw / 126.8 KB gz`, `0` embedded images, metric box-projected UVs):
    1. `cabot-mill-brunswick.glb` (`pastM: 1520`, `lateralM: 48`, Cabot Mill brick textile complex)
    2. `androscoggin-river-brunswick-bridge.glb` (`pastM: 1759`, 280 m steel truss & plate-girder crossing)
    3. `bowdoinham-cathance-wharf.glb` (`pastM: 12780`, `lateralM: -36`, Cathance River timber freight shed & granite wharf)
    4. `rural-maine-barn-farmstead.glb` (`pastM: 28400`, `lateralM: 46`, connected New England red barn, clapboard farmhouse & silo)
    5. `gardiner-cobbossee-paper-mill.glb` (`pastM: 43380`, `lateralM: -46`, Gardiner "Paper City" brick mill & tapered smokestack)
    6. `hallowell-granite-wharf-block.glb` (`pastM: 49650`, `lateralM: -38`, Hallowell dressed-granite commercial row)
    7. `edwards-mill-augusta.glb` (`pastM: 53820`, `lateralM: -52`, Edwards Manufacturing brick cotton mill & twin stair towers)
    8. `augusta-kennebec-rail-bridge.glb` (`pastM: 54241`, 404 m multi-span steel truss & girder bridge over Kennebec River)
    9. `kennebec-arsenal-augusta.glb` (`pastM: 54680`, `lateralM: 54`, 1828 NHL Kennebec Arsenal Hallowell granite storehouse)
    10. `sebasticook-river-winslow-bridge.glb` (`pastM: 82205`, 84 m riveted through plate-girder bridge)
    11. `winslow-paper-mill-complex.glb` (`pastM: 82460`, `lateralM: 52`, Winslow paper mill complex & twin smokestacks)
    12. `ticonic-kennebec-waterville-bridge.glb` (`pastM: 83425`, 196 m multi-span steel truss bridge into Waterville)
    13. `two-cent-footbridge-waterville.glb` (`pastM: 83680`, `lateralM: -54`, 1901 Two Cent wire-cable suspension footbridge tribute)
    14. `maine-central-freight-house-waterville.glb` (`pastM: 84050`, `lateralM: -38`, Waterville MEC brick freight house, cobblestone apron & water tank)
  - **13 Midcoast & Kennebec Valley `2048×2048` UASTC KTX2 PBR material families (`39` maps, `53.52 MiB` raw, `0` corrupt headers)**: `kennebec_mill_brick`, `hallowell_granite_ashlar`, `maine_bridge_steel`, `new_england_clapboard`, `red_barn_siding`, `kennebec_slate_roof`, `mill_timber_plank`, `standing_seam_copper_tin`, `kennebec_granite_bluff`, `cobblestone_yard_apron`, `kennebec_weathered_concrete`, `maine_fieldstone_wall`, `railroad_creosote_timber`.
  - Total `landmarks/` payload: **`53.97 MiB`** across `53` files (`45.0%` of the `120 MiB` leg cap; strictly lazy-loaded per leg via Vite `?url` imports, `0` bytes added to Shared boot or Initial JS).
- **Real-world historical & visual references**:
  - Cabot Mill / Fort Andross, Brunswick: <https://en.wikipedia.org/wiki/Fort_Andross>
  - Kennebec Arsenal (NHL), Augusta: <https://en.wikipedia.org/wiki/Kennebec_Arsenal>
  - Two Cent Bridge (1901), Waterville–Winslow: <https://en.wikipedia.org/wiki/Two_Cent_Bridge> · <https://historicbridges.org/>
  - Waterville–Winslow (Ticonic) Railroad Bridge: <https://historicbridges.org/>
  - Pejepscot History Center (Brunswick/Topsham mills): <https://pejepscothistorical.org/>
  - Waterville Historical Society (railroad arrival 1849): <https://www.watervillehistoricalsociety.org/>

## E. Pass-1 Gate (`verifyPass1.mjs --strict` & `runLeg.mjs`)

- `node tools/station-refs/verifyPass1.mjs --station waterville-me --strict`: **PASS** (`0` failures, `0` warnings).
- `node tools/station-refs/verifyPass1.mjs --leg brunswick-waterville-me --strict`: **0 failures** (`Pre-bake config` PASS, `Urban tunnel cover` PASS, `Terrain voids/grade` PASS `voidCells=0 cliffSpikes=0 maxGrade=9.7‰`, `Lazy line imports` PASS `0 static / 8 lazy`).
- `node tools/station-refs/runLeg.mjs brunswick-waterville-me --jobs 1 --base origin/main`: **`0` P0** (cleared Memorial Bridge `km 53.30` `119%` `street-too-steep` P0 via `continuousDecks: [2692, 43541, 48629, 50332, 53300, 56114, 56122, 80559]`), **`49` P1** (down from `52` — cleared both `highway-uneven` P1s and Hallowell `km 50.20` `117%` `street-too-steep` via `approachGrades` on `50332`), **`0` worsened**.

## F. Verification

- `npm run typecheck`, `npm run check:station-heroes`, `npm run test:ci -- --maxWorkers=1`, `portlandMotion.test.ts`, `usYards.test.ts`, `npm run build && npm run check:budgets`, `npm run docs:check`, `npm run check:release` (`2.4.27.0`), and 1280×800 WebGPU visual QA (Waterville station hero, moving seated `WINDOW`, Kennebec River bridge).
