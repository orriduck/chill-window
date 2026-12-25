---
name: en-route-scenery
description: Author, tune, and verify Chill Window en-route open-line scenery — ForestFraming tall foreground conifers & scenic clearings, TreeJsForestLayer LOD/shadow budgets & live ForestLodSystem stats, 2.5D single-sided inward HorizonBandSystem, 3-ring concentric terrain (Ring 2 CACHE_HALF_SPAN_S rolling refresh), regional biomes & architecture, coastal/water continuity, and cross-viewpoint 238 ms fade + single-source-of-truth placement metadata. Load before editing ForestFraming.ts, ForestLodSystem.ts, TreeJsForestLayer.ts, HorizonBandSystem.ts, UnifiedWorldSurface.ts, ConcentricTerrainSystem.ts, WorldStreamer.ts, BladeGrassField.ts, GroundCoverRing.ts, water/waterMaterial.ts, viewpointProfiles.ts, or src/world/regions/*.
---

# En-Route Scenery (Open-Line Forests, Terrain, Horizons, Regions & Water)

> The order of work, the proof and the checks are in [`area-design`](../area-design/SKILL.md). This skill only says how this part is built.

This skill governs everything the passenger sees **between stations** across the `44,838 km` planetary loop: foreground-framed forests (`ForestFraming` + `@casmo/tree.js`), 3-ring concentric terrain, 2.5D single-sided inward horizon bands, near-field grass/reeds, regional architecture/biomes (`25` regions), water optics, and viewpoint-profile consistency.

> **Scope boundary:** Inside `0–10 km` station kits use [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md); for station buildings use [`station-craft`](../station-craft/SKILL.md); for rails/signals/bridges/kinematics use [`railway-craft`](../railway-craft/SKILL.md).

---

## 1. Architecture & File Map

| Layer | Key Files | Core Constants & Contracts |
| --- | --- | --- |
| **Forest Framing & Clearings** | `src/world/ForestFraming.ts`, `ForestLodSystem.ts` | `18–28 m` tall foreground conifers in mountain/boreal regions (`REGION_FOREST_FRAMING`), `~33%` asymmetric scenic view clearings, kinematic crown-tip clearance (`\|lat\| - crownRadius * sy >= envelope`), signal sightline `signalAlongClearM = 26 m`. |
| **`@casmo/tree.js` GPU Forest** | `src/world/treejs/TreeJsForestLayer.ts`, `src/atmosphere/season.ts` | `VARIANTS = 3`/species, `stripFruitAndFlowers` (saves ~7.5–8k tris/tree), `TREEJS_LOD_CONFIG`: `lightM = 40`, `impostorM = 120`, `maxDistanceM = 1140`. Shadows: Full casts+receives, Light receives-only, Impostor shadow-free. Stay under `4,096` trees/variant storage-buffer cliff. Live `ForestLodSystem.stats` reports real `near`/`mid`/`far`/`shadowCasting`. |
| **3-Ring Concentric Terrain** | `src/world/UnifiedWorldSurface.ts`, `ConcentricTerrainSystem.ts`, `WorldStreamer.ts` | Ring 0 (`±220 m`, `6 m` row step, `-720..+1440 m`), Ring 1 (`±1600 m`, `32 m` grid, `RING1_INNER_RECESS_M = 22`), Ring 2 (`±5200 m`, `52 m` grid, `RING2_REFRESH_ROWS_PER_FRAME = 3` rolling refresh). Phase-invariant `CACHE_GRID_SNAP_S = 384 m`, `CACHE_HALF_SPAN_S = 13824 m`. **Hard invariant:** `floatingTreeCount === 0 && outOfTerrainBoundsTrees === 0`. |
| **2.5D Inward Horizon Bands** | `src/world/regions/horizons/HorizonBandSystem.ts`, `HorizonCatalog.ts` | Single-sided inward (`THREE.FrontSide`, `inwardFlip`), deep skirts (`BAND_SKIRT_DEPTH_M = 120`, `PROCEDURAL_SKIRT_DEPTH_M = 160`, `CITY_RING_SKIRT_DEPTH_M = 160`), live `HorizonSnowState` (`snowLineM`/`elevDatumM`/`freshSnow`), **separate** `placeholderAlbedo` and `placeholderEmissive` textures per `Band` so WebGPU never merges bindings, `scanRidgeColumn` + `dilateColumns`. |
| **Near Ground Cover** | `src/world/BladeGrassField.ts` (GrassWorks), `GroundCoverRing.ts`, `ReedLod.ts` | Double-buffered `576 m` blade-grass field (`MAX_DISTANCE_M = 240`, `+72 m` forward heading bias, `180–240 m` exponential taper, full near `detail 4 / density 9`, `grassThroughSnow`) + 2-tier `GroundCoverRing` (full `50`-tri `NearFieldGrassTufts` `|lat| < 22 m` + `4`-tri `NearFieldGrassTuftsFar` out to `240 m` + full `80`-tri shrubs + reeds, per-instance 6-plane frustum culled). When `BladeGrassField` is active, `GroundCoverRing.setGrassSuppressed(true)` runs (see Gotcha #4!). |
| **Regions & Regional Art** | `src/world/regions/RegionRegistry.ts`, `RegionSampler.ts`, `RegionAssetStreamer.ts`, `jiangnan/WaterTownKit.ts`, `RegionPlain.ts` | `25` regions (`jiangnan` pilot `art: true`; `hokkaido` and Wave 2–5 regions planned), `check:regions` lazy-budget gate, `verify:regions` 12-shot baseline pack. |
| **Water & Shores** | `src/world/water/`, `src/world/rivers.ts` | One material (`waterMaterial.ts`) for all water: `WATER_LOOKS` holds the kinds. `ShoreMap.ts` draws land and water from above; water depth, foam, mirrored banks, wet sand and stones all read it. Rules: "Water and shores" below. |
| **Viewpoint Profiles & Fade** | `src/core/viewpointProfiles.ts`, `src/core/Engine.ts` | `window` / `exterior` / `platform` profiles; cross-mode fade `105 + 18 + 115 = 238 ms` (`0 ms` when `prefers-reduced-motion`). **Single-Source-of-Truth Invariant:** profiles ONLY change visibility, LOD, and shadow hints — NEVER alter position, rotation, scale, footprint, or seed! |

---

## 2. Exact Commands & Verification Gates

```sh
# Static & unit verification (no GPU)
npx vitest run src/__tests__/land/ src/__tests__/core/renderStability.test.ts
npm run check:regions

# Headless full-loop ground-contact & clearance audit (every 2 km, no GPU)
npm run audit:loop

# WebGPU visual & open-line scoring (GPU-locked)
npm run build
npm run verify:visual
npm run verify:regions -- --region jiangnan
npm run verify:horizon
npm run score:open-line
npm run verify:route-stability
```

### Hard Budgets & Invariants

- The frame rate, size and ground contact limits are in [`AGENTS.md`](../../../AGENTS.md).
- **Terrain Fragment Texture Budget:** `terrainMat` in `WorldStreamer.ts` used **10 of 16** WebGPU sampled textures when its maps were packed (count again before you add one; packed via `terrainTextureArray.ts` 2D `DataArrayTexture`s: 1 sRGB albedo array + 1 linear normal/roughness array, leaving 6 free slots).
- **Seasonality:** Foliage color, snowline, and grass-through-snow come strictly from real date + latitude + elevation (`src/atmosphere/season.ts`) — never fixed autumn palettes in June or manual UI switches.

---

## 3. Domain-Specific Gotchas (File-Cited)

**Grass tile transitions (2026-12-22).** In `BladeGrassField.bindAdmission`, share the position node per vendor graph inside each buffer. Per-tile wrappers broke program reuse even with growth idle. At 12 camera tile changes, median render time fell from 40.15 to 7.95 ms after sharing. [Wuhu window evidence](../../../docs/perf/wuhu-grass.md)

**Trailing windows (2026-12-22).** At Hefei South S 12405850 the lounge eye trails the train reference by 284 m. In `WorldStreamer`, check the camera against the chunk midpoint in world coordinates before culling rear settlements, including on incremental loads and rebuilds.

**Late track loading (2026-12-21).** A station jump can replace the route curve with the anchor unchanged. In `UnifiedWorldSurface.ensureCacheAround` and `StationSurroundings.withCacheFocus`, compare both anchor and spline generation before reusing a projection. Check foundation corners against the rendered triangle at identical coordinates with the line preloaded and late. See `stationKitTerrain.test.ts`. Reusing a stale projection can make a whole hillside appear to float.

1. **`@casmo/tree.js` 4,096/variant cliff & crown radius (`ForestFraming.ts` / `TreeJsForestLayer.ts`):** Spruce has `crownRadiusM = 7.72 m` (`heightM = 14.95 m`) at `scale = 1.0`, and tree.js scales LOD distance by `dist / scale` while doubling GPU storage buffers past `4,096` trees/variant. Always check `isTreeClearOfCorridor` with scaled crown radius, keep native biome conifers for tall framing, and use shadow-free far impostors past `175 m` instead of crossing `4,096`/variant.
2. **Unique placeholder textures on `HorizonBandSystem` (`Band`):** Sharing one `new THREE.Texture()` placeholder between `albedoNode` and `emissiveNode` caused Three.js WebGPU to merge them into one binding. Always allocate distinct `placeholderAlbedo` and `placeholderEmissive` instances per `Band`.
3. **Never let `ProceduralRing` or `Band` lift into the sky (`HorizonBandSystem.ts`):** Keep `BASE_BELOW_CAMERA_M = 2` and deep skirts (`>= 120–160 m`) with `THREE.FrontSide` inward winding so elevated exterior views never peek underneath or see back-face gaps.
4. **`groundCoverInstances` & reversed-consist `GroundCoverRing` centering (`Engine.ts`, `BladeGrassField.ts`, `GroundCoverRing.ts`):** When `BladeGrassField` is active, `Engine` suppresses `GroundCoverRing` grass and adds `bladeGrass.getActiveInstanceCount()` (zero-alloc) into `groundCoverInstances`; when classic `GroundCoverRing` renders, `resolveCenter()` centers the ring on the active camera (within `350 m` of `trainS`) so reversed-consist window seats (`Car 02/04` up to `265 m` behind `trainS`) keep grass/shrubs/reeds populated outside the window.
5. **Kazakh Steppe sawtooth horizon spikes (`UnifiedWorldSurface.ts`):** `RING2_GRID_STEP_M = 52 m` aliased the ~430 m crease octave into sawtooth spikes on flat steppe; use `softRidge` (`softSteppeRidgeWeight`) on flat steppe regions.
6. **Boot-set exclusion for regional art (`check-regions.mjs`):** All region-specific GLBs/textures (e.g. `jiangnan`, `hokkaido`) must load lazily via `RegionAssetStreamer.ts` — zero bytes added to initial JS (`<= 550 KB` gzip) or boot download.
7. **Temporal stability on `BladeGrassField` & `ForestLodSystem`:** Snap grass field centers to `CENTER_SNAP_M = 48 m` world grid (`snapToWorldGrid`) and use screen-space IGN (`tslScreenIgn`) for LOD fades so camera pans produce zero shimmer.

---

## 4. Cross-Composition & Handoff Matrix

| Neighbour Skill | Interface Contract | Who Owns What |
| --- | --- | --- |
| [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md) | `insideStationKitCity`, `stationKitTreeKeep` (`lc`), `stationKitPanorama`, `uSnowLineM`/`uElevDatumM`, `terrainMat` texture limit (16) | `en-route-scenery` defers to loaded station kits inside `0–2 km` and `>= 20%` corridor tiles, modulates open-line trees via `lc`, and shares `terrainMat` + snowline uniforms seamlessly. |
| [`railway-craft`](../railway-craft/SKILL.md) | `signalClearanceSitesInRange`, `WorldSpline` viaduct/tunnel/crossing/station factors, `evaluateTrack2LateralOffset` | `en-route-scenery` keeps all trees, grass, reeds, and regional houses strictly outside track, signal, bridge, and crossing envelopes. |
| [`station-craft`](../station-craft/SKILL.md) | `ViewpointProfile` (`window`/`exterior`/`platform`), `HERO_DETAIL_CULL_M = 450` | `en-route-scenery` owns the 238 ms cross-viewpoint fade & CSM shadow split profiles without disturbing station hero placement. |
| [`landscape-acceptance`](../landscape-acceptance/SKILL.md) | `score:open-line`, `score:frame-share`, `verify:regions`, `verify:horizon` | Acceptance scorers evaluate open-line ground/tree realism (`seatShare` = 29% near ground, 15% trees) and regional baselines. |

---

## 5. Open Gaps & Kept Lessons

- **Measured land beside an open line (Zürich–Sargans):** `legScape.ts` replaces the general terrain with cross-sections from `tools/station-refs/legscape.py` (26 KB for 80 km). Lessons:
  - Take lake levels from the map by lake name. The height tiles are metres off on water.
  - Far from the line, blend all about equally near stretches of the line (`spreadLevel`). The nearest point jumps on the inner side of a bend and cuts a cliff.
  - Let the forest, villages, fences and crags read the same land cover. Turn off the generic viaduct, tunnel and snow shed of that leg.
  - The survey lists the space under a wide road bridge as a tunnel. A tunnel under 60 m gets no hill.
  - Measured mountains need `uFarRelief`; the horizon fog else turns the far ridge paler than the horizon band behind it.
  - The ground grid of a kit ends at 9 or 10 km. In a wide valley that gives a flat, sea-like horizon: run `farskyline.py`. It writes `skyline.mountains`, and the city ring draws the higher of the ground and the mountains. Seven stations with a 10 km ground file never read `skyline.terrain`, so do not write far ridges there. Run `node tools/station-packs/bake.mjs` before you look: `npx vite` alone shows the old pack.
  - A small town needs `gardenCover` (0.3) in its kit file, else its open ground is paving.
  - The towns on a measured line are the real OSM houses (`legtowns.py`, `LegTowns.ts`) in the facade material of the kits, one mesh per 3 km. The city then thins out as the map does, at fewer draw calls than the model villages it replaced.
  - Blade grass must read what the terrain shader paints (`roadSplatGrassShare`), else it grows on the roads. After a jump wait for the kit (about 10 s) before you judge the grass.
  - Crossings (`legcrossings.py`): first read the printed heights. Level crossings near 0 m prove the datum. If they are off, stop there.
  - The survey has no bridge for a foot subway. Its place comes from the map, as a range in `subways`.
  - A street under the line can meet a steep far side. Limit its fall (`UNDER_FALL_M`), or it dives into a pit.
  - One bridge over several streets belongs to the widest. Else two decks lie in one place.
  - The tide band of the concrete is for water. A cover in a city needs the dry concrete.
  - A foot takes the lowest ground below its whole width, and of the stream beside it, not the ground at its middle. Else it hangs over a slope or over water.
  - Samples of a street are 3 m apart. Interpolate the place of a pier: the nearest sample put one on the sleepers.
  - A pier stands along the track. Across a skewed street it reaches into the track.
  - Put a stair house only where no mapped house, track or street stands.
  - Look at a crossing from the front view about 80 m before it, and from above. The side window passes it too fast to show a fault.
  - After a rebuild start the preview again: it keeps the old file list, and the new files give 404.
  - Sample far points with `evaluateWorldSurface`, not `evaluateCorridorPoint`: the second one trusts the given lateral.
- **Scenery made up from a distance** (seed, noise, grid): never take the route distance `s`. A measured leg changes it for every later station, and the scenery of the rest of the world changes with it. `GlobalRailNetwork.ts` has the right values:
  - `sceneryS(s)` for noise. It is the route distance as if no leg were measured. Within 20 km of both stops it only shifts.
  - A bend made from `sceneryS` takes the factor `sceneryRate(s)`. Without it a leg 13 km longer turned 289° instead of 250° and folded onto itself: walls of striped rock, streets on edge and trees in the air beside the line.
  - `sceneryIndex(i, stepM)` for the seed of a chunk, `sceneryFloor(s, stepM)` for the start of a grid, `sceneryMarks(min, max, stepM)` for masts, signals and posts. `stepM` must divide 120 m.
  - A change of a length is right when the world 10 km from any other stop is the same as before. Compare tree, grass, signal and ground values of the old and the new build there.
- **Traps of a measured line** (Sargans to Innsbruck #534, #535, Innsbruck to Salzburg):
  - **No trees and no grass** means the rail is under game height 0, where the game expects water. A line that falls a long way needs a higher `overM` on the stop at its top. Print the lowest rail of the leg first; keep it over 12 m.
  - The game line does not bend like the real one. A river or house 1.5 km out can fold onto the track, also from 3 km further on. Anything placed by distance along and to the side must check its side distance in the game.
  - A strange shape: hide one layer at a time with `__CHILL_WINDOW_ENGINE__.setDebugIsolation({ forest: false })` and so on. Rivers are in the mesh of the houses, so `water: false` leaves them.
  - In Germany the height tiles carry tree tops: false grades of 50 per mille. Set `trace.maxGrade`. Without `legM` a long line is squeezed, and the squeeze multiplies the grade (193.0 km into 163 km: 12.8 per mille instead of 10).
  - A line into a station without a measured stop needs `arrive.easeOutM`. With 0 the rail steps over 100 m behind the platform.
  - A far end lake needs its own `lakes` row with its map level. Each row of the land shows one lake only.
  - Two map extracts of different days give `Way ID twice`: run `osmium time-filter` on the merged file.
  - Bake a whole leg in one run. A part-leg run removes the real land of the rest.
  - The land is a mean over 320 m and fills a gorge: give the bridge a `greatBridges` row. A wider blend with the general tunnel hill changed nothing: do not try it again.
  - A traced line can run out and back: a point off the through track pulls the path into a siding and out again. The loop adds kilometres and lays land and streets across the track. `openline.py` cuts it. Compare the traced length with the real rail distance.
  - Rebake after each change of the settings. The Sargans houses were baked 2,200 m wide while the file said 1,800 m, so the next bake took 4,900 houses away. Compare the counts before and after a bake.
  - `lineRoads.test.ts` says a street lies on the track: look for a fault of the traced line first. It found the loops of the tracer.
  - Paint on the bed reads as a level crossing: `legroads.py` paints it only at the level crossing nodes of the map. Export them with the streets, or the list is empty and no street crosses.
  - `zurich-sargans` streets were baked before this rule: bake them again before you judge its underpasses.
  - `profile.ts` of each line is in the first script (about 540 of 550 KB gzip). The next line must load its rail height late.
  - Before and after: `ride-sweep.mjs` with `--url` of the live site is "before". It serves `dist`, so build first and do not build while it runs.
- **Rejected libraries:** `WateryJS` and `three-fluid-fx` use the legacy `ShaderMaterial`. Water, rain streaks and steam are native TSL (`src/world/water/`, `src/train/windowWeatherFx.ts`).
- **Open gap, triangles in a station city:** at Zürich `s=280` the window view draws about 1.35 million. The largest parts are the unchunked kit roads (229 k), the parked TGV-M (110 k) and the near chunks of Ring B (164 k). Drop `roads_outer` where the road picture draws them, chunk the inner roads, and give trains parked beyond 120 m a lower LOD.
- **Open gap, regional art:** houses, barns, fences and hedges for the regions of Wave 2 to 5 under `RegionAssetStreamer.ts`.

## Water and shores

- **New water:** build the sheet with `waterGeometry`, `pondGeometry` or `riverGeometry`, wrap it in `waterMesh(geometry, kind, name)`, and add it to the `shoreSources` of `WorldStreamer.ts`. The shore then comes by itself. Draw no water with another material.
- **The land makes the shore.** The sheet runs under the bank and the land cuts it. A sheet that ends in the open shows a polygon edge. Lakes and seas get a beach profile in `legScape.ts`; mapped rivers get a bed in `rivers.ts`.
- **City water** comes out of the street mesh of a station pack (`kitWater.ts`). Near the train the ground opens over it and stone walls stand at its edge. Stations with a surveyed river bed keep their banks.
- **Gotcha, frame:** a baked mesh lies under `bakedRoot`, which is turned to the track. Multiply by `kit.bakedRoot.matrix` before you use its points as metres around the stop. Without that the Salzach ran under the houses, and trees stood in the harbour of New Haven.
- **Gotcha, tunnels on flat land:** a mapped tunnel is often a street, a mall or a gallery over the line. `isFreeCover` (`legScape.ts`) finds these by the land beside them: they get a concrete box and no hill.
- **Gotcha, city ground:** paving stands only where houses stand. The land shows its own grass, and the edge of the paving breaks up (`PAD_EDGE_SPAN`). A surveyed footway needs the paving under it (`laid` in `groundClasses`).
- **Gotcha, one sheet:** keep the water of a station in one mesh. A cut through the mesh is an open edge, and an open edge gets a wall. Two mapped areas that touch are joined piece by piece (`joinAreas`): one edge can be a seam and a shore.
- **Gotcha, land under water:** land a few centimetres under or over a sheet flickers. The land shader cuts it away in mapped water (`landMask`). Outside a shore map its rim repeats, so test the bounds first.
- **Gotcha, line ends:** no terrain is drawn past the buffer stops of the first station. The kit lays the ground there (`PAST_BUFFERS_M` in `bakeGlb.mjs`).
- **Gotcha, made-up blocks:** ring C puts blocks at invented places. They must keep clear of water, streets and mapped houses (`takenGround`).
- **Gotcha, bridges:** a deck that ends on land needs an abutment, and the ramp behind it is a stone wall (`ribbons` in `StationKitGeometry.ts`). The clearance check of the bake stops an abutment on a track.
- **Gotcha, wide decks:** a strip along the centre line of a street cannot draw a wharf or a motorway bridge: its width steps at each change of lanes. OSM maps such a deck as an area (`man_made=bridge`). Put it in with `refs:stations -- decks`; `mappedDecks.ts` then draws one slab, and the streets are paint on it. Use it only where all streets on the deck have one height. Look at a photo of a large bridge too: a map outline does not say that it hangs on cables. `stays` in `osm/<id>.decks.json` adds the towers and cables.
- **Gotcha, loose walls:** a thin wall alone in a street or a river is often a house. Kit outlines are simplified to 4 m, and a small one lost its corners. `isSliver` skips such rows, and `simplifyRing` keeps the corners in a new kit.
- **Gotcha, bridge without ramps:** a junction can leave a stub of a few centimetres behind a bridge. A stub is no ramp (`traceApproach`): a bridge over water then comes down to the street by itself.
