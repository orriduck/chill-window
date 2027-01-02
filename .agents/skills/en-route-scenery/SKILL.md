---
name: en-route-scenery
description: Author, tune, and verify Chill Window en-route open-line scenery — ForestFraming tall foreground conifers & scenic clearings, TreeJsForestLayer LOD/shadow budgets & live ForestLodSystem stats, 2.5D single-sided inward HorizonBandSystem, 3-ring concentric terrain (Ring 2 CACHE_HALF_SPAN_S rolling refresh), regional biomes & architecture, coastal/water continuity, and cross-viewpoint 238 ms fade + single-source-of-truth placement metadata. Load before editing ForestFraming.ts, ForestLodSystem.ts, TreeJsForestLayer.ts, HorizonBandSystem.ts, UnifiedWorldSurface.ts, ConcentricTerrainSystem.ts, WorldStreamer.ts, BladeGrassField.ts, GroundCoverRing.ts, water/waterMaterial.ts, viewpointProfiles.ts, or src/world/regions/*.
---

# En-Route Scenery (Open-Line Forests, Terrain, Horizons, Regions & Water)

> Order of work, proof, checks and who owns which part: [`area-design`](../area-design/SKILL.md). This skill only says how this part is built.

This skill governs everything the passenger sees **between stations** on the whole route: foreground-framed forests (`ForestFraming` + `@casmo/tree.js`), 3-ring concentric terrain, 2.5D single-sided inward horizon bands, near-field grass/reeds, regional architecture/biomes (`25` regions), water optics, and viewpoint-profile consistency.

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
| **Shadow ranges** | `src/engine/RenderFoundation.ts`, `src/atmosphere/RailCSMShadowNode.ts`, `castFromAbove.ts` | One rule for all cameras: the three ranges start at `35 / 120 / 300 m` and move out with the nearest thing in view (`nearestInViewM`). From a seat or a platform that distance is 0, and nothing changes. Rules: "Shadows from above" below. |

---

## 2. Exact Commands & Verification Gates

```sh
# Static & unit verification (no GPU)
npx vitest run src/__tests__/land/ src/__tests__/core/renderStability.test.ts
npm run check:regions

# Faults of land, streets, bridges, rivers and houses on an open leg, the worst first (no GPU, no build)
node tools/station-refs/suspects.mjs --line <first station of the leg>   # before and after: docs/landscape/areas/CHECKS.md

# Trees, bridge decks and tunnel cover, every 2 km (no GPU). The inspector does not see trees
npm run audit:loop
npm run audit:loop -- --leg sargans --part 1/5   # one leg; start parts 1 to 5 together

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
- **Terrain Fragment Texture & JSC Stack Budgets:** `terrainMat` in `WorldStreamer.ts` uses **10 of 16** WebGPU sampled textures (`terrainTextureArray.ts`: 1 sRGB albedo array + 1 linear normal/roughness array, leaving 6 free slots). Keep TSL `Fn().toVar()` build stack depth within iOS JSC caps (`water <= 35`, `trackBed <= 35`, `terrainMat <= 45` in `src/__tests__/core/iosStackSafety.test.ts`).
- **Terrain voids & watertight portals (`#631`, `#640`):** Scrub AWS Terrarium / 3DEP single-cell voids and row-ringing spikes in `scape.ts` before opening (`-181 m` Niantic abyss, Mystic row ringing); keep `tools/asset-studio/blender/build_world_assets.py` tunnel portals as a single watertight extruded arch headwall with interlocking radial voussoirs (never floating box dominoes).
- **Seasonality:** Foliage color, snowline, and grass-through-snow come strictly from real date + latitude + elevation (`src/atmosphere/season.ts`) — never fixed autumn palettes in June or manual UI switches.

---

## 3. Domain-Specific Gotchas (File-Cited)

**Grass tile transitions (2026-12-22).** In `BladeGrassField.bindAdmission`, share the position node per vendor graph inside each buffer. Per-tile wrappers broke program reuse even with growth idle. At 12 camera tile changes, median render time fell from 40.15 to 7.95 ms after sharing. [Wuhu window evidence](../../../docs/perf/wuhu-grass.md)

**No made-up scenery on a measured line (2026-12-25).** Villages, farms, lighthouses, rocks beside the road and level crossings that the game invents are off where a line has map data (`hasMeasuredScenery` in `WorldStreamer.ts`). Put a missing thing in the data, not in the generator.

**Surveyed legs carry their own bridges and tunnels (2026-12-24).** `viaductRangeInLeg` lies past the end of a leg with a surveyed line, on purpose. Read `legStructures` (`src/world/regions/LegStructures.ts`), and call `loadScapes()` first: without it the land has no openings and no rivers. A bridge in `profile.bridges` draws nothing. Only a crossing (`legcrossings.py`) cuts the ground under the line.

**Trailing windows (2026-12-22).** At Hefei South S 12405850 the lounge eye trails the train reference by 284 m. In `WorldStreamer`, check the camera against the chunk midpoint in world coordinates before culling rear settlements, including on incremental loads and rebuilds.

**Late track loading (2026-12-21).** A station jump can replace the route curve with the anchor unchanged. In `UnifiedWorldSurface.ensureCacheAround` and `StationSurroundings.withCacheFocus`, compare both anchor and spline generation before reusing a projection. Check foundation corners against the rendered triangle at identical coordinates with the line preloaded and late. See `stationKitTerrain.test.ts`. Reusing a stale projection can make a whole hillside appear to float.

**Shadows from above (2027-01-01).** The chase camera is 240 m up, and the nearest ground in its picture is about 250 m away. Fixed ranges of 78 and 215 m ended before the picture began, so two of the three maps were empty.

- Do not add a shadow range for one camera. Change `nearestInViewM` or the reach per metre.
- Houses and trees that only a high camera needs as casters go on `CSM_FROM_ABOVE_LAYER`. The shadow cameras draw that layer only from above, so the seat view pays nothing. For a mesh use `castFromAbove(mesh)`.
- Never let the simple far copy of a building cast while the detailed one shows. The copy is a little higher, and its shadow turns the whole roof dark. The far blocks of a station (`Bfar`) start at 1,300 m, where the ranges end, so they do not cast.
- A caster needs the fade-in of its building. Without it the shadow of a house lies on the grass before the house is there.
- The shadow pass ignores `opacityNode`. Give a leaf card its alpha in `colorNode`, and never the screen dither. `cameraPosition` is the light there, so turn a card with the sun direction.
- Longer ranges need a larger `normalBias` and a deeper light box (`fitMapsToRanges`).
- From above, the second and the third map redraw on different frames (`[1, 2, 4]`).

**Light must glide (2027-01-01).** `dominantWeather` flips in one frame, halfway through a change of weather. The environment light read it and jumped from a noon map to an overcast or a golden one. Light and colour read the eased mix in `Atmosphere`, and the environment maps go through `easeIbl`. Use `dominantWeather` for labels and for targets that are eased afterwards.

1. **`@casmo/tree.js` 4,096/variant cliff & crown radius (`ForestFraming.ts` / `TreeJsForestLayer.ts`):** Spruce has `crownRadiusM = 7.72 m` (`heightM = 14.95 m`) at `scale = 1.0`, and tree.js scales LOD distance by `dist / scale` while doubling GPU storage buffers past `4,096` trees/variant. Always check `isTreeClearOfCorridor` with scaled crown radius, keep native biome conifers for tall framing, and use shadow-free far impostors past `175 m` instead of crossing `4,096`/variant.
2. **Unique placeholder textures on `HorizonBandSystem` (`Band`):** Sharing one `new THREE.Texture()` placeholder between `albedoNode` and `emissiveNode` caused Three.js WebGPU to merge them into one binding. Always allocate distinct `placeholderAlbedo` and `placeholderEmissive` instances per `Band`.
3. **Never let `ProceduralRing` or `Band` lift into the sky (`HorizonBandSystem.ts`):** Keep `BASE_BELOW_CAMERA_M = 2` and deep skirts (`>= 120–160 m`) with `THREE.FrontSide` inward winding so elevated exterior views never peek underneath or see back-face gaps.
4. **`groundCoverInstances` & reversed-consist `GroundCoverRing` centering (`Engine.ts`, `BladeGrassField.ts`, `GroundCoverRing.ts`):** When `BladeGrassField` is active, `Engine` suppresses `GroundCoverRing` grass and adds `bladeGrass.getActiveInstanceCount()` (zero-alloc) into `groundCoverInstances`; when classic `GroundCoverRing` renders, `resolveCenter()` centers the ring on the active camera (within `350 m` of `trainS`) so reversed-consist window seats (`Car 02/04` up to `265 m` behind `trainS`) keep grass/shrubs/reeds populated outside the window.
5. **Kazakh Steppe sawtooth horizon spikes (`UnifiedWorldSurface.ts`):** `RING2_GRID_STEP_M = 52 m` aliased the ~430 m crease octave into sawtooth spikes on flat steppe; use `softRidge` (`softSteppeRidgeWeight`) on flat steppe regions.
6. **Boot-set exclusion for regional art (`check-regions.mjs`):** All region-specific GLBs/textures (e.g. `jiangnan`, `hokkaido`) must load lazily via `RegionAssetStreamer.ts` — zero bytes added to initial JS (`<= 550 KB` gzip) or boot download.
7. **Temporal stability on `BladeGrassField` & `ForestLodSystem`:** Snap grass field centers to `CENTER_SNAP_M = 48 m` world grid (`snapToWorldGrid`) and use screen-space IGN (`tslScreenIgn`) for LOD fades so camera pans produce zero shimmer.
8. **A key must not follow the active switch:** The Portland branch has one switch at Allston and one at Portland. `PortlandRoute.forkS` jumps from one to the other 24 km before Portland, in the middle of the ride. Key and filter the scenery of the shared line by `PortlandRoute.sharedLeg`, never by a fixed `'west'`: a changed key drops all the woods in one frame, and a wrong leg plants none. Past a switch, drop a slice of the other arm only when it is out of tree range (`sliceReachesFocus`), never the whole arm at a fixed distance.

---

## 4. Open Gaps & Kept Lessons

- **Measured land beside an open line:** `legScape.ts` replaces the general terrain with cross-sections from `tools/station-refs/legscape.py`. The scripts, their settings and the traps of the data are in [`TOOLS.md`](../../../docs/landscape/areas/TOOLS.md). How the game draws it:
  - Far from the line, blend all about equally near stretches of the line (`spreadLevel`). The nearest point jumps on the inner side of a bend and cuts a cliff.
  - Let the forest, villages, fences and crags read the same land cover. Turn off the generic viaduct, tunnel and snow shed of that leg.
  - Measured mountains need `uFarRelief`; the horizon fog else turns the far ridge paler than the horizon band behind it.
  - Blade grass must read what the terrain shader paints (`roadSplatGrassShare`), else it grows on the roads.
  - The tide band of the concrete is for water. A cover in a city needs the dry concrete.
  - Look at a crossing from above and from the front: `--sheet` of the inspector takes both. The side window passes it too fast to show a fault.
  - Sample far points with `evaluateWorldSurface`, not `evaluateCorridorPoint`: the second one trusts the given lateral.
- **Scenery made up from a distance** (seed, noise, grid): never take the route distance `s`. A measured leg changes it for every later station, and the scenery of the rest of the world changes with it. `GlobalRailNetwork.ts` has the right values:
  - `sceneryS(s)` for noise. It is the route distance as if no leg were measured. Within 20 km of both stops it only shifts.
  - A bend made from `sceneryS` takes the factor `sceneryRate(s)`. Without it a leg 13 km longer turned 289° instead of 250° and folded onto itself: walls of striped rock, streets on edge and trees in the air beside the line.
  - `sceneryIndex(i, stepM)` for the seed of a chunk, `sceneryFloor(s, stepM)` for the start of a grid, `sceneryMarks(min, max, stepM)` for masts, signals and posts. `stepM` must divide 120 m.
  - A change of a length is right when the world 10 km from any other stop is the same as before. Compare tree, grass, signal and ground values of the old and the new build there.
- **A strange shape:** hide one layer at a time with `__CHILL_WINDOW_ENGINE__.setDebugIsolation({ forest: false })` and so on. The layer that takes the shape away owns the fault.
- **Rejected libraries:** `WateryJS` and `three-fluid-fx` use the legacy `ShaderMaterial`. Water, rain streaks and steam are native TSL (`src/world/water/`, `src/train/windowWeatherFx.ts`).
- **Open gap, triangles in a station city:** at Zürich `s=280` the window view draws about 1.35 million. The largest parts are the unchunked kit roads (229 k), the parked TGV-M (110 k) and the near chunks of Ring B (164 k). Drop `roads_outer` where the road picture draws them, and chunk the inner roads. A lighter far train is allowed only if the frame rate needs it, made from the same source (`AGENTS.md`, rule 6).
- **Open gap, regional art:** houses, barns, fences and hedges for the regions of Wave 2 to 5 under `RegionAssetStreamer.ts`.

## Water and shores

- **New water:** build the sheet with `waterGeometry`, `pondGeometry` or `riverGeometry`, wrap it in `waterMesh(geometry, kind, name)`, and add it to the `shoreSources` of `WorldStreamer.ts`. The shore then comes by itself. Draw no water with another material.
- **The land makes the shore.** The sheet runs under the bank and the land cuts it. A sheet that ends in the open shows a polygon edge. Lakes and seas get a beach profile in `legScape.ts`; mapped rivers get a bed in `rivers.ts`.
- **City water & SSR circular-import safety (`#636`):** City water comes out of the street mesh of a station pack (`src/world/water/kitWater.ts`). Near the train the ground opens over it and stone walls stand at its edge. Lazily initialize module-level caches that read imported tables (`bankGround()` in `kitWater.ts`) so Node v26 SSR during `tools/station-packs/bake.mjs` never hits a circular-import TDZ crash.
- **Shore foliage rail clearance (`#627`):** `src/world/water/ShoreDressing.ts` enforces a `9.5 m` rail-clearance guard around sampled corridor points so riverside reeds and shrubs never intrude onto tracks.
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
