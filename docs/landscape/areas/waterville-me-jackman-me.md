# Waterville to Jackman

Jackman, Maine lies **151,000 m** (`151.0 km`, `93.83 mi` rail vs `129.3 km` geodesic) north-northwest of Waterville up the **Kennebec River Valley**, beneath **Coburn Mountain** through the **18.50 km Appalachian Pass Granite Tunnel**, across the **Moose River / Parlin Gorge Steel Viaduct**, and west along the active **CPKC Moosehead Subdivision** (`EPSG:32619`) right up to the US–Canada border (`Issue #611`, Track B Leg 2, opening the **29th** open station at `v2.4.29.0`).

Departing Waterville (`35.3 m`) along the active **Waterville Subdivision** & **Hinckley Branch** (`0–8.83 km`), the line crosses the **Kennebec River** at Shawmut (`9.20–9.42 km`, `shawmut-kennebec-bridge`), passes through Skowhegan (`27.51 km`, `skowhegan-lumber-mill`) and Madison (`35.50 km`, `madison-kennebec-mill-bridge`), climbs the upper Kennebec bench past Solon (`49.50 km`, `solon-slate-granite-quarry`), Bingham (`64.00 km`, `bingham-logging-yard`), **Wyman Dam & Lake** (`72.50 km`, `wyman-dam-hydro-powerhouse`), Caratunk, and **The Forks** (`100.61 km`, `the-forks-kennebec-trestle` twin Warren through-truss bridge), enters the **18.50 km Appalachian Pass Granite Tunnel** under Coburn Mountain (`109.00–127.50 km`, summit `409.5 m`, `appalachian-pass-south-portal` & `appalachian-pass-north-portal`), exits through the **140 m Appalachian Snow Shed** (`127.92 km`, `appalachian-pass-snow-shed`), spans the **260 m Moose River / Parlin Gorge Steel Viaduct** (`130.10–130.36 km`, `moose-river-appalachian-viaduct`), joins the active **Moosehead Subdivision** past Long Pond & Wood Pond (`145.20 km`, `jackman-logging-camp-cabins`), and arrives at Jackman's northern Maine timber-and-slate Appalachian halt (`369.3 m`).

## A. Inputs, references, and distance

- **Map & terrain**: [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL 1.0, Geofabrik `us_maine.osm.pbf`) and AWS Terrain Tiles (`terrarium`, relative relief only; `voidCells === 0`, max rail grade `20.0 ‰`, open-air median DEM error `2.02 m`).
- **Real-world & photo references** (`docs/landscape/stations/refs/jackman-me.json`):
  - **Jackman, Maine** (`45.625070, −70.246487`, active CPKC Moosehead Subdivision straight tangent beside Jackman Yard east of US 201) — northern Maine timber-and-granite Appalachian halt depot with Monson slate gable roof, central clock dormer, cedar clapboard & fieldstone plinth, warm timber waiting shelter, and right-side (`−X`) Downeaster platform canopy (`File:Jackman,_Maine_-_panoramio.jpg`, `File:Jackman_Maine.JPG`, `File:JackmanME_AtteanPond.jpg`).
  - Palette grounded in real Jackman & Moose River highlands photography (`docs/landscape/stations/palettes/jackman-me.json`).
- **PR #683 `segments[]` exercise**: First Track B corridor exercising the `segments[]` leg schema (`rail 65% + tunnel 25% + viaduct 10%`, `34 -> 365 m`, `maxElev 410 m`) alongside surveyed `profile.ts` (`TUNNELS: [[109000, 127500]]`, `BRIDGES` across Kennebec, Dead, and Moose River spans).
- **Traced profile**: [line settings](../../../tools/station-refs/lines/waterville-me-jackman-me.json) in UTM 19N (`EPSG:32619`): **151,000 m** (`151.0 km`), max grade `20.0 ‰`, `kitEndCoverM: 800`.
- **Lazy loading**: `profile.ts`, `bends.ts`, `scape.ts`, `crossings.ts`, `rivers.ts`, `towns.ts`, `roads.ts`, and `landmarks.ts` (including all 12 landmark GLBs and 24 KTX2 PBR maps via `?url` imports) are strictly lazy-loaded (`src/generated/lines/index.ts`, **0** static imports, **0 B** added to Shared boot or Initial JS).

## B. Ground, railway, and station frame

