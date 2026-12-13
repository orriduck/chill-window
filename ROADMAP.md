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

## Phase 3 — Living Cabin Themes & Interaction, Generative Cabin Radio, Route Atlas & Production Polish (Completed)
- **Visual Micro-Fixes**: Aligned Nordic station house entrance porch strictly to the center doorway (unobstructed glowing side windows), rewrote night aurora curtains strictly in seamless 3D sky-direction space (eliminating azimuthal wrap seam), and added camera-to-carriage catenary pole anti-occlusion in `cabin` cutaway view.
- **Living Cabin Themes, Direct 3D Interaction & 6 Cozy Props (`cabinThemes.ts`, `cabinProps.ts`, `CabinInteraction.ts`)**:
  - 3 instant live interior architectural themes persisted to `localStorage`: **Orient Walnut**, **Nordic Birch**, and **Alpine Slate**.
  - Direct 3D raycast click & hover interaction in `window` and `cabin` views on table lamps, parlor stove (toggling heat & window defrost), linen curtains, and tea/coffee service (fresh rising steam ritual) without interfering with camera drags.
  - 6 persisted toggleable cozy props with smooth spring-pop animation: *Brass Gramophone*, *Open Travel Sketchbook*, *Folded Wool Blanket*, *Window Storm Lantern*, *Potted Alpine Fern*, and *Brass Spyglass*.
- **Pure Native Web Audio Generative Cabin Radio (`Soundscape.ts`)**: 4 selectable soundscape moods (`rails-only`, `nordic-piano`, `warm-rhodes`, `fireside-cello` + parlor hearth crackle) with independent `Rails & Weather` and `Cabin Radio` volume sliders, strictly muted on boot and routed through the shared interior low-pass acoustic filter.
- **Minimal Nordic Route Atlas & Optional Focus Journey (`RouteAtlasModal.tsx`, `focusJourney.ts`)**:
  - Frosted `.nordic-sheet` SVG 5-biome global loop map displaying live train position, all 5 named stations, distance to next stop, and one-click Cruise / Platform jumps.
  - Optional Focus Journey timer (`15m / 25m / 45m / 60m`, off by default) coordinating a gentle station arrival right as the focus block finishes, with a whisper-quiet countdown beside the speed readout.
- **Production Readiness**: Full 8-shot headless WebGPU visual verification, expanded Vitest suite, lean bundle budget gate, and verified Cloudflare Workers Static Assets dry-run packaging.
