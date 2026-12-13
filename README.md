# Chill Window 2.0

A serene, atmospheric 3D globe-trotting scenic railway focus experience built with **Three.js WebGPU / TSL**, **React 19**, **Zustand**, and **pure native Web Audio API**.

Sit beside a warm, glowing Contemporary Modern Nordic carriage window as a real 4-car articulated express glides endlessly across a continuous **12-station, 36 km planetary circumnavigation loop** driven organically by distance to station, seeded multi-patch landforms, local solar longitude time, and regional stochastic weather — with zero manual world switching.

## Highlights

- **12-Station Global Railway Network (`GlobalRailNetwork.ts`)**: Continuous 36 km planetary loop connecting **Zurich Alpenbahnhof**, **Bergen Fjordterminal**, **Edinburgh Waverley North**, **New York Hudson Central**, **Banff Rockies Summit**, **Bering Skybridge Gate**, **Kamchatka Boreal Halt**, **Sapporo Kita-Terminal**, **Lanzhou Silk-Road Hub**, **Samarkand Steppe Crossing**, **Istanbul Bosphorus Arch**, and **Vienna Danube West** via grounded contemporary civil-engineering intercontinental links (*Bering Strait Cable-Stayed Bridge*, *Sakhalin–Hokkaido Causeway*, *Bosphorus Maritime Bridge*, *North Atlantic Rail Tunnel*).
- **Organic Multi-Patch Natural Terrain Collage (`TerrainPatchField.ts`)**: C1-smooth seeded landform composer blending **Woodland**, **Alpine Mountain**, **Wetland Marsh** (standing dark bog pools, cattail reeds & luminous mist), **Riparian River-Forest** (reflective riverbanks & weeping willows), **Open Steppe**, and **Coastal Strait** simultaneously along and across both sides of the track — plus smooth distance-to-station settlement progression (`wilderness` → `outskirts` → `village/town/city/arctic-hub approach` → `station`).
- **Planetary Solar Time, Stochastic Weather & Sculptural Lighting (`GlobalClimateClock.ts`)**: Real longitude-aware local solar time (`(UTC + lon / 15) mod 24`), latitude-aware solar elevation arcs, smooth Markov regional weather (`clear`, `mist`, `rain`, `snow`), sculptural sun-vs-indigo shadow lighting, weather-reactive TSL surface wetness (`uWetness`) and snow accumulation (`uSnowCover`), and warm 2700K indirect interior lighting response.
- **Contemporary Modern Nordic Rail Design & 55-GLB Blender 5.3 Asset Foundry**: **55 Meshopt/WebP GLB assets (`4.67 MB <= 10 MB`)** plus **15 foliage/bark WebP PBR maps** covering the sleek aerodynamic Modern Nordic Express locomotive & panoramic ribbon-glass coaches with recessed 2700K linear cove LEDs, authentic Nordic **Sleeper Berth** alcoves (`sleeper-berth.glb`), Scandinavian oak furniture & modern cozy props, **5 distinct contemporary regional station architecture styles** (`nordic-timber`, `european-grand`, `metropolitan-artdeco`, `east-asian-modern`, `arctic-modern`), mid-rise urban city blocks, marsh reeds, cable-stayed bridge pylons, modern electric crossover car, and 6 baked 2-mesh tree species (including `riparian-willow`).
- **Overland-Grade Rendering Efficiency**: Locked **60 FPS** and **`<= 220` draw calls** via 3-tier GPU-instanced `ForestLodSystem` (`tslScreenIgn` dithered handoffs), pooled `GroundCoverRing` (with single-draw-call wetland marsh reeds), 1-draw-call `ValleyMistSystem`, 1-draw-call `ContactAOSystem`, and `consolidateUntexturedStaticMeshes` PBR trim batching.
- **Zero-Switch Immersion & Read-Only Global Rail Atlas**: Zero manual biome/station-jump/time/weather switch controls in UI; read-only frosted **Global Rail Atlas** schematic showing live coordinates, solar time, weather, active landforms, and ETA alongside optional **Focus Journey** timer (`15m / 25m / 45m / 60m`) and pure native Web Audio **Cabin Radio**.

## Keyboard & Interaction

| Key / Action | Effect |
| --- | --- |
| `1` / `2` / `3` / `4` | Switch view: **Window** · **Cabin** · **Exterior** · **Platform** |
| Click interior object (`Window` / `Cabin`) | Toggle Table Lamps, Hearth Stove, Linen Curtains, or pour fresh Tea steam |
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
npm run assets:build           # Rebuild all 55 Wave 1 + Wave 2 Blender 5.3 GLBs & WebP foliage maps
npm run typecheck              # TypeScript strict check
npm run build                  # Production Vite bundle (initial JS gzip <= 550 KB)
npm test                       # Vitest unit test suite (including zero-switch UX invariants)
npm run check:budgets          # Bundle size, 55 GLBs (<= 10 MB), foliage WebPs & Wrangler config gate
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
