# Chill Window 2.0

A serene, atmospheric 3D globe-trotting scenic railway focus experience built with **Three.js WebGPU / TSL**, **React 19**, **Zustand**, and **pure native Web Audio API**.

Sit beside a warm, glowing Contemporary Modern Nordic carriage window as a monumental **<!-- docs:begin car-count -->16<!-- docs:end car-count -->-car (~<!-- docs:begin consist-length-m -->301<!-- docs:end consist-length-m --> m) articulated GPU-instanced express** glides endlessly across a continuous **<!-- docs:begin station-count -->190<!-- docs:end station-count -->-station, 1:1 real-world railway distance (<!-- docs:begin circuit-km -->44,771<!-- docs:end circuit-km --> km) OSM global rail circuit** (~30–60 min per populated overland stop at 160–200 km/h, <!-- docs:begin hub-count -->23<!-- docs:end hub-count --> major world anchor hubs, 310 m full-consist platforms) with **<!-- docs:begin subsea-tunnel-count -->11<!-- docs:end subsea-tunnel-count --> pressurized subsea rail tunnels**, **<!-- docs:begin wilderness-corridor-count -->2<!-- docs:end wilderness-corridor-count --> uninhabited wilderness overland corridors (`settlementDensity === 0`)**, **8 regional station architectural styles**, **3-ring concentric terrain out to 5.2 km (zero floating trees)**, **shared high-resolution WebP PBR surfaces**, seeded multi-patch landforms, **1:1 real-world IANA local civil clock (`Local Time`)**, **real astronomical solar lighting from live UTC + `(lat, lon)` + day-of-year**, regional stochastic weather, and automatic `localStorage` journey persistence — with zero manual world switching.

## Highlights

