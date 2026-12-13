# Chill Window 2.0 — Experience-First Roadmap

## Phase 1 — Foundation, Infinite World, Full-Interior Train & Live Station Stop-Start (Completed)
- Clean root-level Vite + TypeScript + React + Three.js WebGPU/TSL repository & Cloudflare Workers Static Assets config (`wrangler.jsonc`, `public/_headers`, CI budget gate).
- Overland-grade rendering & atmosphere: `WebGPURenderer` + `forceWebGL` fallback, 4× MSAA + half-res Bloom + FXAA `RenderPipeline`, 3-cascade WGSL-safe texel-snapped `RailCSMShadowNode`, 4-preset blended PMREM IBL, TSL SkyDome, analytical height fog, 360° distant mountain vistas, and wrapped snowfall/rain precipitation.
- Continuous infinite 3D curved railway spline (`WorldSpline`) with double-precision floating-origin recentering, banking, viaduct spans, and symmetric 360° streaming world.
- Real 3D articulated 4-car express consist with complete warm living interiors, dynamic cutaway walls/roof, TSL frost/glow window glazing, and zero-leak practical lights.
- Live station stop-start choreography (`cruising → approaching → braking → dwelling → departing`), 4-view `CameraRig`, pure Web Audio `Soundscape`, and Nordic editorial minimalist UI.

## Phase 2 — Visual Craft Elevation (Overland Phase 21 Bar), Full 5-Biome Globe Loop, Tunnels & Postcard Station Dioramas (Completed)
- **Organic 5-Species Foliage Library (`FoliageLibrary.ts`)**: Replaced primitive cones with organic swept-tube trunks, root flare, and 3D-cupped alpha-tested foliage spray fronds with domed sculptural normals, TSL wind sway, and snow-draped boughs (Nordic Spruce, Coastal Scots Pine, Autumn Crimson/Amber/Gold Maple, Silver Birch, Alpine Tundra Pine).
- **Procedural PBR & TSL Craft (`proceduralPbr.ts`, `WorldStreamer.ts`)**: Tileable procedural Albedo + Normal + Roughness sets (weathered ashlar masonry, Nordic timber clapboard, weathered platform deck, wind-rippled snow micro-normal & sparkle, conifer/birch bark, multi-pane muntin windows), domain-warped craggy granite cliff strata & organic snow-line blending, wet darkened shorelines, and spectral Beer-Lambert fjord/river/frozen mirror lake water.
- **Full 5-Biome Endless Global Loop (`BiomeRegistry.ts`, `WorldStructures.ts`)**:
  1. Nordic Alpine Glacier → **Nordlys Glacier** (craggy snow peaks, snow-draped spruces, masonry stone-arch viaducts)
  2. Fjord Coast & Sea Cliffs → **Fjordhaven Pier** (Beer-Lambert fjord, red-and-white headland lighthouse with rotating beam, shoreline wooden boathouses)
  3. Autumn Maple & Pine Valley → **Karelia Valley** (crimson/gold maples, misty river, riveted steel/timber Warren truss bridge, autumn farmhouses)
  4. Lantern Mountain Towns & Tunnels → **Aurelia Terrace** (carved granite mountain tunnels with warm wall sconces & interior acoustic tunnel reverb/muffle shift, alpine timber snow-sheds, animated railway level crossings with lowering striped barriers & flashing twin red lights)
  5. Aurora Tundra & Solstice Steppe → **Solstice Summit** (silver birch groves, frozen mirror lake, hilltop arctic observatory dome, vivid multi-band flowing northern aurora curtains)
- **Re-Sculpted Snowpiercer-Inspired Locomotive & Cozy Window Framing**: Smooth beveled `ExtrudeGeometry` aerodynamic prow, flush integrated V-snowplow, recessed cab windshield with warm engineer desk, chrome headlamp housings, detailed coil-spring bogies, and cozy walnut/curtain/brass-lamp/steaming-teacup `window` camera framing.
- **Postcard Station Dioramas & Route Menu**: Clapboard station houses with white corner trim, entry porch & Contact AO, timber-truss canopies with knee-braces & volumetric lamp halos, bundled winter waiting passengers, cinematic 3/4 `platform` camera framing illuminated carriages, and one-click 5-biome route jump in the frosted `Menu` drawer.

## Phase 3 — Interactive Cabin Customization, Focus Session Integration & Production Polish (Planned)
- Interactive cabin atmosphere & palette themes inside the Lounge, Cafe, and Tail cars (Nordic Walnut, Birch Frost, Midnight Brass), animated raindrop rivulets on windowpanes, subtle fireplace crackle & tea-kettle audio layers.
- Quiet Pomodoro / focus session timer integrated organically with station arrivals ("Stop at next station when focus block ends").
- Editorial Postcard Photo Mode with filmic filters, keyboard accessibility refinement, mobile/tablet polish, and production Cloudflare deployment telemetry.
