# Jackman to Saint-Georges (First Live US–Canada Border Crossing)

Saint-Georges, Québec lies **71,123 m** (`71.12 km`) north-northwest of Jackman, Maine across the **Boundary Mountains Tunnel (`5.20–17.345 km`)**, through the **Armstrong–Jackman Maine–Québec International Border Crossing (`borderLocalS = 25,675 m`, `us-ca-maine-quebec`, `forest-slash`)**, down the **Route 173 / Rivière du Loup Valley** past Saint-Théophile and Saint-Côme-Linière, and across the **260 m Chaudière River Steel Warren Through-Truss Bridge (`68.83 km`)** into **Gare de Saint-Georges** (`Issue #611`, Track B Leg 3, opening the **31st** open station and **first live Canadian station** at `v2.4.31.0`).

Departing Jackman (`369.4 m`) along the active **Moosehead Subdivision** (`0–2.30 km`), the train crosses the **Moose River** (`2.30 km`, `jackman-moose-river-bridge`), enters the **12.145 km Boundary Mountains Tunnel** (`5.20–17.345 km`, `boundary-mountains-south-portal` & `boundary-mountains-north-portal`), exits through the **120 m Sandy Bay Mountain Snow Shed** (`17.76 km`, `sandy-bay-snow-shed`), passes the **US CBP Jackman Port of Entry** (`25.22 km`, `us-cbp-jackman-customs-post`), decelerates smoothly into the **`42.2–45.2 km/h` neutral-section coast** across **The Slash** and twin **IBC granite & cast-iron obelisks** at **`25,675 m`** (`countryAtS` snaps strictly `USA -> Canada`, cabin emergency dimming, VCB breaker clunk, US→CA `km/60` signage transition), passes the **CBSA / ASFC Armstrong–Beauce Customs Station** (`26.13 km`, `cbsa-armstrong-customs-station`), descends past **Saint-Théophile** (`34.50 km`, `saint-theophile-spruce-mill`), **Beauce maple sugarbush country** (`43.20 km`, `beauce-sugar-shack-and-barn`), **Saint-Côme-Linière** (`54.80 km`, `saint-come-timber-depot`), crosses **Rivière du Loup** (`62.71 km`, `riviere-du-loup-liniere-bridge`), spans the wide **Rivière Chaudière** (`68.83 km`, `saint-georges-chaudiere-bridge`), passes the historic **Beauce red-brick riverside textile mill** (`69.55 km`, `beauce-brick-textile-mill`), and docks at **Gare de Saint-Georges** (`71.123 km`, `191.6 m`).

## A. Inputs, references, and distance