- **True European Double-Track Mainline (`双线轨`) & Passing Oncoming Trains (`WorldStreamer.ts`, `WorldStructures.ts`, `PassingTrainSystem.ts`)**: Continuous `4.20 m` parallel twin-track mainline across the entire 3.39 km visible window with widened crushed-granite ballast, 4-rail single-draw-call ribbon, double-track stone viaducts, steel Warren truss bridges, cable-stayed bridges, double-bore mountain tunnels, alpine snow sheds, European steel lattice double-track catenary portal gantries & twin contact wires, C2-smooth island-platform station turnouts, and periodic GPU-instanced oncoming 9-car SBB Giruno trains on Track 2 (`<= 8` draw calls) triggering live aerodynamic Doppler `'oncoming-train'` whooshes.
- **3-Tier Real-Photo Multi-Track Stations & 8 Regional Architectural Styles (`StationBuilder.ts`, `StationYardArchitect.ts`, `TerrainPatchField.ts`)**: Explicit `halt` (Tier 1: strictly 2 mainline tracks, compact shelter in sparse wilderness — *Anadyr Boreal Halt*, *Truckee Sierra Halt*), `regional` (Tier 2: 4 parallel tracks, 2 covered platforms, mid-density towns — *Tbilisi Central*, *Khabarovsk-1*, *Anchorage Depot*), and `hub` (Tier 3: 6 parallel tracks, 3 platforms, parked 6-car neighbor trainset on Track 3, `520 m` approach yard fan-out, dense city skylines), spanning **8 distinct regional station styles**: `swiss-gleishalle` (*Zürich HB*, *Wien Hbf*, *Budapest-Keleti*), `cn-hsr-canopy` (*Lanzhou West*, *Shanghai Hongqiao*, *Beijing South*, *Harbin West*), `jp-concourse` (*Sapporo Station*), `na-brick-hub` (*Vancouver*, *Seattle*, *SFO*, *Chicago*, *NYC*, *Boston*), `victorian-iron` (*Edinburgh Waverley*), `paris-vault` (*Paris Gare de Lyon*), `granite-terminal` (*İstanbul*, *Tbilisi*, *Almaty-2*, *Khabarovsk-1*, *Anchorage*), and `alpine-halt` (*Anadyr*, *Truckee*).
- **<!-- docs:begin station-count -->190<!-- docs:end station-count -->-Station 1:1 Real-World OSM Global Railway Network (`GlobalRailNetwork.ts`)**: Continuous eastbound **<!-- docs:begin circuit-km -->44,771<!-- docs:end circuit-km --> km true 1:1 real-distance** planetary loop (`1 m` in engine = `1 m` on Earth, `O(log N)` cumulative distance lookup, zero scaled-loop compression) preserving all **<!-- docs:begin hub-count -->23<!-- docs:end hub-count --> major world anchor hubs** (listed under [Network](#network)) enriched with **<!-- docs:begin intermediate-count -->167<!-- docs:end intermediate-count --> authentic intermediate real-world stops** targeting ~30–60 min per populated overland leg, bridged by **<!-- docs:begin subsea-tunnel-count -->11<!-- docs:end subsea-tunnel-count --> pressurized double-track subsea rail tunnels** (*Bosphorus Marmaray*, *Caspian Sea*, *Tartary Strait*, *Soya Strait*, *Bering Strait*, *Cabot Strait*, *Labrador–Greenland*, *Denmark Strait*, *Iceland–Faroe*, *Faroe–Scotland*, *Eurostar Channel Tunnel*) and **<!-- docs:begin wilderness-corridor-count -->2<!-- docs:end wilderness-corridor-count --> strictly uninhabited wilderness overland corridors** (*Kolyma–Chukotka Tundra* & *Yukon–BC Coastal Rockies*, `settlementDensity === 0`).
- **Organic Multi-Patch Natural Terrain Collage (`TerrainPatchField.ts`)**: C1-smooth seeded landform composer blending **Woodland**, **Alpine Mountain**, **Wetland Marsh** (standing dark bog pools, cattail reeds & luminous mist), **Riparian River-Forest** (reflective riverbanks & weeping willows), **Open Steppe**, and **Coastal Strait** simultaneously along and across both sides of the track — plus smooth distance-to-station settlement progression (`wilderness` → `outskirts` → `village/town/city/arctic-hub approach` → `station`).
- **1:1 Real-World IANA Civil Clock, Astronomical Solar Lighting & Journey Persistence (`GlobalClimateClock.ts`, `atmosphereOptics.ts`)**: Real wall-clock `Date.now()` UTC drives **true astronomical solar elevation, sunrise/sunset, twilight, night sky, stars, and polar aurora** from live `(lat, lon)` + real day-of-year (so e.g. Ürümqi and Shanghai share `Asia/Shanghai` `UTC+8` civil clocks while experiencing authentic ~2.25 h longitude sunrise/sunset differences), while HUD & Atlas displays format **real regional IANA civil time (`Local Time`)** via `Intl.DateTimeFormat` with automatic DST handling. Live journey position & passport stamps persist throttled to `localStorage` so returning riders resume seamlessly where their train paused, while fresh cold boots start docked at `01 Zürich HB`.
- **Unified Concentric World Surface & 3-Ring Terrain (`UnifiedWorldSurface.ts`, `ConcentricTerrainSystem.ts`)**: Single authoritative continuous heightfield feeding Ring 0 high-detail corridor chunks (`±220 m`), Ring 1 quantized mid-field grid (`±1,200 m`), and Ring 2 far-horizon macro-mountains (`±3,800 m`) with triplanar **1024px Alpine Granite**, **Snow Sastrugi**, and **Forest Duff** WebP PBR shading plus triangle-exact slope-compensated root grounding — mathematically enforcing **`floatingTreeCount === 0`** across all 57,000+ audited tree placements.
- **7-Layer Composable Architecture & Zoom-Adaptive Render Foundation (`src/engine/`, `src/rolling-stock/`, `src/train-exterior/`, `src/train-interior/`, `src/terrain/`, `src/assets/`, `src/environment/`, `src/map/`)**: Clean typed domain layers with zero circular dependencies: Layer 1 `RenderFoundation` (zoom-adaptive `camera.near` precision, zoom-scaled CSM cascades, unified `LodState`, per-fragment localized `uFoliageSoftness`), Layer 2 `TrainModelRegistry` (SBB Giruno flagship + regional passing train specs), Layer 3A `TrainConsist` & `ExteriorLodPolicy`, Layer 3B `CarInteriorSpec` & 7 diegetic interior interactables, Layer 4 `TerrainLayerContract`, Layer 5 `AssetFoundation` (`8x` anisotropy discipline), Layer 6 `EnvironmentLayerContract`, and Layer 7 `MapLayerContract` (lazy-loaded Global Rail Atlas).
- **Monumental <!-- docs:begin car-count -->16<!-- docs:end car-count -->-Car GPU-Instanced Double-Ended SBB Giruno & Nightjet Express (`TrainConsist.ts`)**: <!-- docs:begin car-count -->16<!-- docs:end car-count --> articulated cars (~<!-- docs:begin consist-length-m -->301<!-- docs:end consist-length-m --> m) modeled faithfully from real **SBB RABe 501 Giruno** and **ÖBB/SBB Nightjet New Generation** multi-angle reference photography — sleek 100% non-wood glacier-white composite, anthracite dotted technical wool, brushed aluminum, and frosted-glass interiors with 3 curated themes (`SBB Giruno` default, `Nightjet Midnight`, `Glacier Sand`), symmetric double-ended aerodynamic Giruno driving power cars (`Car 01` lead & mirrored `Car 16` rear with red LED tail-lights), and **4 authentic selectable hero carriages** — **Car 02 · 1st Class Saloon** (`coach-lounge.glb`), **Car 04 · Nightjet Sleeper & Mini Cabins** (`coach-sleeper.glb`), **Car 05 · Deluxe Suite** (`coach-deluxe.glb` + `sleeper-deluxe.glb` private en-suite soft sleeper with panoramic lounge, hotel bed & frosted shower alcove), and **Car 07 · SBB Restaurant / Speisewagen** (`coach-cafe.glb`) — batching all non-active passenger coach exteriors into GPU `InstancedMesh` pools alongside 310 m illuminated station platforms at a steady **45 FPS** cap.
- **7 Diegetic Interior Interactables & 6-Stage Interior Craft Pipeline (`docs/CARRIAGE_INTERIOR_PIPELINE.md`)**: Every carriage supports direct 3D interaction in first-person `WINDOW` mode: **Lights** (zero-recompile intensity/emissive switching), **Seats & Berths** (`0.48 s` smooth eye-glide), **Coffee & Tea Service** (steam burst + porcelain foley), **Writable Travel Journal** (lazy-loaded frosted Nordic modal persisting notes stamped with station, real IANA `LOCAL TIME`, coordinates & weather to `localStorage`), **Motorized Window Blinds**, **Animated Berth Privacy Curtains** (`Car 04` & `Car 05`), and **Animated Compartment Sliding Doors** (`Car 04` & `Car 05`).
- **Shared High-Resolution WebP PBR Material Library & <!-- docs:begin glb-count -->67<!-- docs:end glb-count -->-GLB Blender 5.3 Asset Foundry**: **<!-- docs:begin glb-count -->67<!-- docs:end glb-count --> Meshopt GLBs (`<= 10 MB`)** authored with **1 m metric UVs** plus **15 shared tileable WebP PBR material families** and **15 botanical foliage/bark WebP maps** (`<= 4 MB` total textures), loaded once through a WebGPU-safe `SharedTextureCache` with `8x` anisotropy and zero extra draw calls.
- **Overland-Grade Rendering Efficiency**: A steady **45 FPS** cap (evenly paced, all motion time-based) and **`<= 220` draw calls** via 3-tier GPU-instanced `ForestLodSystem` (`tslScreenIgn` dithered handoffs), pooled `GroundCoverRing` (with single-draw-call wetland marsh reeds), 1-draw-call `ValleyMistSystem`, 1-draw-call `ContactAOSystem`, and `consolidateUntexturedStaticMeshes` PBR trim batching.
- **Zero-Switch Immersion, Lazy-Loaded Natural Earth 110m Global Rail Atlas & Swiss/Nordic Soundscape**: Zero manual biome/time/weather switch controls in UI; lazy-loaded frosted **Global Rail Atlas** (`src/ui/RouteAtlasModal.tsx` + `src/ui/worldMapData.ts`, `0 KB` added to initial boot JS) rendering a real **Natural Earth 110m equirectangular vector world map** with antimeridian-safe Bering Strait polylines, color-coded OSM trunk / red-dashed subsea tunnel / amber wilderness legs, <!-- docs:begin hub-count -->23<!-- docs:end hub-count --> bright anchor hubs + <!-- docs:begin intermediate-count -->167<!-- docs:end intermediate-count --> subtle intermediate stops, a live pulsing express beacon, and a searchable bilingual <!-- docs:begin station-count -->190<!-- docs:end station-count -->-station planetary timetable with a separate **Board train** confirmation and real 1:1 km & `~XX min` leg durations, with no focus timer (focus comes from the ride itself), and 100% pure native Web Audio synthesis featuring an **SBB Giruno / Stadler electric traction & regenerative braking inverter sweep**, pressurized cabin HVAC airflow, tunnel pressure-whoosh & cavity resonance, **3-tone Swiss/Nordic station chimes**, pneumatic sliding plug-door foley, tactile cabin interaction foley, and **4 generative background tracks** (Piano, Rhodes, Strings, Pulse) as exclusive toggles, all off by default. After loading, an entry screen offers **Continue ride** (the saved position, background track included) or **Choose a station** (opens the atlas). Only starting, continuing or confirming boarding starts train audio. The top-left panel shows only where you are: a country plate and a terrain glyph with the region name.

## Views and Tool Stack

- **Views**: `1` **Window** (the passenger seats, drag to look around) and `2` **Exterior** (a fixed oblique view about 0.42 km behind and 0.24 km above the middle of the train; drag or the arrow keys orbit it around the train). For debugging, `?debugCamera=1` adds a free camera API (`window.__chillDebug.camera`, see [`docs/DEBUG.md`](docs/DEBUG.md)); it has no player UI.
- **Forest**: on WebGPU, spruce, pine, birch, maple and street trees are [@casmo/tree.js](https://github.com/Casmo/tree.js) Forests (MIT) with real-date seasons and snow. The classic 3-tier `ForestLodSystem` draws willows and every tree on the WebGL2 fallback.
- **Near grass**: Three.js Grassworks (commercial licence) loads only from a private `vendor/grassworks/` checkout, which is never committed. Without it (CI and forks), the classic `GroundCoverRing` grass cards draw the grass.
- **Materials**: CC0 only: Poly Haven photo-scan ground, cess and ballast (KTX2), and ambientCG / Poly Haven leaf, needle and bark atlases. Sources are listed in [`REFERENCES.md`](REFERENCES.md).
- **Atmosphere**: our own TSL sky and height fog. `@takram/three-atmosphere` was evaluated and not adopted (37 MB, banned `@react-three/*` peers, no visible gain); see [`docs/landscape/TECH-STACK.md`](docs/landscape/TECH-STACK.md).

## Keyboard & Interaction

<!-- docs:begin shortcuts -->
| Key / Action | Effect |
| --- | --- |
| `1` / `2` | Switch view: **Window** · **Exterior** (far oblique view; drag or `←` / `→` orbits it) |
| `[` / `]` | Cycle in-seat / berth / armchair / corridor viewpoints inside active carriage |
| `L` / `C` / `B` / `T` / `J` | Window view: cabin lights, ambient cove, blinds, tea, travel journal |
| Click interior object (`Window`) | Toggle Cabin Lamps, Ambient Cove, Motorized Window Shades, Berth Privacy Curtains, Compartment Sliding Doors, pour fresh Coffee/Tea steam, write in Travel Journal, or switch seats |
| Drag | Freelook (`Window`) · orbit around the train (`Exterior`) |
| `R` / Double-click | Recenter camera |
| `M` | Toggle Sound |
| `Esc` | Close active popover or modal |
| `Shift+Alt+D` / `?debug=1` | Toggle gated Developer controls (`Display Clarity` & `Cruise Speed`) inside the Cabin Menu |
<!-- docs:end shortcuts -->

## Local Development

```bash
npm install
npm run dev
```

## Network

Version <!-- docs:begin version -->2.4.250<!-- docs:end version --> runs <!-- docs:begin station-count -->190<!-- docs:end station-count --> stations over a <!-- docs:begin circuit-km -->44,771<!-- docs:end circuit-km --> km loop with a <!-- docs:begin car-count -->16<!-- docs:end car-count -->-car consist. Anchor hubs, in travel order:

<!-- docs:begin hubs -->
- Zürich HB (Switzerland)
- Wien Hauptbahnhof (Austria)
- Budapest-Keleti (Hungary)
- İstanbul Marmaray (Türkiye)
- Tbilisi Central (Georgia)
- Almaty-2 (Kazakhstan)
- Lanzhou West (China)
- Shanghai Hongqiao (China)
- Beijing South (China)
- Harbin West (China)
- Khabarovsk-1 (Russia)
- Sapporo Station (Japan)
- Anadyr Boreal Halt (Russia)
- Anchorage Depot (USA)
- Vancouver Pacific Central (Canada)
- Seattle King Street (USA)
- San Francisco Bay (SFO) (USA)
- Truckee Sierra Halt (USA)
- Chicago Union Station (USA)
- New York Moynihan / Penn (USA)
- Boston South Station (USA)
- Edinburgh Waverley (Scotland, UK)
- Paris Gare de Lyon (France)
<!-- docs:end hubs -->

Every station belongs to one of <!-- docs:begin region-count -->25<!-- docs:end region-count --> landscape regions (`src/world/regions/`). Regions blend over a 25 km band between stations and switch sharply inside subsea tunnels. <!-- docs:begin art-region-count -->1<!-- docs:end art-region-count --> regions ship their own art so far; the rest render the shared current look. Plan: [`docs/LANDSCAPE_PLAN.md`](docs/LANDSCAPE_PLAN.md).

<!-- docs:begin regions -->
| Region | Id | Stations | Art wave | Own art |
| --- | --- | --- | --- | --- |
| Alps | `alps` | 1–4, 190 | baseline | no |
| Danube | `danube` | 5–8 | 5 | no |
| Balkans | `balkans` | 9–15 | 5 | no |
| Anatolia | `anatolia` | 16–22 | 5 | no |
| Caucasus | `caucasus` | 23–28 | 5 | no |
| Kazakh Steppe | `kazakh-steppe` | 29–40 | 4 | no |
| Hexi Corridor & Xinjiang | `hexi-desert` | 41–51 | 4 | no |
| Central China | `central-china` | 52–60 | 2 | no |
| Jiangnan | `jiangnan` | 61–66 | 1 | yes |
| North China Plain | `north-china-plain` | 67–75 | 2 | no |
| Manchuria | `manchuria` | 76–84 | 4 | no |
| Russian Far East | `russian-far-east` | 85–89 | 4 | no |
| Hokkaido | `hokkaido` | 90–93 | 2 | no |
| Subarctic Wilderness | `subarctic-wild` | 94–116 | 4 | no |
| Canadian Rockies | `canadian-rockies` | 117–119 | 3 | no |
| Pacific Northwest | `pacific-northwest` | 120–125 | 3 | no |
| California & Sierra | `california-sierra` | 126–134 | 4 | no |
| Great Basin & Rockies | `great-basin-rockies` | 135–142 | 4 | no |
| Great Plains | `great-plains` | 143–149 | 4 | no |
| Great Lakes | `great-lakes` | 150–158 | 3 | no |
| US Northeast | `us-northeast` | 159–163 | 3 | no |
| Maritimes | `maritimes` | 164–172 | 4 | no |
| North Atlantic | `north-atlantic` | 173–177 | 4 | no |
| Britain | `britain` | 178–184 | 5 | no |
| France | `france` | 185–189 | 5 | no |
<!-- docs:end regions -->

Selectable carriage interiors:

<!-- docs:begin interiors -->
- **Car 02 · 1st Class Saloon** (`lounge`, 4 camera seats)
- **Car 04 · Nightjet Sleeper** (`sleeper`, 4 camera seats)
- **Car 05 · Deluxe Suite** (`deluxe`, 3 camera seats)
- **Car 07 · SBB Restaurant** (`bistro`, 2 camera seats)
<!-- docs:end interiors -->

## Scripts & Gates

<!-- docs:begin scripts -->
```bash
npm run predev                  # Bake station packs before the dev server
npm run dev                     # Vite dev server
npm run prebuild                # Bake station packs into public/packs/ before the bundle
npm run build                   # Production Vite bundle (regenerates the asset hash manifest)
npm run preview                 # Serve the production bundle locally
npm run typecheck               # TypeScript strict check
npm run test                    # Vitest unit suite, including the rendering-stability benchmark (no GPU)
npm run test:changed            # Run only Vitest tests affected by current git changes
npm run check:budgets           # Bundle, GLB, texture, asset-hash, interior GLB and station pack budgets
npm run check:packs             # Station pack gate: index present, files match hashes and sources, per-pack size cap
npm run check:station-heroes    # Static GLB gate for Pack v2 sculpted hero stations: meshopt, 0 embedded images, sockets, Track 1/2 clearance and platform contact
npm run packs:bake              # Bake content-hashed station packs (public/packs/) and print the size report
npm run check:interiors         # Static GLB socket, ground-contact and duplicate-mesh gate
npm run check:regions           # Per-region lazy asset budgets, boot-set exclusion and region GLB socket / footprint gate
npm run check:skills            # Domain skill loop validator: core sections, repo path hygiene, bloat cap, and optional --diff gate
npm run check:release           # Static release guard on dist/: cache-busting headers, shipped asset hashes, visible version
npm run smoke:deploy            # Post-deploy check of the live Worker: version in shipped JS, 200s and _headers cache headers
npm run smoke:live              # Local real-time WebGPU load of the live site (`-- --preview` for dist/): passes once the loading screen clears and a non-black frame renders
npm run docs:sync               # Regenerate the marked README.md / AGENTS.md sections from code
npm run docs:check              # Fail when README.md / AGENTS.md drift from code
npm run version:bump            # Auto-increment the patch version in package.json, package-lock.json and synced docs (--dry-run to preview)
npm run merge:pr                # Rebase onto origin/main, auto-bump patch version, sync docs, verify release gates and fast-forward push to main (--dry-run / --no-push)
npm run verify:release          # One-command release guard: every gate plus the WebGPU player baseline, visual and region checks (`-- --ci` skips the browser)
npm run verify:player           # WebGPU player baseline: every car, seat and camera view, asset hashes, version tag (local GPU)
npm run verify:visual           # WebGPU visual check: 8 reference shots, ground contact, cruise FPS / draw calls / triangles, GPU leaks, HUD click-through (local GPU)
npm run verify:regions          # WebGPU region shot pack: 12 fixed shots per audited region, frame budgets, ground contact, baseline image diff (local GPU)
npm run verify:route-stability  # WebGPU route run through city, mountains, approaches and open country in two countries: frame-time stability at the 45 fps cap (local GPU)
npm run review:regions          # Blind region review pack: shuffled shots, separate answer key, AI pre-check prompt and scorer (local GPU)
npm run review:ab               # Blind A/B pack: plan, capture per checkout, one page with a separate answer key, scorer (local GPU)
npm run soak:borders            # Border soak: real-time border crossings and a 3-minute hub hold, heap / GPU growth and slow frames (local GPU)
npm run soak:ride               # Long-ride soak: camera shake vs ride time (--mode quick) and a real-time ride with heap / GPU growth (--mode soak) (local GPU)
npm run bench:lighting          # Fixed-scene lighting benchmark: frame time, draw calls and a reference image (local GPU)
npm run probe:shadows           # Shadow flicker probe: frame-to-frame shadow change and shadow-map renders per second on fixed stretches (local GPU)
npm run verify:stability        # Fixed-view temporal stability gate: full-frame flicker on fixed stretches with wind frozen, including a multi-track station; fails above a 2% spike (local GPU)
npm run refs:stations           # Station reference pipeline: manifest, 5 km OSM rings with visibility and cost estimates, open photo / street / 3D links, station cards, runtime kits (`-- osm|visual|cards|kit|status`)
npm run audit:loop              # Full-loop headless world audit every 2 km: floating trees, track clearance, bridge decks, tunnel cover (weekly CI)
npm run assets:hashes           # Regenerate src/generated/assetHashes.ts
npm run assets:build            # Rebuild Blender GLBs, WebP PBR maps and foliage textures
npm run assets:optimize         # Meshopt / dedup / prune every GLB
npm run assets:horizons         # Fill the colour under transparent horizon band texels (no dark fringe)
npm run assets:passing          # Rebuild the CR220J, Avelia Liberty and TGV M passing-train GLBs (pure Node, no Blender)
npm run assets:passing-fit      # Silhouette IoU and outline error of the passing power cars against traced Commons photos
npm run verify:stations         # Station shot pack, per-ring cost (--rings), approach/dwell/departure run (--approach) and OSM layout check (--layout) (local GPU)
npm run score:landscape         # Landscape acceptance scorecard for a station: 7 dimensions 0-4, horizon sweep, matched photos, judge pack (local GPU)
npm run score:frame-share       # Frame share per class along the route (object-ID render) and the scorecard causes ranked by share x gap (local GPU)
npm run score:open-line         # Open-line scorecard: near ground and trees from the seat and window vs matched photos, per class from the object-ID mask (local GPU)
npm run verify:horizon          # Far horizon audit: 8 bearings at five stations, parked and moving; fails when a shot has no full 360-degree ring; --strip writes a 360-degree strip (local GPU)
npm run probe:zurich            # Zurich HB cold start: ready time, station buildings shown at entry, no main-thread block or long frame after entry (local GPU; needs a build)
npm run probe:boot              # Loading-screen stage timings, main-thread blocks in the TSL pipelines stage, per-group pipeline warmup log (local GPU; needs a build)
npm run probe:ride              # Rides into stations from 2.6 km out: frames over budget, long tasks, render pipelines built inside a frame (local GPU; needs a build)
npx wrangler deploy --dry-run   # Verify Cloudflare Workers Static Assets packaging
```
<!-- docs:end scripts -->

## Release Guard

`npm run verify:release` is the one pre-release command. It runs every gate above, then the WebGPU player baseline (`npm run verify:player`), the visual check (`npm run verify:visual`) and the region shot pack (`npm run verify:regions`):

- **Latest assets**: every `/models/*` and `/textures/*` request carries the current `?h=<sha256>` and returns 200; `index.html` is served `must-revalidate`, hashed assets `immutable`.
- **Every car, every seat**: each selectable carriage and seat is swept through 8 yaw angles (360°) with a near-lens occlusion raycast, socket-mounted props, no duplicate props and zero floating trees; exterior views run along all cars.
- **Version tag**: the bottom HUD shows the `package.json` version, visible and uncovered.
- **Visual, ground contact & FPS**: 8 reference shots with zero floating trees; a 120-tick cruise per camera mode at a steady 45 FPS with even frame pacing, within the draw-call and triangle budgets; a repeated cruise with no GPU geometry or texture growth; every HUD control clicked without a frame over 50 ms.
- **Regions**: 10 fixed shots per audited region (window seats, dusk, bridge, hub approach, both borders, plus low-sun water, window glass and night cabin) within 220 draw calls and the frame budget, zero floating trees, and an image diff against `tests/baselines/regions/` (`-- --update-baseline` to approve a change).

GitHub Actions (`.github/workflows/ci.yml`) runs the same steps as `npm run verify:release -- --ci` on every pull request and push to `main`: all gates, the rendering-stability tests, `check:release` and `docs:check`, without a GPU. The browser checks and `npm run bench:lighting` need real WebGPU, so run them locally before a release and before/after lighting changes (`npm run bench:lighting -- --label before`, then `-- --label after --compare before`).

A weekly workflow (`.github/workflows/audit-loop.yml`) runs `npm run audit:loop`: the headless world audit every 2 km around the whole loop. Region assets load lazily per region; `npm run check:regions` (part of `check:budgets`) holds each region to its own budget. Before an art PR, `npm run review:regions` builds the blind review pack (AI pre-check first, then Chen), and `npm run soak:borders` drives the region's borders and holds at its busiest hub to catch leaks and slow frames.

`npm run docs:sync` regenerates the marked sections of this file and `AGENTS.md` from code; CI fails when they drift.

## Retired

<!-- docs:begin retired -->
- CABIN dollhouse cutaway camera mode — migrated to `window`
- Platform camera view — removed in v2.4.89
- Focus Journey timer — removed in v2.1.2; focus comes from the ride itself
- Manual biome / time-of-day / weather controls — zero-switch immersion; the Global Rail Atlas only boards a clicked station
- Synthetic accelerated day/night cycle — real UTC wall clock and astronomical sun position
- Scaled 72 km loop — replaced by the true 1:1 real-distance circuit
- `howler` — pure native Web Audio
- `@react-three/*` — plain Three.js WebGPU
- `three-stdlib` — three/addons
- `tailwindcss` — plain CSS tokens
<!-- docs:end retired -->

## Deployment (Cloudflare Workers Static Assets)

Configured via [`wrangler.jsonc`](wrangler.jsonc) and [`public/_headers`](public/_headers) for Cloudflare Workers Static Assets (`assets.directory = "./dist"`, SPA routing, immutable `/assets/*`, `/models/*`, and `/textures/*` caching, plus graceful fatal WebGPU/WebGL boot recovery):

Every push to `main` deploys itself: after the `release-guard` job passes, the `deploy` job in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs `npm run build`, `npx wrangler deploy`, then `npm run smoke:deploy`. The smoke check fetches https://chill-window.orriduck.workers.dev and fails unless the live JS embeds the `package.json` version and `/`, the entry chunk, a model and a texture return 200 with the `Cache-Control` from `public/_headers`.

The job needs the repository secrets `CLOUDFLARE_API_TOKEN` (a token with the "Edit Cloudflare Workers" permission) and `CLOUDFLARE_ACCOUNT_ID` (also in `wrangler.jsonc`). Without them it skips with a notice and CI stays green. A manual deploy is the same two commands:

```bash
npm run build
npx wrangler deploy
```

See [`ARCHITECTURE.md`](ARCHITECTURE.md) and [`ROADMAP.md`](ROADMAP.md) for deep technical details.
