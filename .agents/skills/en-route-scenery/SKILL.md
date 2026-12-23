---
name: en-route-scenery
description: Author, tune, and verify Chill Window en-route open-line scenery — ForestFraming tall foreground conifers & scenic clearings, TreeJsForestLayer LOD/shadow budgets & live ForestLodSystem stats, 2.5D single-sided inward HorizonBandSystem, 3-ring concentric terrain (Ring 2 CACHE_HALF_SPAN_S rolling refresh), regional biomes & architecture, coastal/water continuity, and cross-viewpoint 238 ms fade + single-source-of-truth placement metadata. Load before editing ForestFraming.ts, ForestLodSystem.ts, TreeJsForestLayer.ts, HorizonBandSystem.ts, UnifiedWorldSurface.ts, ConcentricTerrainSystem.ts, WorldStreamer.ts, BladeGrassField.ts, GroundCoverRing.ts, waterOptics.ts, viewpointProfiles.ts, or src/world/regions/*.
---

# En-Route Scenery (Open-Line Forests, Terrain, Horizons, Regions & Water)

> The order of work, the proof and the checks are in [`area-design`](../area-design/SKILL.md). This skill only says how this part is built.

This skill governs everything the passenger sees **between stations** across the `44,771 km` planetary loop: foreground-framed forests (`ForestFraming` + `@casmo/tree.js`), 3-ring concentric terrain, 2.5D single-sided inward horizon bands, near-field grass/reeds, regional architecture/biomes (`25` regions), water optics, and viewpoint-profile consistency.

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
| **Water & Coastline** | `src/world/waterOptics.ts`, `WorldStreamer.ts` | Dual-scrolling TSL capillary ripples + GGX sun/moon specular + Schlick Fresnel + Beer-Lambert depth absorption + `uFrozenLake` mirror ice + `y <= 3.2 m` wet shoreline band. |
| **Viewpoint Profiles & Fade** | `src/core/viewpointProfiles.ts`, `src/core/Engine.ts` | `window` / `exterior` / `platform` profiles; cross-mode fade `105 + 18 + 115 = 238 ms` (`0 ms` when `prefers-reduced-motion`). **Single-Source-of-Truth Invariant (`diffWorldPlacementMetadata`):** profiles ONLY change visibility, LOD, and shadow hints — NEVER alter position, rotation, scale, footprint, or seed! |

---

## 2. Exact Commands & Verification Gates

```sh
# Static & unit verification (no GPU)
npx vitest run \
  src/__tests__/horizonBands.test.ts \
  src/__tests__/regionContract.test.ts \
  src/__tests__/unifiedTerrainAndConsist.test.ts \
  src/__tests__/temporalStability.test.ts \
  src/__tests__/renderStability.test.ts \
  src/__tests__/runtimePolishDebt.test.ts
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

- **45 FPS Cap & Frame Pacing (`AGENTS.md`):** `avg <= 24 ms`, `p95 <= 34 ms`, `max <= 50 ms`, about 220 active draw calls as a guide, zero streaming stalls (`> 100 ms`).
- **Ground Contact:** `floatingTreeCount === 0 && outOfTerrainBoundsTrees === 0` across every camera mode, region, and `audit:loop` sample.
- **Terrain Fragment Texture Budget:** `terrainMat` in `WorldStreamer.ts` used **10 of 16** WebGPU sampled textures when its maps were packed (count again before you add one; packed via `terrainTextureArray.ts` 2D `DataArrayTexture`s: 1 sRGB albedo array + 1 linear normal/roughness array, leaving 6 free slots).
- **Seasonality:** Foliage color, snowline, and grass-through-snow come strictly from real date + latitude + elevation (`src/atmosphere/season.ts`) — never fixed autumn palettes in June or manual UI switches.

---

## 3. Domain-Specific Gotchas (File-Cited)

**Grass tile transitions (2026-12-22).** In `BladeGrassField.bindAdmission`, share the position node per vendor graph inside each buffer. Per-tile wrappers broke program reuse even with growth idle. At 12 camera tile changes, median render time fell from 40.15 to 7.95 ms after sharing. [Wuhu window evidence](../../../docs/perf/wuhu-grass.md)

**Trailing windows (2026-12-22).** At Hefei South S 12405850 the lounge eye trails the train reference by 284 m. In `WorldStreamer`, check the camera against the chunk midpoint in world coordinates before culling rear settlements, including on incremental loads and rebuilds. Window frames · [regression](../../../src/__tests__/settlementVisibility.test.ts).

**Late track loading (2026-12-21).** A station jump can replace the route curve with the anchor unchanged. In `UnifiedWorldSurface.ensureCacheAround` and `StationSurroundings.withCacheFocus`, compare both anchor and spline generation before reusing a projection. Check foundation corners against the rendered triangle at identical coordinates with the line preloaded and late. See `stationKitTerrain.test.ts`. Reusing a stale projection can make a whole hillside appear to float.

1. **`@casmo/tree.js` 4,096/variant cliff & crown radius (`ForestFraming.ts` / `TreeJsForestLayer.ts`):** Spruce has `crownRadiusM = 7.72 m` (`heightM = 14.95 m`) at `scale = 1.0`, and tree.js scales LOD distance by `dist / scale` while doubling GPU storage buffers past `4,096` trees/variant. Always check `isTreeClearOfCorridor` with scaled crown radius, keep native biome conifers for tall framing, and use shadow-free far impostors past `175 m` instead of crossing `4,096`/variant.
2. **Unique placeholder textures on `HorizonBandSystem` (`Band`):** Sharing one `new THREE.Texture()` placeholder between `albedoNode` and `emissiveNode` caused Three.js WebGPU to merge them into one binding. Always allocate distinct `placeholderAlbedo` and `placeholderEmissive` instances per `Band`.
3. **Never let `ProceduralRing` or `Band` lift into the sky (`HorizonBandSystem.ts`):** Keep `BASE_BELOW_CAMERA_M = 2` and deep skirts (`>= 120–160 m`) with `THREE.FrontSide` inward winding so elevated exterior views never peek underneath or see back-face gaps.
4. **`groundCoverInstances` & reversed-consist `GroundCoverRing` centering (`Engine.ts`, `BladeGrassField.ts`, `GroundCoverRing.ts`):** When `BladeGrassField` is active, `Engine` suppresses `GroundCoverRing` grass and adds `bladeGrass.getActiveInstanceCount()` (zero-alloc) into `groundCoverInstances`; when classic `GroundCoverRing` renders, `resolveCenter()` centers the ring on the active camera (within `350 m` of `trainS`) so reversed-consist window seats (`Car 02/04` up to `265 m` behind `trainS`) keep grass/shrubs/reeds populated outside the window.
5. **Kazakh Steppe sawtooth horizon spikes (`UnifiedWorldSurface.ts`):** `RING2_GRID_STEP_M = 52 m` aliased the ~430 m crease octave into sawtooth spikes on flat steppe; use `softRidge` (`softSteppeRidgeWeight`) on flat steppe regions.
6. **Boot-set exclusion for regional art (`check-regions.mjs`):** All region-specific GLBs/textures (e.g. `jiangnan`, `hokkaido`) must load lazily via `RegionAssetStreamer.ts` — zero bytes added to initial JS (`<= 550 KB` gzip) or boot download.
7. **Temporal stability on `BladeGrassField` & `ForestLodSystem`:** Snap grass field centers to `CENTER_SNAP_M = 48 m` world grid (`snapToWorldGrid`) and use screen-space IGN (`tslScreenIgn`) for LOD fades so camera pans produce zero shimmer (`temporalStability.test.ts`).

---

## 4. Cross-Composition & Handoff Matrix

| Neighbour Skill | Interface Contract | Who Owns What |
| --- | --- | --- |
| [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md) | `insideStationKitCity`, `stationKitTreeKeep` (`lc`), `stationKitPanorama`, `uSnowLineM`/`uElevDatumM`, `terrainMat` texture limit (16) | `en-route-scenery` defers to loaded station kits inside `0–2 km` and `>= 20%` corridor tiles, modulates open-line trees via `lc`, and shares `terrainMat` + snowline uniforms seamlessly. |
| [`railway-craft`](../railway-craft/SKILL.md) | `signalClearanceSitesInRange`, `WorldSpline` viaduct/tunnel/crossing/station factors, `evaluateTrack2LateralOffset` | `en-route-scenery` keeps all trees, grass, reeds, and regional houses strictly outside track, signal, bridge, and crossing envelopes. |
| [`station-craft`](../station-craft/SKILL.md) | `ViewpointProfile` (`window`/`exterior`/`platform`), `HERO_DETAIL_CULL_M = 450` | `en-route-scenery` owns the 238 ms cross-viewpoint fade & CSM shadow split profiles without disturbing station hero placement. |
| [`landscape-acceptance`](../landscape-acceptance/SKILL.md) | `score:open-line`, `score:frame-share`, `verify:regions`, `verify:horizon` | Acceptance scorers evaluate open-line ground/tree realism (`seatShare` = 29% near ground, 15% trees) and regional baselines. |

---

## 5. Iteration Log & Open Gaps

- **2026-12-20 (v2.4.140–v2.4.165):** Shipped `ForestFraming.ts` tall conifers + clearings (`fb95ed7b`), 238 ms cross-viewpoint fade + `viewpointProfiles.ts` (`fe35cfff`), 2.5D single-sided inward `HorizonBandSystem` + deep skirts + live snowline (`8694413f`), and live `ForestLodSystem.stats` (`c59abfa8`).
- **2026-12-20 (`perf-terrain-texarray-clouds`):** Packed `terrainMat`'s 7 PBR maps (granite, snow, forest-ground) into two 3-layer `1024×1024` 2D `DataArrayTexture`s (`terrainTextureArray.ts`), dropping live WebGPU fragment sampled textures from **15/16 → 10/16** (`0 B` extra static textures, `0` WGSL errors), and added zero-texture world-anchored drifting procedural cloud shadows (`terrainCloudShadows.ts`, `7200 m` wrap-exact, `0` at overcast/mist/night). Evidence: historical verification.
- **2026-12-20 (Wave 1 Perf — Boot/Jump/Mem):** Deduplicated `nordic-spruce` / `tundra-pine` `@casmo/tree.js` impostor baking (`54 → 45` `VariantImpostor.bake` sync pipelines, `-9` sync / `-6` async / `-9` WorldStreamer warmup items, `STATION SURROUNDINGS 10.1 s → 9.0 s`), raised `StationSurroundings` build budget to `12 ms` strictly while the entry/jump curtain is active (`3 ms` unchanged for live 45 FPS driving), wired immediate single-dispose `StationPanorama` texture/canvas release on kit eviction (`texΔ = 0` across `Zürich HB → Innsbruck Hbf → Tbilisi Central → Zürich HB` round-trip), and fixed `groundCoverInstances` telemetry + reversed-consist `GroundCoverRing` camera centering (`verify:visual` open-line window shots `01` `0 → 2,355`, `08` `0 → 2,201`, `04` `3,353`, `0` errors/warnings, `542.9 KB` initial JS gzip).
- **2026-12-20 (Wave 2A — `WateryJS` Pilot & Native TSL Offshore Water Optics):** Evaluated `maxliebscher/WateryJS` (`v0.8.4` `wateryjs/offshore`, MIT): not published on `registry.npmjs.org` (`E404`), `wateryjs/src/offshore/` spans 23 files (`236 KB` raw), statically imports legacy `ShaderMaterial` from `'three'` alongside `wgslFn`, allocates 9-layer FFT `DataArrayTexture`s, and owns a camera-centered infinite grid (`fog = false`) incompatible with baked station-kit coastline polygons (`StationKitMaterials` `roadCode === 2`). Chose **native TSL port** (`0` new npm deps, `0 B` added to `public/textures/`, `546.8 / 550.0 KB` initial JS gzip): world-anchored (`worldXZ()`, `7200 m` exact wrap) 6-band domain-warped directional dispersion waves, grazing-angle normal clamping, distance-filtered capillary ripples, weather/wind/calm-bay/overcast damping, backlit emerald wave-crest scatter, lacy crest foam, and live shared uniform sync powering BOTH open-line `FjordWaterPlane` + Jiangnan canals AND station-kit coastal/harbor/river polygons (`istanbul-marmaray`, `baku-central`, `izmit`, etc.). Muted WebGPU results (`0` console/page/WGSL errors, `geoΔ = 0 / texΔ = 0` on kit eviction): `istanbul-marmaray` `45.0 fps / p95 33.4 ms / 134 draws`, `baku-central` `44.8 fps / p95 33.4 ms / 154 draws`, `Danube s=881,720` `41.7 fps / p95 33.4 ms / 113 draws` (up from `37.5 fps / p95 49.9 ms`). Evidence: historical verification.
- **2026-12-20 (`feat-hokkaido-regional-houses`, supersedes Draft #315):** Built sculpted Blender 5.3 Hokkaido vernacular houses (`hokkaido-house-flat.glb` `86.7 KB` / `3,172` tris, `hokkaido-house-gable.glb` `88.8 KB` / `3,212` tris, `-2.8 m` concrete plinth, winter `genkan` vestibule, FF heater flue & exterior kerosene tank, `0` new textures) replacing Swiss chalets across Hokkaido settlements, outskirts farmhouses, and `jp-concourse` station stops while keeping Alps chalets untouched. Evidence: historical verification.
- **2026-12-20 (Wave 2D — Initial JS Headroom, Window/Jiangnan Tris & `240 m` Grass Continuity):**
  - Moved `WorldStreamer`, `CameraRig`, `BloomNode`, and `FXAANode` behind parallel lazy `import()` boundaries in `Engine.init()`, cutting initial JS from **`545.1 KB` → `463.0 KB` gzip** (`-82.1 KB` gz reclaimed; `index` chunk `227.5 → 145.3 KB` gz; `87.0 KB` headroom under the `550 KB` cap, zero added boot latency).
  - Upgraded `BladeGrassField` (`576 m` grid, `MAX_DISTANCE_M = 240 m`, `LEAD_M = +72 m` forward bias, `180–240 m` exponential taper + behind-camera blind-spot trim, terrain PBR meadow color match, full near `detail 4 / density 9`, zero extra blade budget) and `GroundCoverRing` (full `50`-tri near grass `|lat| < 22 m` & `80`-tri shrubs preserved, lean `4`-tri `NearFieldGrassTuftsFar` `|lat| >= 22 m` + `240 m` continuity ring, zero-alloc per-instance 6-plane frustum culling, `REGION_PALETTE_UNIFORMS.uGrassTint` match); kept `TreeJsForestLayer` `40/120` LOD intact across all views.
  - Measured muted WebGPU verification (zero near-object cuts): **10/10 Jiangnan shots `<= 850k` tris & `44.8–45.4 fps`, `max <= 33.5 ms`, `float 0`** (`window-left` `1,012k → 748k` `-26.1%`, `window-right` `966k → 640k` `-33.8%`, `window-dusk` `1,140k → 821k` `-28.0%`, `border-in` `1,053k → 726k`, `border-out` `1,103k → 765k`, `window-glass` `1,047k → 737k`, `cabin-night` `1,012k → 749k`). Evidence: historical verification.
- **2026-12-20 (Wave 3B — TSL Wet-Window Rain Streaks, Condensation & Cozy Beverage Steam):** Evaluated `three-fluid-fx@0.1.0` (MIT, `838 KB` unpacked on npm): cursor-driven WebGL `ShaderMaterial` / render-target ping-pong fluid solver (`peerDep three >= 0.183.0`), violating `AGENTS.md` Rule #1 (pure WebGPU/TSL) and adding unnecessary bundle/FBO overhead without train-kinematics coupling. Chose **zero-texture, zero-dependency native WebGPU/TSL** (`src/train/windowWeatherFx.ts` wired into `TrainMaterials.ts`, `TrainConsist.ts`, `CarriageBuilder.ts`): `+0.0 KB` initial JS gzip delta (`463.1 / 550.0 KB`), `0 B` added to `public/models/` (`8.01 / 10.00 MB`) and `public/textures/` (`3.61 / 4.00 MB`), `0` extra draw calls. Adds orthonormal carriage-metric `(positionLocal.z, positionLocal.y)` procedural raindrop beads + tapered rivulet streaks tilted continuously by train speed & reversal (`0°` vertical gravity at `0 km/h` → swept-back slipstream at `185 km/h`, tunnel-masked), subtle lower-sill condensation fog (`uv().y -> 1.0` verified across all 4 coach GLBs) strictly `0` in dry clear weather (`wetness <= 0.22`), and crossed single-draw-call cozy tea/coffee steam wisps enhanced when `wetness > 0.25` or cabin is warm/dusk/night. Muted WebGPU verification (`0` console/page/WGSL errors, Web Audio strictly muted): dry clear baseline untouched (`wet=0.04`, `161 draws`, `530k tris`, `uRainGlass=0 / uWindowCondensation=0`), rainy cruise (`wet=0.92`, `185 km/h`, `157 draws`, `529k tris`, `34.8 fps` post-jump settle), rainy dusk tea (`159 draws`, `536k tris`), rainy standstill at Zurich HB (`0 km/h`, `44.9 fps / p95 33.4 ms / max 33.4 ms`, `187 draws`). Evidence: historical verification.
- **2026-12-23 (Zürich–Sargans, measured land beside an open line):** `legScape.ts` replaces the general terrain with cross-sections from `tools/station-refs/legscape.py` (26 KB for 80 km). Lessons:
  - Take lake levels from the map by lake name. The height tiles are metres off on water.
  - Far from the line, blend all about equally near stretches of the line (`spreadLevel`). The nearest point jumps on the inner side of a bend and cuts a cliff.
  - Let the forest, villages, fences and crags read the same land cover. Turn off the generic viaduct, tunnel and snow shed of that leg.
  - The survey lists the space under a wide road bridge as a tunnel. A tunnel under 60 m gets no hill.
  - Measured mountains need `uFarRelief`; the horizon fog else turns the far ridge paler than the horizon band behind it.
  - The ground grid of a kit ends at 9 or 10 km. In a wide valley that gives a flat, sea-like horizon: run `farskyline.py`. It writes `skyline.mountains`, and the city ring draws the higher of the ground and the mountains. Seven stations with a 10 km ground file never read `skyline.terrain`, so do not write far ridges there. Run `node tools/station-packs/bake.mjs` before you look: `npx vite` alone shows the old pack.
  - A small town needs `gardenCover` (0.3) in its kit file, else its open ground is paving.
  - The towns on a measured line are the real OSM houses (`legtowns.py`, `LegTowns.ts`) in the facade material of the kits, one mesh per 3 km. The city then thins out as the map does, at fewer draw calls than the model villages it replaced.
  - Blade grass must read what the terrain shader paints (`roadSplatGrassShare`), else it grows on the roads. After a jump wait for the kit (about 10 s) before you judge the grass.
  - Sample far points with `evaluateWorldSurface`, not `evaluateCorridorPoint`: the second one trusts the given lateral.
- **Open Gap — Station-City Cruise Triangle Cap (`verify:visual` Zürich `s=240..315`):** Open-line & Jiangnan window shots are cleanly under `850k` tris (`582k–821k`); read-only live WebGPU breakdown at Zürich `s=280` (`1,351k` rendered / `1,396k` visible window, `1,202k` rendered / `1,216k` visible exterior) identifies top offenders: unchunked kit roads (`StationKit_zurich-hb_roads` `143.9k` + `roads_outer` `85.3k` = `229.3k`, `247.9k` with markings), Ring B near chunks (`163.8k` + `Bfar` `22.9k` + `600` lamps `21.6k`), Terrain 3-ring (`118.7k`, Ring 2 `80k`), 6-car parked TGV-M (`110.3k`), consist (`134k–359k` incl. 2 LOD0 neighbors `~125k` + `24.5k` armchairs), `YardSleepers` (`29.9k`), and `zurich-hb.hero.glb` (`27.9k`). Top-3 non-destructive reductions (`~400k+` tris -> `< 850k`): (1) drop `roads_outer` (`-85k`) when Road Stage B2 SDF is active + chunk inner `roads` for frustum culling (`-75–105k`), (2) distance LOD for parked trains `> 120 m` (`-85k`), (3) tighter `STATION_KIT_B_LOD_M` + window neighbor coach LOD / `YardSleepers` distance cap (`-130–180k`).
- **Open Gap — Regional Vernacular Art Packs:** Resume `hokkaido` (PR #315) and expand Wave 2–5 regional buildings/barns/fences/hedgerows/utility poles (PNW, US East, Anatolia, Kazakh Steppe) under `RegionAssetStreamer.ts`.
