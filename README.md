# Chill Window 2.0

A serene, atmospheric 3D globe-trotting scenic railway focus experience built with **Three.js WebGPU / TSL**, **React 19**, **Zustand**, and **pure native Web Audio API**.

Sit beside a warm, glowing carriage window as a real 4-car articulated express glides endlessly across 5 curated global biomes, mountain tunnels, viaducts, and live station stops—or peel open the carriage in dynamic cutaway view, customize the living cabin, and tune into the generative cabin radio.

## Highlights

- **WebGPU / TSL Rendering Pipeline**: `THREE.WebGPURenderer` with automatic WebGL 2 fallback, `AgXToneMapping`, 4× MSAA + half-resolution soft-knee Bloom + post-tonemap FXAA, 3-cascade WGSL-safe texel-snapped CSM shadows, 4-preset blended PMREM IBL, seamless 3D multi-band aurora ribbons, analytical exponential height fog, and wrapped camera-relative snowfall/rain.
- **5-Biome Endless Global Railway**: Double-precision floating-origin curved 3D railway spline streaming symmetrically (`±280m` on both sides) through **Nordic Alpine Glacier**, **Fjord Coast & Sea Cliffs**, **Autumn Maple & Pine Valley**, **Lantern Mountain Towns & Tunnels**, and **Aurora Tundra & Solstice Steppe**.
- **Articulated 4-Car Living Train**: Lead streamlined locomotive, Panorama Observation Lounge, Dining & Cafe Salon, and Rear Observation Tail Car with Overland-grade dynamic cutaway, 3 persisted live interior themes (*Orient Walnut*, *Nordic Birch*, *Alpine Slate*), 6 toggleable cozy props, and direct 3D click interaction on lamps, parlor stove, curtains, and tea service.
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
npm run typecheck         # TypeScript strict check
npm run build             # Production Vite bundle
npm test                  # Vitest unit test suite
npm run check:budgets     # Bundle size, retired library, CDN font & Wrangler config gate
npx wrangler deploy --dry-run  # Verify Cloudflare Workers Static Assets packaging
node scripts/verify-visual.mjs # 8-shot headless WebGPU visual self-play
```

## Deployment (Cloudflare Workers Static Assets)

Configured via [`wrangler.jsonc`](wrangler.jsonc) and [`public/_headers`](public/_headers) for Cloudflare Workers Static Assets (`assets.directory = "./dist"`, SPA routing, immutable `/assets/*` caching):

```bash
npm run build
npx wrangler deploy
```

See [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`ROADMAP.md`](ROADMAP.md) for deep technical details.
