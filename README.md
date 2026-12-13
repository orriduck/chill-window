# Chill Window 2.0

A serene, atmospheric 3D globe-trotting scenic railway focus experience built with **Three.js WebGPU / TSL**, **React 19**, **Zustand**, and **pure native Web Audio API**.

Sit beside a warm, glowing carriage window as a real 4-car articulated express glides endlessly across 5 curated global biomes, mountain tunnels, viaducts, and live station stops—or peel open the carriage in dynamic cutaway view, customize the living cabin, and tune into the generative cabin radio.

## Highlights

- **WebGPU / TSL Rendering Pipeline**: `THREE.WebGPURenderer` with automatic WebGL 2 fallback, `AgXToneMapping`, 4× MSAA + half-resolution soft-knee Bloom + post-tonemap FXAA, 3-cascade WGSL-safe texel-snapped CSM shadows, 4-preset blended PMREM IBL, seamless 3D multi-band aurora ribbons, analytical exponential height fog, and wrapped camera-relative snowfall/rain.
- **5-Biome Endless Global Railway**: Double-precision floating-origin curved 3D railway spline streaming symmetrically (`±280m` on both sides) through **Nordic Alpine Glacier**, **Fjord Coast & Sea Cliffs**, **Autumn Maple & Pine Valley**, **Lantern Mountain Towns & Tunnels**, and **Aurora Tundra & Solstice Steppe**.
- **Blender 5.3 Asset Foundry & Meshopt/WebP Pipeline**: 39 sculpted Blender 5.3 GLB assets (`4.07 MB` total, budget `<= 10 MB`) plus 15 botanical foliage & bark WebP PBR maps (`182.8 KB`) covering the 4-car hero express, complete cabin furniture & 6 cozy props, timber station houses, king-post truss canopies, sculpted winter-coat Nordic travelers, chalets, lighthouse, boathouse, observatory, cut-stone tunnel portals, animated level crossings, granite crags, and 5 baked 2-mesh tree species.
- **Overland-Grade Landscape Density & Rendering Efficiency**: 3-tier GPU-instanced Forest LOD (`ForestLodSystem`, `5,000–8,200+` active trees with `tslScreenIgn` screen-space dithered handoffs, wind sway & top-bough snow), 2-draw-call streaming near-field ground cover (`GroundCoverRing`), single-draw-call ground-hugging TSL valley/fjord mist (`ValleyMistSystem`), single-draw-call rounded-box SDF Contact AO (`ContactAOSystem`), PBR trim consolidation & pooled corridor buffers keeping active draw calls `<= 220` (`avg 193`, `max 217`) at locked 60 FPS!
- **Live Station Stop-Start Choreography**: Smooth S-curve arrival, dwell, and departure across 5 postcard station dioramas (*Nordlys Glacier*, *Fjordhaven Pier*, *Karelia Valley*, *Aurelia Terrace*, *Solstice Summit*) plus a frosted **Route Atlas** modal and optional **Focus Journey** timer (`15m / 25m / 45m / 60m`).
- **Pure Native Web Audio Soundscape & Cabin Radio**: Zero external audio files, strictly muted on boot, synthesizing rails, traction/braking, rail-joint clacks, pneumatic air brakes, station chimes, weather wind, and 4 generative Cabin Radio channels (*Rails & Weather*, *Nordic Piano*, *Warm Rhodes*, *Fireside Cello*).

## Keyboard & Interaction

| Key / Action | Effect |
| --- | --- |
| `1` / `2` / `3` / `4` | Switch view: **Window** · **Cabin** · **Exterior** · **Platform** |
| Click interior object (`Window` / `Cabin`) | Toggle Table Lamps, Parlor Stove, Linen Curtains, or pour fresh Tea steam |
| Drag / Scroll | Freelook (`Window`) or smooth orbital camera (`Cabin` / `Exterior` / `Platform`) |
| `R` / Double-click | Recenter camera |
| `M` | Toggle Sound |
| `Esc` | Close active popover or modal |

## Local Development

```bash
npm install
npm run dev
```

## Verification Gates

```bash
npm run assets:build      # Rebuild all 39 Wave 1 + Wave 2 Blender 5.3 GLBs & WebP foliage maps
npm run typecheck         # TypeScript strict check
npm run build             # Production Vite bundle (initial JS gzip <= 550 KB)
npm test                  # Vitest unit test suite
npm run check:budgets     # Bundle size, 39 GLBs (<= 10 MB), foliage WebPs & Wrangler config gate
npx wrangler deploy --dry-run  # Verify Cloudflare Workers Static Assets packaging
node scripts/verify-visual.mjs # 8-shot headless WebGPU visual & 24-frame performance verification
```

## Deployment (Cloudflare Workers Static Assets)

Configured via [`wrangler.jsonc`](wrangler.jsonc) and [`public/_headers`](public/_headers) for Cloudflare Workers Static Assets (`assets.directory = "./dist"`, SPA routing, immutable `/assets/*` caching):

```bash
npm run build
npx wrangler deploy
```

See [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`ROADMAP.md`](ROADMAP.md) for deep technical details.