- **Jackman station frame (`overrides.json` + `LINE_VIA`)**: `45.625070, −70.246487`, **`travelBearingDeg: 253.9°`** (`Δ0.4°` vs traced corridor), `platformSideInGame: "right"` (`−1`), `lakeClamp` (`level: −17.0`, `rMin: 1_200`, `thresh: 15`, `keepLower: true`) in `tools/station-packs/bakeGlb.mjs` clamping Wood Pond / Long Pond / Moose River to true USGS surface (~352 m vs 369 m rail).
- **Elevation continuity**: `npm run check:heights`: `waterville-me – jackman-me` **`ok`** (`middle error 6.5 m`, `26/26 ok`).
- `public/stations/jackman-me.terrain.json`: `147.9 KB`, `voidsFixed = 0`, `minM = −19`, `maxM = +416`.
- `public/packs/jackman-me.pack`: **`314 KB` raw / `154 KB` gzip** (`59` packs total).

## C. Roads, crossings, buildings, and water

- `crossings.ts`: Pass-1 `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`, `trimLevelBridges: true`, US `underM: { street: 4.8, lane: 4.2, path: 3.0, water: 3.5 }`, **66 crossings** (`4.9 KB raw / 3.2 KB gz`).
- `roads.ts`: `widths: "mapped"`, `skipDriveways: true`, `skipDeadEndService: true`, `BRIDGE=128` flagged on mapped highway/river bridges, targeted `excludeBoxes` around parallel French St (`28.16–28.48 km`) and the vertical south tunnel portal cut (`108.82–109.60 km`).
- `towns.ts`: `buildingTags: true`, `looks: [[0, "new_england"]]`, `src/world/stations/usHouseLegs.json` enabled (`"waterville-me-jackman-me"`).
- `rivers.ts`: 8 calibrated rivers & streams (`Kennebec River` `65 m`, `Dead River` `32 m`, `Moose River` `28 m`, `Carrabassett River` `24 m`, `Messalonskee Stream` `14 m`, `Wesserunsett Stream` `12 m`, `Parlin Stream` `12 m`, `Austin Stream` `10 m`).
- `scape.ts`: `stepM: 100`, `fromM: 250`, `toM: 149800`, `voidCells = 0`; gorge valley carve (`midM: 130230, halfSpanM: 140, depthM: 14, sideM: 35`) beneath the Moose River Viaduct with `0` `land-step` faults.

### Street and bridge refinement

Waterville has 14 mapped parking areas and nine footways in the station kit. Jackman's extract contains neither within the kit filter. Its entrance terrace is part of the depot model. The slatted seats, planters and bollards at both stations are design details. The mapped building outlines and Overture 2026-12-16.0 heights are unchanged.

The Bingham streets use the existing OSM road lines. On the selected level crossings, the local elevation samples are relative to the rail, with a 10% cap on the approach grade before quantization. This estimates the transition across an alignment whose absolute height is uncertain. The bridge cut depths at 9.31, 46.30 and 100.61 km are estimates for the existing spans. They do not identify new waterways. In particular, [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) shows agricultural land at the 46.30 km sample.

The track-facing floor of each modelled steel bridge follows the grade. Post feet sit on the inspection walk, supported by transverse brackets. Outstanding checks include Main Street underpasses near 3 km, the I-95 approach, the Skowhegan stubs, Austin Stream street continuity and the elevated roadway near 77.47 km.

## D. Station hero, photo-backed signage, and ~40% Leg-class asset library (`43.42 MiB`)

- **Jackman Appalachian Halt Hero** (`public/stations/jackman-me.hero.glb`, `tools/asset-studio/blender/stations/jackman_me.py`, `docs/landscape/stations/arch/jackman-me.arch.json`):
  - **52.2 KB meshopt / 11.4 KB gz**, `3,196 tris`, `12 draw calls`, `23 sockets`, `0 embedded images`.
  - **11/11 materials bound** in `StationBuilder.ts`; passes `npm run check:station-heroes` (`0` intruding triangles, flush furniture, plinth plunge).
  - Photo-backed Amtrak Downeaster signage (`src/stations/stationSignage.ts`, `verified: 'photo'`) + Downeaster dwell craft (`src/stations/StationDwellCraft.ts`).
