# Chill Window 2.0 — Master Architecture

Chill Window 2.0 is a serene, atmospheric globe-trotting scenic railway experience ("Non-Horror Snowpiercer") built as a unified WebGPU/TSL 3D world with zero `clearDepth()` foreground cheats.

## Two Interlocking Pillars

1. **A Real 3D Articulated Multi-Car Train with a Complete Living Interior (`src/train/`)**
   - 4 articulated carriages aligned bogie-by-bogie along the curved 3D railway spline: Lead Streamlined Locomotive, Car 1 Panorama Observation Lounge, Car 2 Dining & Cafe Salon, and Car 3 Rear Observation Tail Car.
   - Real architectural interiors built in warm Nordic materials with **3 live persisted interior themes** (`orient-walnut`, `nordic-birch`, `alpine-slate` in `cabinThemes.ts`), **6 toggleable spring-animated cozy props** (*Brass Gramophone*, *Open Travel Sketchbook*, *Folded Wool Blanket*, *Window Storm Lantern*, *Potted Alpine Fern*, *Brass Spyglass* in `cabinProps.ts`), and **direct 3D raycast click interaction** (`CabinInteraction.ts`) on table lamps, parlor stove, linen curtains, and tea/coffee service.
   - Overland-grade dynamic cutaway (`roof`, `wall_left`, `wall_right`, `window_left`, `window_right`) obeying the strict opaque-when-closed contract (`opacity >= 0.99 => transparent = false, depthWrite = true`) so exterior shells never depth-fight fog or fjord water, paired with camera-corridor catenary pole anti-occlusion in `cabin` view.
   - Permanently mounted interior `PointLight`s with zero runtime add/remove and strict floor clearance (`lightY - distance > 0`) to prevent under-chassis light leaks.
   - Real TSL window glazing shader combining Fresnel sky reflections, weather/stove frost condensation rim, and dusk/night interior amber glow.

2. **An Infinite 3D Curved Global Railway World with Live Station Stops (`src/world/`, `src/stations/`)**
   - Parametric continuous 3D railway spline (`WorldSpline`) supporting arbitrary travel distance `s >= 0`, smooth curvature (`R >= 260m`), gentle elevation undulations, curve banking (cant), viaduct spans, and guaranteed straight/level zones around every station (`±180m`).
   - Seamless double-precision floating-origin recentering so GPU vertex positions always stay within `±500m`, eliminating float32 jitter forever.
   - Symmetric 360° chunk streaming (`WorldStreamer` + `WorldStructures`) spanning `±280m` laterally on both sides of the track and `-420m..+960m` longitudinally, featuring procedural PBR + TSL micro-detail terrain (wind-rippled snow micro-normals, craggy stratified granite cliffs, wet shorelines), weathered ashlar masonry stone-arch viaducts, riveted steel/timber Warren truss bridges, carved granite mountain tunnels with warm sconces, timber snow-sheds, animated railway level crossings, Beer-Lambert fjord/river/frozen lake water, organic 5-species foliage (`FoliageLibrary`), and regional landmarks (headland lighthouse, boathouses, farmhouses, arctic observatory).
   - Full 5-biome endless globe loop (`BiomeRegistry`) cycling seamlessly across **Nordic Alpine Glacier**, **Fjord Coast & Sea Cliffs**, **Autumn Maple & Pine Valley**, **Lantern Mountain Towns**, and **Aurora Tundra & Solstice Steppe** with 350 m transitions and one-click route jumps in the frosted Menu drawer.
   - Live station choreography (`StationMotion`: `cruising → approaching → braking → dwelling → departing`) with exact platform alignment at all 5 named stops (**Nordlys Glacier**, **Fjordhaven Pier**, **Karelia Valley**, **Aurelia Terrace**, **Solstice Summit**), each featuring a postcard-grade diorama (timber-truss canopy with volumetric lamp halos, clapboard station house with Contact AO & muntin windows, bundled waiting passengers, clock, signal gantry, and hillside Nordic village).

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
