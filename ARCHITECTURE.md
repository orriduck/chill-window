# Chill Window 2.0 — Master Architecture

Chill Window 2.0 is a serene, atmospheric globe-trotting scenic railway experience ("Non-Horror Snowpiercer") built as a unified WebGPU/TSL 3D world with zero `clearDepth()` foreground cheats.

## Two Interlocking Pillars

1. **A Real 3D Articulated Multi-Car Blender Train with a Complete Living Interior (`src/train/`, `public/models/train/`, `public/models/interior/`)**
   - 4 articulated sculpted Blender 5.3 carriages aligned bogie-by-bogie along the curved 3D railway spline: Lead Streamlined Locomotive (`locomotive.glb`), Car 1 Panorama Observation Lounge (`coach-lounge.glb`), Car 2 Dining & Cafe Salon (`coach-cafe.glb`), and Car 3 Rear Observation Tail Car (`coach-tail.glb`).
   - Sculpted Blender interiors (`armchair`, `lounge-table`, `parlor-stove`, `table-lamp`, `tea-service`, `cafe-counter`, `cafe-stool`, `curtain-panel`) with **3 live persisted interior themes** (`orient-walnut`, `nordic-birch`, `alpine-slate` in `cabinThemes.ts`), **6 sculpted spring-animated cozy props** (`prop-gramophone`, `prop-sketchbook`, `prop-blanket`, `prop-lantern`, `prop-fern`, `prop-spyglass` in `cabinProps.ts`), and **direct 3D raycast click interaction** (`CabinInteraction.ts`).
   - Overland-grade dynamic cutaway (`roof`, `wall_left`, `wall_right`, `window_left`, `window_right`) obeying the strict opaque-when-closed contract (`opacity >= 0.99 => transparent = false, depthWrite = true`), paired with `O(1)` interior furniture culling in `exterior` mode, static PBR trim consolidation (`consolidateUntexturedStaticMeshes`), and pooled catenary pole anti-occlusion in `cabin` view.
   - Permanently mounted interior `PointLight`s with zero runtime add/remove and strict floor clearance (`lightY - distance > 0`) to prevent under-chassis light leaks.
   - Real TSL window glazing shader combining Fresnel sky reflections, weather/stove frost condensation rim, and dusk/night interior amber glow.

2. **An Infinite 3D Curved Global Railway World with Overland-Grade Landscape Density & Blender Dioramas (`src/world/`, `src/stations/`, `public/models/`)**
   - Parametric continuous 3D railway spline (`WorldSpline`) with double-precision floating-origin recentering, curve banking, viaduct spans, and `sampleTerrainMeshSurfaceHeight` exact triangle-surface elevation matching so zero trees or granite crags ever bury or float.
   - **Global Pooled Corridor & Stratified Terrain (`WorldStreamer`)**: Continuous merged corridor terrain & ballast, pooled twin steel rails, catenary wire, sleepers, merged catenary masts, snow fences, and 2 sculpted Blender granite crag variants (`boulder-crag-a/b.glb`), plus multi-scale triplanar granite strata, forest-duff/moss/heather relief, sparkling snow drifts, wet shorelines, and Beer-Lambert fjord/river/frozen lake water.
   - **3-Tier GPU-Instanced Forest LOD (`ForestLodSystem`)**: 5 baked 2-mesh (`trunk` + `canopy`) multi-species tree GLBs (`nordic-spruce`, `scots-pine`, `autumn-maple`, `silver-birch`, `tundra-pine`) + 15 botanical alpha-cutout WebP foliage & bark PBR maps (`public/textures/foliage/`), streamed across Near Shadowed (`<= 55m`), Near Unshadowed (`55–130m`), Mid textured clusters (`96–520m`), and Far 3-card radial impostors (`440–1580m`) with `tslScreenIgn` screen-space dithered transitions, TSL wind sway, root moss AO, and upper-bough snow accumulation (`5,000–8,200+` active trees).
   - **Near-Field Ground Cover, Valley Mist & Contact AO**: 2-draw-call streaming corridor `GroundCoverRing` (10-blade grass/sedge tufts & 16-sprig alpine juniper/heather/bracken clusters), 1-draw-call drifting TSL `ValleyMistSystem` with Rayleigh/Mie forward sun scattering, and 1-draw-call rounded-box SDF `ContactAOSystem` grounding every station house, platform, chalet, landmark, bench, luggage trolley, and traveler.
   - **Blender World Structures & Postcard Station Dioramas (`WorldStructures`, `StationBuilder`)**: Sculpted Blender `station-house`, `station-canopy-bay` (king-post truss + double-sided vintage clock), `station-bench`, `luggage-cart`, 3 editorial winter-coat travelers (`passenger-a/b/c`), `chalet-a/b`, `boathouse`, `lighthouse`, `observatory`, `tunnel-portal`, and animated `level-crossing`, all batched via `consolidateUntexturedStaticMeshes` + `mergeStaticMeshesByMaterial` with strict `< 240m` shadow-caster culling.

