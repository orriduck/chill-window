# Chill Window 2.0 — Experience-First Roadmap

## Phase 1 — Foundation, Infinite World, Full-Interior Train & Live Station Stop-Start (Completed)
- Clean root-level Vite + TypeScript + React + Three.js WebGPU/TSL repository & Cloudflare Workers Static Assets config (`wrangler.jsonc`, `public/_headers`, CI budget gate).
- Overland-grade rendering & atmosphere: `WebGPURenderer` + `forceWebGL` fallback, 4× MSAA + half-res Bloom + FXAA `RenderPipeline`, 3-cascade WGSL-safe texel-snapped `RailCSMShadowNode`, 4-preset blended PMREM IBL, TSL SkyDome with clouds/stars/aurora, analytical height fog, 360° distant mountain vistas, and wrapped snowfall/rain precipitation.
- Continuous infinite 3D curved railway spline (`WorldSpline`) with double-precision floating-origin recentering, banking, viaduct spans, and symmetric 360° dual-biome streaming world (**Nordic Alpine Glacier** & **Fjord Coast & Sea Cliffs**).
- Real 3D articulated 4-car express consist (Streamlined Locomotive, Panorama Observation Lounge, Dining & Cafe Salon, Rear Observation Tail Car) with complete warm living interiors, dynamic cutaway walls/roof, TSL frost/glow window glazing, and zero-leak practical lights.
- Live station stop-start choreography (`cruising → approaching → braking → dwelling → departing`) with exact platform alignment, vaulted canopy, animated signal gantry, and grounded Nordic station villages (**Nordlys Glacier**, **Fjordhaven Pier**).
- 4-view `CameraRig` (`window`, `cabin`, `exterior`, `platform`), pure Web Audio `Soundscape` with cabin acoustics, and Nordic editorial minimalist UI.
- Unit tests, bundle/hygiene budget gate, and headless WebGPU visual verification across 5 signature moments.

## Phase 2 — Full 5-Biome Globe Loop, Mountain Tunnels & Rich Station Towns (Planned)
- Expand `BiomeRegistry` from 2 to 5 global scenic biomes:
  1. Nordic Alpine Glacier
  2. Fjord Coast & Sea Cliffs
  3. Autumn Boreal Timberland & Timber Trestles
  4. High-Altitude Red-Rock Canyon & Arch Viaducts
  5. Hokkaido Coastal Snowfields & Hot-Spring Valleys
- Real 3D mountain tunnel portals, carved interior rock/concrete tunnel linings with warm emergency wall sconces, acoustic tunnel reverb/pressure-wave shift in `Soundscape`, and automatic headlamp/interior-glow response.
- Expanded station neighborhoods with unique regional architecture per biome, animated waiting passengers & stationmaster silhouettes, regional crossing bells, and an editorial Route Atlas drawer showing upcoming stops and live progress.

## Phase 3 — Interactive Cabin Customization, Cozy Themes & Production Polish (Planned)
- Interactive cabin atmosphere & customization inside the Lounge, Cafe, and Tail cars (wood/linen palette themes: Nordic Walnut, Birch Frost, Midnight Brass; toggleable tabletop props, raindrop rivulets on windowpanes, subtle fireplace crackle & tea-kettle audio layers).
- Focus timer & quiet Pomodoro session mode seamlessly integrated into station arrivals (optional "Stop at station when focus block ends").
- Postcard / Photo Mode with editorial framing, keyboard-only accessibility pass, mobile/tablet responsive refinement, and production Cloudflare deployment telemetry.