- **Lazy per-leg 2K UASTC KTX2 PBR texture library** (`tools/asset-studio/build-jackman-leg-textures.py` -> `src/generated/lines/waterville-me-jackman-me/landmarks/*.ktx2`, **24 files / 41.08 MiB**, 8 northern Maine material families × albedo/normal/roughness): `maine_granite_ashlar`, `weathered_bridge_steel`, `cedar_lumber_clapboard`, `stacked_spruce_logs`, `slate_shingle_roof`, `granite_cliff_lichen`, `kineo_red_mill_brick`, `hydro_weathered_concrete`. Bound lazily per landmark in `src/world/stations/LegTowns.ts` (resetting `m.color` to `#ffffff` and `m.roughness` to `1.0` when PBR maps attach) and prefetched in `src/world/LegDownload.ts`.
- **12 Dedicated Blender 5.3 + Meshopt Leg Landmarks** (`tools/asset-studio/blender/landmarks/waterville_me_jackman_me_landmarks.py`, UV-preserved via `prune({ keepAttributes: true })` in `build-leg-landmarks.mjs`):
  1. `shawmut-kennebec-bridge.glb` — **68.2 KB** (`pastM: 9310`, 220 m twin Warren through-truss & granite pier bridge over Kennebec River).
  2. `skowhegan-lumber-mill.glb` — **25.9 KB** (`pastM: 27510`, cedar timber sawshed, clerestory monitor, sawdust cyclone, twin stacks & stacked spruce logs).
  3. `madison-kennebec-mill-bridge.glb` — **26.1 KB** (`pastM: 35500`, Kineo red-brick & timber riverside mill complex).
  4. `solon-slate-granite-quarry.glb` — **20.9 KB** (`pastM: 49500`, stepped granite quarry benches, timber derrick crane & stone crusher shed).
  5. `bingham-logging-yard.glb` — **38.8 KB** (`pastM: 64000`, granite reload apron, stacked spruce pulpwood ricks, overhead gantry crane & scale office).
  6. `wyman-dam-hydro-powerhouse.glb` — **17.1 KB** (`pastM: 72500`, hydroelectric concrete spillway piers, Tainter gates & brick/slate turbine hall).
  7. `the-forks-kennebec-trestle.glb` — **68.1 KB** (`pastM: 100610`, 220 m twin Warren through-truss bridge & cutwater piers at The Forks).
  8. `appalachian-pass-south-portal.glb` — **12.2 KB** (`pastM: 109000`, dressed Maine granite voussoir tunnel arch, spandrel plaque & flared wing walls).
  9. `appalachian-pass-north-portal.glb` — **12.1 KB** (`pastM: 127500`, north Appalachian granite tunnel portal emerging into Moose River highlands).
  10. `appalachian-pass-snow-shed.glb` — **54.4 KB** (`pastM: 127920`, 140 m heavy cedar-timber & Monson-slate mountain snow shed gallery).
  11. `moose-river-appalachian-viaduct.glb` — **199.0 KB** (`pastM: 130230`, 260 m high-altitude multi-tower riveted steel deck-truss viaduct).
  12. `jackman-logging-camp-cabins.glb` — **24.2 KB** (`pastM: 145200`, north-woods timber lodge, bunkhouses & stacked spruce pulpwood near Wood Pond).

## E. Pass-1 Gate (`verifyPass1.mjs --strict` & `runLeg.mjs`)

- `node tools/station-refs/verifyPass1.mjs --station jackman-me --strict`: **0 failures** (`Hero GLB materials` PASS `11/11`).
- `node tools/station-refs/verifyPass1.mjs --leg waterville-me-jackman-me --strict`: **0 failures** (`Pre-bake config` PASS, `Hero GLB materials` PASS, `Urban tunnel cover` PASS, `Lazy line imports` PASS `0 static / 8 lazy`).
- `node tools/station-refs/runLeg.mjs waterville-me-jackman-me --jobs 1`: **`0` P0**, `53` P1, `189` P2 (`0` `thing-in-train`, `0` `land-over-rail`, `0` `land-step`, `0` `street-in-water`, `0` `house-in-air`, `0` Arrival suspects).

## F. Verification & Budgets

- **Asset classes & budgets (`npm run check:budgets`)**:
  - `waterville-me-jackman-me` leg class: **`43.42 MB / 120.00 MB` (`36.18%`)**
  - Shared boot: **`11.46 MB / 20.00 MB`** (64 GLBs / 66 KTX2 — strictly flat)
  - Initial JS: **`1.71 MB` raw / `501.5 KB` gzip** across 3 initial chunks (limits `<= 3.00 MB` / `<= 550.0 KB`)
