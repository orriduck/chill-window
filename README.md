# Chill Window 2.0

A serene, atmospheric 3D globe-trotting scenic railway focus experience built with **Three.js WebGPU / TSL**, **React 19**, **Zustand**, and **pure native Web Audio API**.

Sit beside a warm, glowing Contemporary Modern Nordic carriage window as a monumental **16-car (~301 m) articulated GPU-instanced express** glides endlessly across a continuous **190-station, 1:1 real-world railway distance (`44,771 km`) OSM global rail circuit** (~30–60 min per populated overland stop at 160–200 km/h, 23 major world anchor hubs, 310 m full-consist platforms) with **11 pressurized subsea rail tunnels**, **2 uninhabited wilderness overland corridors (`settlementDensity === 0`)**, **8 regional station architectural styles**, **3-ring concentric terrain out to 5.2 km (zero floating trees)**, **shared high-resolution WebP PBR surfaces**, seeded multi-patch landforms, **1:1 real-world IANA local civil clock (`Local Time`)**, **real astronomical solar lighting from live UTC + `(lat, lon)` + day-of-year**, regional stochastic weather, and automatic `localStorage` journey persistence — with zero manual world switching.

## Highlights

- **True European Double-Track Mainline (`双线轨`) & Passing Oncoming Trains (`WorldStreamer.ts`, `WorldStructures.ts`, `PassingTrainSystem.ts`)**: Continuous `4.20 m` parallel twin-track mainline across the entire 3.39 km visible window with widened crushed-granite ballast, 4-rail single-draw-call ribbon, double-track stone viaducts, steel Warren truss bridges, cable-stayed bridges, double-bore mountain tunnels, alpine snow sheds, European steel lattice double-track catenary portal gantries & twin contact wires, C2-smooth island-platform station turnouts, and periodic GPU-instanced oncoming 9-car SBB Giruno trains on Track 2 (`<= 8` draw calls) triggering live aerodynamic Doppler `'oncoming-train'` whooshes.
- **3-Tier Real-Photo Multi-Track Stations & 8 Regional Architectural Styles (`StationBuilder.ts`, `StationYardArchitect.ts`, `TerrainPatchField.ts`)**: Explicit `halt` (Tier 1: strictly 2 mainline tracks, compact shelter in sparse wilderness — *Anadyr Boreal Halt*, *Truckee Sierra Halt*), `regional` (Tier 2: 4 parallel tracks, 2 covered platforms, mid-density towns — *Tbilisi Central*, *Khabarovsk-1*, *Anchorage Depot*), and `hub` (Tier 3: 6 parallel tracks, 3 platforms, parked 6-car neighbor trainset on Track 3, `520 m` approach yard fan-out, dense city skylines), spanning **8 distinct regional station styles**: `swiss-gleishalle` (*Zürich HB*, *Wien Hbf*, *Budapest-Keleti*), `cn-hsr-canopy` (*Lanzhou West*, *Shanghai Hongqiao*, *Beijing South*, *Harbin West*), `jp-concourse` (*Sapporo Station*), `na-brick-hub` (*Vancouver*, *Seattle*, *SFO*, *Chicago*, *NYC*, *Boston*), `victorian-iron` (*Edinburgh Waverley*), `paris-vault` (*Paris Gare de Lyon*), `granite-terminal` (*İstanbul*, *Tbilisi*, *Almaty-2*, *Khabarovsk-1*, *Anchorage*), and `alpine-halt` (*Anadyr*, *Truckee*).
- **190-Station 1:1 Real-World OSM Global Railway Network (`GlobalRailNetwork.ts`)**: Continuous eastbound **`44,771 km` true 1:1 real-distance** planetary loop (`1 m` in engine = `1 m` on Earth, `O(log N)` cumulative distance lookup, zero scaled-loop compression) preserving all **23 major world anchor hubs** (**Zürich HB → Wien Hbf → Budapest-Keleti → İstanbul Marmaray → Tbilisi Central → Almaty-2 → Lanzhou West → Shanghai Hongqiao → Beijing South → Harbin West → Khabarovsk-1 → Sapporo Station → Anadyr Boreal Halt → Anchorage Depot → Vancouver Pacific Central → Seattle King Street → San Francisco Bay (SFO) → Truckee Sierra Halt → Chicago Union Station → New York Moynihan / Penn → Boston South Station → Edinburgh Waverley → Paris Gare de Lyon → Zürich HB**) enriched with **167 authentic intermediate real-world stops** targeting ~30–60 min per populated overland leg, bridged by **11 pressurized double-track subsea rail tunnels** (*Bosphorus Marmaray*, *Caspian Sea*, *Tartary Strait*, *Soya Strait*, *Bering Strait*, *Cabot Strait*, *Labrador–Greenland*, *Denmark Strait*, *Iceland–Faroe*, *Faroe–Scotland*, *Eurostar Channel Tunnel*) and **2 strictly uninhabited wilderness overland corridors** (*Kolyma–Chukotka Tundra* & *Yukon–BC Coastal Rockies*, `settlementDensity === 0`).
- **Organic Multi-Patch Natural Terrain Collage (`TerrainPatchField.ts`)**: C1-smooth seeded landform composer blending **Woodland**, **Alpine Mountain**, **Wetland Marsh** (standing dark bog pools, cattail reeds & luminous mist), **Riparian River-Forest** (reflective riverbanks & weeping willows), **Open Steppe**, and **Coastal Strait** simultaneously along and across both sides of the track — plus smooth distance-to-station settlement progression (`wilderness` → `outskirts` → `village/town/city/arctic-hub approach` → `station`).
- **1:1 Real-World IANA Civil Clock, Astronomical Solar Lighting & Journey Persistence (`GlobalClimateClock.ts`, `atmosphereOptics.ts`)**: Real wall-clock `Date.now()` UTC drives **true astronomical solar elevation, sunrise/sunset, twilight, night sky, stars, and polar aurora** from live `(lat, lon)` + real day-of-year (so e.g. Ürümqi and Shanghai share `Asia/Shanghai` `UTC+8` civil clocks while experiencing authentic ~2.25 h longitude sunrise/sunset differences), while HUD & Atlas displays format **real regional IANA civil time (`Local Time`)** via `Intl.DateTimeFormat` with automatic DST handling. Live journey position & passport stamps persist throttled to `localStorage` so returning riders resume seamlessly where their train paused, while fresh cold boots start docked at `01 Zürich HB`.
- **Unified Concentric World Surface & 3-Ring Terrain (`UnifiedWorldSurface.ts`, `ConcentricTerrainSystem.ts`)**: Single authoritative continuous heightfield feeding Ring 0 high-detail corridor chunks (`±220 m`), Ring 1 quantized mid-field grid (`±1,200 m`), and Ring 2 far-horizon macro-mountains (`±3,800 m`) with triplanar **1024px Alpine Granite**, **Snow Sastrugi**, and **Forest Duff** WebP PBR shading plus triangle-exact slope-compensated root grounding — mathematically enforcing **`floatingTreeCount === 0`** across all 57,000+ audited tree placements.
- **7-Layer Composable Architecture & Zoom-Adaptive Render Foundation (`src/engine/`, `src/rolling-stock/`, `src/train-exterior/`, `src/train-interior/`, `src/terrain/`, `src/assets/`, `src/environment/`, `src/map/`)**: Clean typed domain layers with zero circular dependencies: Layer 1 `RenderFoundation` (zoom-adaptive `camera.near` precision, zoom-scaled CSM cascades, unified `LodState`, per-fragment localized `uFoliageSoftness`), Layer 2 `TrainModelRegistry` (SBB Giruno flagship + regional passing train specs), Layer 3A `TrainConsist` & `ExteriorLodPolicy`, Layer 3B `CarInteriorSpec` & 7 diegetic interior interactables, Layer 4 `TerrainLayerContract`, Layer 5 `AssetFoundation` (`8x` anisotropy discipline), Layer 6 `EnvironmentLayerContract`, and Layer 7 `MapLayerContract` (lazy-loaded read-only Global Rail Atlas).
- **Monumental 16-Car GPU-Instanced Double-Ended SBB Giruno & Nightjet Express (`TrainConsist.ts`)**: 16 articulated cars (~`301 m`) modeled faithfully from real **SBB RABe 501 Giruno** and **ÖBB/SBB Nightjet New Generation** multi-angle reference photography — sleek 100% non-wood glacier-white composite, anthracite dotted technical wool, brushed aluminum, and frosted-glass interiors with 3 curated themes (`SBB Giruno` default, `Nightjet Midnight`, `Glacier Sand`), symmetric double-ended aerodynamic Giruno driving power cars (`Car 01` lead & mirrored `Car 16` rear with red LED tail-lights), and **4 authentic selectable hero carriages** — **Car 02 · 1st Class Saloon** (`coach-lounge.glb`), **Car 04 · Nightjet Sleeper & Mini Cabins** (`coach-sleeper.glb`), **Car 05 · Deluxe Suite** (`coach-deluxe.glb` + `sleeper-deluxe.glb` private en-suite soft sleeper with panoramic lounge, hotel bed & frosted shower alcove), and **Car 07 · SBB Restaurant / Speisewagen** (`coach-cafe.glb`) — batching all non-active passenger coach exteriors into GPU `InstancedMesh` pools alongside 310 m illuminated station platforms at locked **60.0 FPS**.
- **7 Diegetic Interior Interactables & 6-Stage Interior Craft Pipeline (`docs/CARRIAGE_INTERIOR_PIPELINE.md`)**: Every carriage supports direct 3D interaction in first-person `WINDOW` mode: **Lights** (zero-recompile intensity/emissive switching), **Seats & Berths** (`0.48 s` smooth eye-glide), **Coffee & Tea Service** (steam burst + porcelain foley), **Writable Travel Journal** (lazy-loaded frosted Nordic modal persisting notes stamped with station, real IANA `LOCAL TIME`, coordinates & weather to `localStorage`), **Motorized Window Blinds**, **Animated Berth Privacy Curtains** (`Car 04` & `Car 05`), and **Animated Compartment Sliding Doors** (`Car 04` & `Car 05`).
- **Shared High-Resolution WebP PBR Material Library & 59-GLB Blender 5.3 Asset Foundry**: **59 Meshopt GLBs (`<= 10 MB`)** authored with **1 m metric UVs** plus **15 shared tileable WebP PBR material families** and **15 botanical foliage/bark WebP maps** (`<= 4 MB` total textures), loaded once through a WebGPU-safe `SharedTextureCache` with `8x` anisotropy and zero extra draw calls.
- **Overland-Grade Rendering Efficiency**: Locked **60 FPS** and **`<= 220` draw calls** via 3-tier GPU-instanced `ForestLodSystem` (`tslScreenIgn` dithered handoffs), pooled `GroundCoverRing` (with single-draw-call wetland marsh reeds), 1-draw-call `ValleyMistSystem`, 1-draw-call `ContactAOSystem`, and `consolidateUntexturedStaticMeshes` PBR trim batching.
- **Zero-Switch Immersion, Lazy-Loaded Natural Earth 110m Global Rail Atlas & Swiss/Nordic Soundscape**: Zero manual biome/station-jump/time/weather switch controls in UI; lazy-loaded frosted **Global Rail Atlas** (`src/ui/RouteAtlasModal.tsx` + `src/ui/worldMapData.ts`, `0 KB` added to initial boot JS) rendering a real **Natural Earth 110m equirectangular vector world map** with antimeridian-safe Bering Strait polylines, color-coded OSM trunk / red-dashed subsea tunnel / amber wilderness legs, 23 bright anchor hubs + 167 subtle intermediate stops, a live pulsing express beacon, and a read-only auto-scrolling bilingual 190-station planetary timetable with real 1:1 km & `~XX min` leg durations alongside optional **Focus Journey** (`15m / 25m / 45m / 60m`) final-60s arrival speed pacing and 100% pure native Web Audio synthesis featuring an **SBB Giruno / Stadler electric traction & regenerative braking inverter sweep**, pressurized cabin HVAC airflow, tunnel pressure-whoosh & cavity resonance, **3-tone Swiss/Nordic station chimes**, pneumatic sliding plug-door foley, tactile cabin interaction foley, and **4 generative Focus Music channels**.