## Blender 5.3 Asset Foundry & Rendering Efficiency (`tools/asset-studio/`, `src/core/Assets.ts`)

- **Offline Pipeline**: Blender 5.3 Python generators (`foundry_common.py`, `build_train.py`, `build_interior.py`, `build_world_assets.py`, `build-foliage-textures.py`) + 2-mesh tree baker (`bake-trees.mjs`) + `@gltf-transform` optimizer (`optimize-assets.mjs`: `dedup`, `prune`, `meshopt`, `cwebp`, external foliage URI injection) producing **39 GLBs (`4.07 MB`)** + **15 WebP PBR textures (`182.8 KB`)**.
- **Runtime Loader**: `GLTFLoader` + `MeshoptDecoder` + `SharedTextureCache` + `dequantizeLoadedScene()` + shared `AssetRegistry` NodeMaterial cache + PBR trim consolidation keeping active draw calls `<= 220` (`avg 193`, `max 217` across all 8 views at locked 60 FPS) with live telemetry via `engine.getVisualDiagnostics()`.

## Rendering & Atmosphere Stack (`src/core/`, `src/atmosphere/`)

- **Renderer**: `THREE.WebGPURenderer` (`three/webgpu` + `three/tsl` only; zero legacy GLSL `ShaderMaterial`) with automatic `forceWebGL` fallback when WebGPU is unavailable, `THREE.AgXToneMapping`, and DPR clarity tiers (`1.0× / 1.5× / 2.0×`).
- **Post-Processing**: TSL `RenderPipeline` with 4× MSAA `pass(scene, camera, { samples: 4 })`, half-resolution soft-knee Bloom (`0.5` scale, time-of-day dynamic threshold/strength), and post-tonemap `fxaa(renderOutput(combined))`, with a 3-tier fallback ladder.
- **Shadows**: 3-cascade WGSL-safe `RailCSMShadowNode` (`[35m, 120m, 300m]`) with branchless uniform-control-flow cascade cross-fading and per-cascade light-space texel-grid snapping (zero shadow shimmer in motion).
- **Lighting & Sky**: 4 pre-baked PMREM IBL presets (`noon`, `golden`, `overcast`, `night`) smoothly blended via `scene.environmentNode`, TSL sky dome with Mie solar disc, drifting clouds, night stars, and seamless 3D harmonic multi-band Nordic aurora ribbons (computed purely in unit 3D direction `(dir.x, dir.y, dir.z)` with zero azimuthal seam), analytical exponential height fog + Rayleigh/Mie aerial perspective, 360° layered distant mountain rings, and wrapped camera-relative snowfall & rain streaks.

## Camera, Audio & Nordic Editorial UI

- **Camera (`src/camera/CameraRig.ts`)**: `camera-controls` with smooth crane-arc transitions across 4 views (`window`, `cabin` cutaway orbit, `exterior` chase orbit, `platform` 3/4 station diorama vantage).
- **Audio (`src/audio/Soundscape.ts`)**: Pure native Web Audio API (zero external audio files), strictly muted on boot, combining rolling wheel bed, VVVF traction & regenerative braking inverters, speed-timed rail-joint clacks, pneumatic brake hiss, two-tone station chime, weather wind, and **4 generative Cabin Radio moods** (`rails-only`, `nordic-piano`, `warm-rhodes`, `fireside-cello` with hearth crackle when the parlor stove is lit), mixed with independent `Rails & Weather` and `Cabin Radio` volumes through a shared interior `BiquadFilterNode` acoustic muffle.
- **UI (`src/ui/`, `src/styles/`, `src/systems/focusJourney.ts`)**: Overland Phase 21 Nordic editorial tokens (`#f6f3ec` warm archival ivory, system serif + sans, zero Google Fonts CDN, borderless floating typography with 3-layer shadows, `>95%` unobstructed canvas, `.nordic-sheet` frosted glass strictly for mutually-exclusive secondary drawers: `Time & Weather`, `Sound`, `Route Atlas` 5-biome loop modal, and `Menu` with optional `Focus Journey` timer).

## Deployment

- Deployed as Cloudflare Workers Static Assets via `wrangler.jsonc` (`name: "chill-window"`, `assets.directory: "./dist"`, SPA fallback, immutable `/assets/*` caching in `public/_headers`).
