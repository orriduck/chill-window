# Chill Window 2.0

A serene, atmospheric 3D globe-trotting scenic railway focus experience built with **Three.js WebGPU / TSL**, **React 19**, **Zustand**, and **pure native Web Audio API**.

Sit beside a warm, glowing Contemporary Modern Nordic carriage window as a monumental **16-car (~301 m) articulated GPU-instanced express** glides endlessly across a continuous **12-station, 420 km planetary circumnavigation loop** (~25 min/leg, 310 m full-consist platforms) with **3-ring concentric terrain out to 5.2 km (zero floating trees)**, **shared high-resolution WebP PBR surfaces**, seeded multi-patch landforms, authentic station timezones, and regional stochastic weather — with zero manual world switching.

## Highlights

- **12-Station Global Railway Network (`GlobalRailNetwork.ts`)**: Continuous 36 km planetary loop connecting **Zurich Alpenbahnhof**, **Bergen Fjordterminal**, **Edinburgh Waverley North**, **New York Hudson Central**, **Banff Rockies Summit**, **Bering Skybridge Gate**, **Kamchatka Boreal Halt**, **Sapporo Kita-Terminal**, **Lanzhou Silk-Road Hub**, **Samarkand Steppe Crossing**, **Istanbul Bosphorus Arch**, and **Vienna Danube West** via grounded contemporary civil-engineering intercontinental links (*Bering Strait Cable-Stayed Bridge*, *Sakhalin–Hokkaido Causeway*, *Bosphorus Maritime Bridge*, *North Atlantic Rail Tunnel*).
- **Organic Multi-Patch Natural Terrain Collage (`TerrainPatchField.ts`)**: C1-smooth seeded landform composer blending **Woodland**, **Alpine Mountain**, **Wetland Marsh** (standing dark bog pools, cattail reeds & luminous mist), **Riparian River-Forest** (reflective riverbanks & weeping willows), **Open Steppe**, and **Coastal Strait** simultaneously along and across both sides of the track — plus smooth distance-to-station settlement progression (`wilderness` → `outskirts` → `village/town/city/arctic-hub approach` → `station`).
- **Planetary Solar Time, Stochastic Weather & Sculptural Lighting (`GlobalClimateClock.ts`)**: Real longitude-aware local solar time (`(UTC + lon / 15) mod 24`), latitude-aware solar elevation arcs, smooth Markov regional weather (`clear`, `mist`, `rain`, `snow`), sculptural sun-vs-indigo shadow lighting, weather-reactive TSL surface wetness (`uWetness`) and snow accumulation (`uSnowCover`), and warm 2700K indirect interior lighting response.
- **Unified Concentric World Surface & 3-Ring Terrain (`UnifiedWorldSurface.ts`, `ConcentricTerrainSystem.ts`)**: Single authoritative continuous heightfield feeding Ring 0 high-detail corridor chunks (`±220 m`), Ring 1 quantized mid-field grid (`±1,200 m`), and Ring 2 far-horizon macro-mountains (`±3,800 m`) with triplanar **1024px Alpine Granite**, **Snow Sastrugi**, and **Forest Duff** WebP PBR shading plus triangle-exact slope-compensated root grounding — mathematically enforcing **`floatingTreeCount === 0`** across all 57,000+ audited tree placements.
- **Monumental 16-Car GPU-Instanced Contemporary Swiss / Nordic Panoramic Express (`TrainConsist.ts`)**: 16 articulated cars (~`301 m`) inspired by SBB Giruno / Stadler Smile / Glacier Express — sleek non-wood architectural brushed-aluminum, acoustic wool-felt, and mineral-stone interiors with 3 curated themes (`Alpine Glacier` default, `Obsidian Nightjet`, `Nordic Mist`), lead aerodynamic locomotive, panoramic lounge, salon, sleeper berth coaches, espresso bistro, study conservatory, and rear observation tail — batching all non-active passenger coach exteriors into GPU `InstancedMesh` pools alongside 310 m illuminated station platforms at locked **60.0 FPS**.
- **Shared High-Resolution WebP PBR Material Library & 55-GLB Blender 5.3 Asset Foundry**: **55 Meshopt GLBs (`4.56 MB <= 10 MB`)** authored with **1 m metric UVs** plus **14 shared tileable WebP PBR material families (42 maps, `1.94 MB`)** (including architectural brushed aluminum, mineral stone, ceramic wall cladding, acoustic wool-felt, satin train paint, ashlar stone, concrete, platform deck, alpine granite, snow sastrugi, forest duff) and **15 botanical foliage/bark WebP maps** (`2.15 MB` total textures `<= 4 MB`), loaded once through a WebGPU-safe `SharedTextureCache` with zero extra draw calls.
- **Overland-Grade Rendering Efficiency**: Locked **60 FPS** and **`<= 220` draw calls** via 3-tier GPU-instanced `ForestLodSystem` (`tslScreenIgn` dithered handoffs), pooled `GroundCoverRing` (with single-draw-call wetland marsh reeds), 1-draw-call `ValleyMistSystem`, 1-draw-call `ContactAOSystem`, and `consolidateUntexturedStaticMeshes` PBR trim batching.
- **Zero-Switch Immersion, Swiss/Nordic Cabin Soundscape & Focus Journey**: Zero manual biome/station-jump/time/weather switch controls in UI; read-only frosted **Global Rail Atlas** schematic showing live coordinates, authentic station timezones, weather, active landforms, visited station passport stamps, and smooth ETA alongside optional **Focus Journey** (`15m / 25m / 45m / 60m`) final-60s arrival speed pacing and 100% pure native Web Audio synthesis featuring an **SBB Giruno / Stadler electric traction & regenerative braking inverter sweep**, pressurized cabin HVAC airflow, tunnel pressure-whoosh & cavity resonance, **3-tone Swiss/Nordic station chimes**, pneumatic sliding plug-door foley, tactile cabin interaction foley, and **4 generative Cabin Radio moods**.

## Keyboard & Interaction

| Key / Action | Effect |
| --- | --- |
| `1` / `2` / `3` / `4` | Switch view: **Window** · **Cabin** · **Exterior** · **Platform** |
| `[` / `]` | Cycle in-seat / berth / barstool viewpoints inside active carriage |
| Click interior object (`Window` / `Cabin`) | Toggle Cabin Lamps, Ambient Glow, Motorized Window Shades, pour fresh Tea steam, or select a seat |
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
npm run assets:build           # Rebuild all 33 shared WebP PBR maps, 55 Blender 5.3 GLBs & WebP foliage maps
npm run typecheck              # TypeScript strict check
npm run build                  # Production Vite bundle (initial JS gzip <= 550 KB)
npm test                       # Vitest unit test suite (zero-floating-tree, 16-car consist, PBR & zero-switch UX)
npm run check:budgets          # Bundle size, 55 GLBs (<= 10 MB), 48 textures (<= 4 MB) & Wrangler config gate
npx wrangler deploy --dry-run  # Verify Cloudflare Workers Static Assets packaging
node scripts/verify-visual.mjs # 8-shot headless WebGPU visual, ground-contact audit & 24-frame FPS verification
```

## Deployment (Cloudflare Workers Static Assets)

Configured via [`wrangler.jsonc`](wrangler.jsonc) and [`public/_headers`](public/_headers) for Cloudflare Workers Static Assets (`assets.directory = "./dist"`, SPA routing, immutable `/assets/*`, `/models/*`, and `/textures/*` caching, plus graceful fatal WebGPU/WebGL boot recovery):

```bash
npm run build
npx wrangler deploy
```

See [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`ROADMAP.md`](ROADMAP.md) for deep technical details.