- **Map & terrain**: [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0, Geofabrik `us_maine.osm.pbf` + `quebec.osm.pbf`), **Overture Maps `buildings` (`2026-12-16.0`, ODbL 1.0)** backfill on both `saint-georges-qc` station rings (`552 / 4,565 / 5,161` buildings across Rings A/B/C) and open-line `towns.ts` (`625` houses / `124` wings), and AWS Terrain Tiles (`terrarium`, relative relief only; `voidCells === 0`, open-air median DEM error `3.03 m`).
- **Real-world & photo references** (`docs/landscape/stations/refs/saint-georges-qc.json`):
  - **Saint-Georges, Québec** (`46.109120, −70.667860`, west-bank Chaudière River terrace, `191.5 m` elev = `21.7 m` above Chaudière River `169.8 m`, `travelBearingDeg = 356.7°`) — châteauesque Beauce brick-and-greystone Gare de Saint-Georges depot with octagonal corner turret, steep snow-shedding slate roof, gable clock dormer, VIA Rail Canada heritage canopy on Platform 0 (`+X` left side, odd station #169), and bilingual `VIA Rail Canada` signage (`File:Saint-George-de-Beauce_centre-ville_en_2022.jpg`, `File:Centre_CulturelMarie-Fitzbach.jpg`, `File:Vue_générale_de_Saint-Georges_Beauce_1910.jpg`, `File:RuisseauArdoise.jpg`).
- **PR #683 `segments[]` & Border Crossing v1 (PR #680/#684/#686)**:
  - Surveyed `TUNNELS: [[5200, 17345]]` matches `GlobalRailNetwork.ts` `segments[]` (`tunnel 20% + rail 80%`).
  - **First live test of Border Crossing v1**: `us-ca-maine-quebec` at `borderLocalS = 25,675 m` (`borderS = 36,216,756 m`), `style: 'forest-slash'`, `countryAtS(s)` strictly `USA` before `borderS` and `Canada` at/after `borderS`, `42.2–45.2 km/h` neutral-section coast (`tractionEffort === 0` across `±120 m`), cabin emergency dimming (`powerFactor = 0`), **The Slash** (`±11 m` cleared vista at `0.14 rad`, `±320 m`), twin IBC obelisks + 10 ridge repeaters + 3×2 overhead neutral-section insulators, US→CA `km/60` trackside signs, and `0` draw calls off-border.
  - **NOT added to `usHouseLegs.json`** (Canadian endpoint!).
- **Lazy loading**: `profile.ts`, `bends.ts`, `scape.ts`, `crossings.ts`, `rivers.ts`, `towns.ts`, `roads.ts`, and `landmarks.ts` (all 12 landmark GLBs + 24 2K KTX2 PBR maps via `?url` imports) are strictly lazy-loaded (`src/generated/lines/index.ts`, **0** static imports, **0 B** added to Shared boot or Initial JS).

## B. Ground, railway, and station frame

- **Saint-Georges station frame (`overrides.json`)**: `46.109120, −70.667860`, **`travelBearingDeg: 356.7°`** (`Δ2.2°` vs traced corridor), `platformSideInGame: 1` (`+X` left/town side, with Track 2 and open Chaudière River views on `-X` right side).
- **Elevation continuity**: `npm run check:heights`: `jackman-me – saint-georges-qc` **`ok`** (`middle error 14.0 m`, `28/28 ok`).
- `public/stations/saint-georges-qc.terrain.json`: `n=121, cellM=150, voidsFixed=0, minM=-34, maxM=190`.

## C. Roads, crossings, buildings, and water

- `crossings.ts`: Pass-1 `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`, `trimLevelBridges: true`, `22 crossings` (`1.8 KB raw / 1.3 KB gz`), including `Rivière du Loup` (`62,707 m`, `-4.0 m`) and `Rivière Chaudière` (`68,832 m`, `-16.9 m`).
- `roads.ts`: `widths: "mapped"`, `skipDriveways: true`, `skipDeadEndService: true`, `BRIDGE=128` flagged, `426 rows` (`71 km`, `0` loose ends; border clearing `[25150, 26200, -140, 140]` kept clean of stub highway fragments).
- `towns.ts` & `rivers.ts`: `buildingTags: true` + Overture Maps backfill (`625` houses, `124` wings), 9 calibrated Maine/Québec rivers (`Rivière Chaudière` `95 m`, `Rivière du Loup` `36 m`, `Moose River` `28 m`, `Rivière Famine` `26 m`, `Rivière Pozer` `18 m`, etc.).
- `scape.ts`: `stepM: 100`, `fromM: 250`, `toM: 70000`, `voidCells = 0`; 3 river valley carves (`2,300 m` Moose River, `62,710 m` Rivière du Loup, `68,830 m` Rivière Chaudière).

### Street and bridge refinement

Main Street crosses the railway at [the mapped US 201 level crossing](https://www.openstreetmap.org/#map=19/45.6233818/-70.2517034). The estimated line projects that road intersection about 64 m from the tagged node. The deck instead joins the two existing approaches around 452 m past the stop. The road segment from (386.1, 230.4) to (454.6, 29.8) metres in the station frame was projected with `makePlacer.track` onto the curved departure spline. Generation requires the tagged node on the named road. The Moose River inspection walk and its handrail brackets sit on the outer girders.

Saint-Georges has 19 mapped parking areas and two footways. The entrance terrace, benches and planting are modelled details. The turret panes follow the eight wall planes, and brackets support the eave guards. The approach uses relative open-line relief between 63.20 and 68.26 km with a blended edge. The OSM water outlines and the rail profile remain unchanged. The border road gap near 25.93 km and steep banks along the Chaudière near 68.72–68.97 km still need review against local elevation data.

## D. Station hero, VIA Rail bilingual signage, and ~40% Leg-class asset library

- **Gare de Saint-Georges Hero** (`public/stations/saint-georges-qc.hero.glb`, `tools/asset-studio/blender/stations/saint_georges_qc.py`, `docs/landscape/stations/arch/saint-georges-qc.arch.json`):
  - **55.5 KB meshopt / 11.0 KB gz**, `3,746 tris`, `12 draw calls`, `23 sockets`, `0 embedded images`.
  - **12/12 materials bound** in `StationBuilder.ts`; passes `npm run check:station-heroes` (`0` intruding triangles, flush furniture, plinth plunge `-2.4 m`).
  - Authentic `via-rail-canada` charcoal-black & VIA gold bilingual station signage (`src/stations/stationSignage.ts`, `verified: 'photo'`) + VIA Rail Canada bilingual departures PID (`src/stations/StationDwellCraft.ts`, `Départs / Departures · VIA Rail`, `Voie 1`).
- **Station pack & budgets**:
  - `saint-georges-qc` station pack: **`786 KB` raw / `359 KB` gzip** (`<= 8 MB / 3 MB`).
  - `jackman-me-saint-georges-qc` Leg-class asset footprint: **`45.21 MB / 120.00 MB` = `37.68%`** (`12` Blender 5.3 + Meshopt GLBs + `24` 2048² UASTC KTX2 PBR maps).
  - **Shared boot**: strictly flat **`11.46 MB / 20.00 MB`** (`64` GLBs / `66` KTX2, `0 B` delta); **Initial JS**: **`1.71 MB` raw / `501.8 KB` gzip** (`<= 550.0 KB` gz).
- **Lazy per-leg 2K UASTC KTX2 PBR texture library** (`tools/asset-studio/build-saint-georges-leg-textures.py` -> `src/generated/lines/jackman-me-saint-georges-qc/landmarks/*.ktx2`, **24 files / 43.90 MiB**, 8 Maine–Québec / Beauce material families × albedo/normal/roughness): `quebec_greystone_ashlar`, `chaudiere_riveted_steel`, `beauce_cedar_clapboard`, `quebec_red_kiln_brick`, `standing_seam_tin_roof`, `snow_dusted_spruce_logs`, `border_granite_outcrop`, `customs_concrete_panel`.
- **12 Dedicated Blender 5.3 + Meshopt Leg Landmarks** (`tools/asset-studio/blender/landmarks/jackman_me_saint_georges_qc_landmarks.py`):
  1. `jackman-moose-river-bridge.glb` (`pastM: 2300`, 140 m steel plate-girder bridge over Moose River)
  2. `boundary-mountains-south-portal.glb` (`pastM: 5200`, dressed granite mountain tunnel portal & crags)
  3. `boundary-mountains-north-portal.glb` (`pastM: 17345`, north tunnel portal emerging into Sandy Bay highlands)
  4. `sandy-bay-snow-shed.glb` (`pastM: 17760`, 120 m cedar-and-tin mountain avalanche snow shed)
  5. `us-cbp-jackman-customs-post.glb` (`pastM: 25220`, US CBP Jackman Port of Entry pavilion & inspection canopy)
  6. `cbsa-armstrong-customs-station.glb` (`pastM: 26130`, CBSA / ASFC Armstrong–Beauce Canadian border inspection station)
  7. `saint-theophile-spruce-mill.glb` (`pastM: 34500`, Beauce highland sawmill, sawdust cyclone & snow-dusted spruce ricks)
  8. `beauce-sugar-shack-and-barn.glb` (`pastM: 43200`, traditional Québec *cabane à sucre* & Beauce tin-roof barn)
  9. `saint-come-timber-depot.glb` (`pastM: 54800`, Beauce timber reload yard, cedar freight shed & overhead gantry)
  10. `riviere-du-loup-liniere-bridge.glb` (`pastM: 62710`, 180 m steel Warren through-truss & greystone pier bridge over Rivière du Loup)
  11. `saint-georges-chaudiere-bridge.glb` (`pastM: 68830`, 260 m monumental Chaudière River steel Warren through-truss & *brise-glace* greystone pier bridge)
  12. `beauce-brick-textile-mill.glb` (`pastM: 69550`, historic 19th-century Saint-Georges red kiln-brick riverside mill & smokestack)

## E. Pass-1 Gate (`verifyPass1.mjs --strict`, `runLeg.mjs`, & Live WebGPU Border Verification)

- `node tools/station-refs/verifyPass1.mjs --leg jackman-me-saint-georges-qc --station saint-georges-qc --strict`: **0 failures** (`Pre-bake config` PASS, `Hero GLB materials` PASS `12/12` + `11/11`, `Urban tunnel cover` PASS, `Lazy line imports` PASS `0 static / 8 lazy`).
- `node tools/station-refs/runLeg.mjs jackman-me-saint-georges-qc --jobs 1`: **`0` P0**, `51` P1, `71` P2 (`0` `thing-in-train`, `0` `land-over-rail`, `0` `street-in-water`, `0` `house-in-water`, `0` `house-in-air`, `0` Departure suspects).
- **Live 1280×800 WebGPU Border Crossing & Visual Verification (`consoleErrors = 0`, `pageErrors = 0`)**:
  - `us-ca-maine-quebec` (`borderS = 36,216,756`, `borderLocalS = 25,675 m`, `forest-slash`): strict `USA` (`-50 m`) → `Canada` (`0 m` & `+50 m`), live neutral-section coast (`maxNeutralTraction === 0`, `minPowerFactor === 0` emergency cabin dimming, `approach → neutral → recover`, `44.97 km/h` entry coasting uphill without stalling, `42.2–45.2 km/h` verified on flat track in `borderCrossing.test.ts`), `0` draw calls off-border, `The Slash` clearing, granite IBC obelisks, neutral-section `ON` sign & US→CA `km/60` signs visually verified alongside Chaudière River bridge and Gare de Saint-Georges.

## Road approaches, December 2026

At Jackman the departure spline has already curved away from the straight station frame. The Main Street paving ends come from the decoded station street mesh. Its two cut centres in local (left, forward) metres are (79.312, 438.150) and (52.356, 447.122). Project each onto the departure spline, subtract rail height from surface height and retain the original paint distances of 56.8 and 85.2 m. Recheck these ends if the station street is recut.

At the border the mapped covered lanes run beneath an inspection canopy. The generator keeps these short surface ways where they fall outside the existing rail exclusion. Three patches on the Chaudière banks blend the coarse river cut into the neighbouring relief. The 6e Avenue Sud approach uses the local change in ground height. All four height transitions are estimates.

### Road grades near the south portal and the Chaudière

At km 5.193 Gander Brook Road crosses the steep side of the simulated portal. At km 68.489 1re Avenue climbs the bank on the approach to the Chaudière. The two road profiles follow the mapped curves. Their shoulder heights interpolate the adjoining in-game ground relative to the rail, in metres. They are estimates. The OSM extract and [Esri aerial views](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) checked on 2026-12-27 establish road placement only.

The mapped ends of 23e Rue and 10e Rue Ouest do not show a continuation across the line. 197e Rue reaches 4e Avenue inside the simulated clearance and 175e Rue ends at a service lane. These remain open for review along with the steep approaches on Boulevard Lacroix, 175e Rue and the junction of 1re Avenue with Rue du Barrage-Sartigan.

### Southern approach to Saint-Georges

At the Boulevard Lacroix junction (68.14–68.15 km), the two mapped approaches share a short landing. At 175e Rue (68.65 km), the branch meets its parent at the same height. These are rail-relative grade estimates from the adjoining road surfaces in the OSM trace and Terrarium relief. [Esri World Imagery](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) was checked for plan geometry only on 2026-12-27.

The narrow waterway at the crossing in [USGS imagery](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/16/23420/19978) is [OSM relation 2223411](https://www.openstreetmap.org/relation/2223411). The OSM track enters the polygon at (1504.7, 2747.9) m and leaves it at (1530.2, 2768.7) m in the Jackman stop frame. This channel uses the local bank height instead of the lower lake datum. Checked 2026-12-27. The 279 m edge across the rail cut follows the same horizontal trace, with a vertex at least every 6 m to sample the terrain between the higher banks.