## Keyboard & Interaction

| Key / Action | Effect |
| --- | --- |
| `1` / `2` / `3` | Switch view: **Window** · **Exterior** · **Platform** |
| `[` / `]` | Cycle in-seat / berth / armchair / corridor viewpoints inside active carriage |
| Click interior object (`Window`) | Toggle Cabin Lamps, Ambient Cove, Motorized Window Shades, Berth Privacy Curtains, Compartment Sliding Doors, pour fresh Coffee/Tea steam, write in Travel Journal, or switch seats |
| Drag / Scroll | Freelook (`Window`) or smooth orbital camera (`Exterior` / `Platform`) |
| `R` / Double-click | Recenter camera |
| `M` | Toggle Sound |
| `Esc` | Close active popover or modal |
| `Shift+Alt+D` / `?debug=1` | Toggle gated Developer controls (`Display Clarity` & `Cruise Speed`) inside the Cabin Menu |

## Local Development

```bash
npm install
npm run dev
```

## Verification Gates

```bash
npm run assets:build           # Rebuild all 45 shared WebP PBR maps, 57 Blender 5.3 GLBs & WebP foliage maps
npm run typecheck              # TypeScript strict check
npm run build                  # Production Vite bundle (initial JS gzip <= 550 KB)
npm test                       # Vitest unit test suite (zero-floating-tree, 16-car consist, PBR & zero-switch UX)
npm run check:budgets          # Bundle size, 57 GLBs (<= 10 MB), 60 textures (<= 4 MB) & Wrangler config gate
npx wrangler deploy --dry-run  # Verify Cloudflare Workers Static Assets packaging
node scripts/verify-visual.mjs             # Headless WebGPU visual, ground-contact audit & FPS verification
node scripts/verify-zoom-quality.mjs       # Multi-zoom (18m–340m) depth, CSM, foliage & 65s soak verification
node scripts/verify-interior-pipeline.mjs  # 6-stage multi-angle carriage interior & 7-interactable verification
```

## Deployment (Cloudflare Workers Static Assets)

Configured via [`wrangler.jsonc`](wrangler.jsonc) and [`public/_headers`](public/_headers) for Cloudflare Workers Static Assets (`assets.directory = "./dist"`, SPA routing, immutable `/assets/*`, `/models/*`, and `/textures/*` caching, plus graceful fatal WebGPU/WebGL boot recovery):

```bash
npm run build
npx wrangler deploy
```

See [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`ROADMAP.md`](ROADMAP.md) for deep technical details.