- **Gates (all PASS)**: `npm run typecheck`, `npm run check:station-heroes` (54 heroes + NEC corridor), `npm run test:ci -- --maxWorkers=1` (27/27 files), targeted suites (`portlandMotion`, `usYards`, `lineRoads`, `pennNewHaven`, `usStationAuditGuards`, `stationSignage` — 6/6 files, 103 tests), `npm run build`, `npm run check:packs` (59 packs), `npm run check:budgets`, `npm run docs:check`, `npm run check:release` (`2.4.29.0`), `npm run check:heights` (`27/27 ok`), and 10× 1280×800 WebGPU screenshots (`consoleErrors=0`, `pageErrors=0`).

## Road approaches, December 2026

The I-95 approach follows the existing deck down to the bank. At Skowhegan, the coarse water grid covers the last stretch of Island Avenue before its mapped bridge, so the deck continues across that approach. Austin Drive follows the mapped street across the simulated railway near Austin Stream. The crossing type there is inferred.

The road profiles beside Austin Stream, on Canada Road at km 77.47 and at Schoolhouse Brook Road use survey distance, right offset and estimated height relative to the running rail, all in metres. Each profile starts with the widths of the flat and blended sections measured from the street centre. These heights interpolate the existing ground and bridge approaches. There is no survey of pavement elevations.

### Road continuity along the Kennebec

The December 27 road review used the original OSM centre lines and [Esri aerial imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer). The roads are mapped. Their crossings of the simulated alignment are inferred. Height controls interpolate adjoining rail-relative relief and shoulders, without a pavement survey.

Both Main Street carriageways near km 3 stay on the underpass profile until the inner shoulder clears the bank. Near Skowhegan, Railroad Street and French Street now reach the line at their mapped angles. The narrower exclusion keeps the stretch where French Street would run along the rails out of the road bake. On short approaches, the crossing mesh hands the road back to the ordinary street mesh ahead of the fork. Each control gives the street name, survey distance and maximum approach length in metres.

The trunk crossing is limited to Commercial Street at km 28.899. At Mayfield Road the approach follows the bend onto the highway. The two highway surfaces still differ by about half a metre near km 66.197. On Coburn Avenue the three nearby crossings each stop before the next bend.

The Pierce Hill and Wallingford road crossings use the adjoining relief. At km 90.229 the Main Street approaches use a 17% grade limit before quantisation. The approach ends before the US 201 junction so the side street and the highway share ground there.

### Jackman line crossing approaches

At Water Street in Skowhegan (28.847 km) the crossing follows the mapped carriageway as far as the split near Commercial Street. At Whitcomb Lane (71.600 km) it follows the bend back to the existing lane. Both use the OSM street trace and rail-relative terrain samples. A local grade ties the outer edge to the approaching road. These heights are estimates, not survey elevations. The mapped road and fork positions were cross-checked against [Esri World Imagery](https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer) on 2026-12-27. No imagery is shipped.

### Long Pond

The final 15 km ease into Jackman’s station tangent. At 9 km before the stop the mapped track projects to (−8265, 2354) m in the stop frame. The running track is at (−8664, 1837) m. The original lake polygon therefore crossed the line and the houses beside it.

The kit builder transfers [Long Pond](https://www.openstreetmap.org/relation/5646786) into the arrival frame. The control pairs in `tools/station-refs/lib/kit.mjs` use the UTM 19N Waterville profile at 50 m intervals and the corresponding WorldSpline positions relative to the stop. Both are expressed in metres along the stop tangent and to its left. The pairs retain translation changes greater than 3 m. The near bank follows the same normal distances and chainage as the lakeside cottages. Beyond 400 m the transformation blends into a translation by 800 m to avoid folds in the outer shore. The OSM source stays intact. The western shore and the settlement between the shore and the railway were checked against [USGS Imagery Only](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/15/11706/10000) and [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/15/11706/10000) on 2026-12-27.

### Jackman woods

The station survey has no individual tree points. The woodland envelopes follow [USGS Imagery Only](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/15/11706/9990) at zoom 15, columns 9988–9991 and rows 11705–11707, inspected on 2026-12-27. They leave the runway, mill apron, depot and open lots clear. Individual trees within them are deterministic estimates in the stop frame, stored separately from mapped trees. The kit builder checks streets, rails, water and the final building footprints before placement.
