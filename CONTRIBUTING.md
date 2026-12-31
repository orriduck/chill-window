# Contributing to Chill Window

Thanks for helping. This file is the way in for code, art and data. The rules themselves live in one place each, and this file links to them instead of repeating them.

| You want to | Read |
| --- | --- |
| Know the hard rules (rendering, budgets, 45 fps, UI) | [`AGENTS.md`](AGENTS.md) |
| Build or improve a station, its surroundings or the line to the next stop | [`area-design`](.agents/skills/area-design/SKILL.md), the one building method |
| Add or change any track, switch, siding or yard | [`track-tool`](.agents/skills/track-tool/SKILL.md), which lays every track |
| Work on the train or a carriage | [`rolling-stock-craft`](.agents/skills/rolling-stock-craft/SKILL.md), judged with [`train-acceptance`](.agents/skills/train-acceptance/SKILL.md) |
| Understand the engine layers | [`ARCHITECTURE.md`](ARCHITECTURE.md) |
| Debug the scene | [`docs/DEBUG.md`](docs/DEBUG.md) |
| Add a data source or an asset | Its licence goes in [`REFERENCES.md`](REFERENCES.md) |

Be kind: [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md). Security issues go through [`SECURITY.md`](SECURITY.md), never a public issue.

## Run it locally

```bash
npm install
npm run dev
```

Node 26 (`.nvmrc`, as in CI). WebGPU needs a recent Chrome, Edge or Safari; other browsers fall back to WebGL2.

The near grass uses Three.js Grassworks, a commercial library that loads only from a private `vendor/grassworks/` checkout and is never committed. Without it (CI and forks) the built-in grass cards draw the grass.

## Stack

- **Rendering:** Three.js WebGPU with TSL node materials (`three/webgpu`, `three/tsl`), automatic WebGL2 fallback, AgX tone mapping. Our own TSL sky and height fog.
- **UI and state:** React 19 and Zustand, plain CSS tokens, self-hosted fonts.
- **Sound:** native Web Audio synthesis only.
- **Assets:** Blender 5.3 (`tools/asset-studio/`), Meshopt GLBs, KTX2 textures (station portraits in `src/ui/art/stations/` use WebP), every URL content-hashed through `withAssetVersion()`.
- **Trees:** [@casmo/tree.js](https://github.com/Casmo/tree.js) forests on WebGPU; the classic `ForestLodSystem` on WebGL2.
- **World data:** OpenStreetMap and national terrain surveys; sources and licences in [`REFERENCES.md`](REFERENCES.md).
- **Hosting:** Cloudflare Workers Static Assets.

Debugging: `?debugCamera=1` adds a free camera API (`window.__chillDebug.camera`); `Shift+Alt+D` or `?debug=1` shows developer controls in the cabin menu.

## Before you open a pull request

1. Keep the change to one subject. Edit only files that belong to it.
2. Follow the [test rules in `AGENTS.md`](AGENTS.md#tests). CI runs only the `core` tests, so run the groups of your change with `npm run test:areas` and name them in the PR.
3. Run `npm run verify:release -- --ci` (all test groups and every gate without a browser). Then run the browser checks that your change needs, one by one, and compare them with `main`: some are red there too ([list](docs/landscape/areas/CHECKS.md#red-on-main)).
4. Report numbers and what you looked at in the PR text. Do not commit screenshots, videos, scorecards or other verification output.
5. Versions use `major.feature.openStations.patch` (e.g. `2.4.23.0`, where `openStations` is `OPEN_STATION_COUNT` in `src/world/openStations.ts`). PRs that open new stations set `<openStations>` and reset `<patch>` to `0` (`npm run version:bump -- --to <major>.<feature>.<openStations>.0`); patch PRs bump `<patch>` via `npm run version:bump` or `npm run merge:pr`.

The [pull request template](.github/pull_request_template.md) asks for the same.

## Scripts and gates

<!-- docs:begin scripts -->
```bash
npm run predev                  # Bake station packs before the dev server
npm run dev                     # Vite dev server
npm run prebuild                # Bake station packs into public/packs/ before the bundle
npm run build                   # Production Vite bundle (regenerates the asset hash manifest)
npm run preview                 # Serve the production bundle locally
npm run typecheck               # TypeScript strict check
npm run test                    # Vitest unit suite, including the rendering-stability benchmark (no GPU)
npm run test:ci                 # Only the core behaviour tests, as CI runs them
npm run test:areas              # The core tests plus the groups of your changed files (`-- --list` only prints them)
npm run test:changed            # Run only Vitest tests affected by current git changes
npm run check:budgets           # Bundle, GLB, texture, asset-hash, interior GLB and station pack budgets
npm run check:heights           # Rail height of every open leg against the real ground (`-- --fetch` reads that ground again)
npm run check:packs             # Station pack gate: index present, files match hashes and sources, per-pack size cap
npm run check:station-heroes    # Static GLB gate for Pack v2 sculpted hero stations: meshopt, 0 embedded images, sockets, Track 1/2 clearance and platform contact
npm run packs:bake              # Bake content-hashed station packs (public/packs/) and print the size report
npm run check:interiors         # Static GLB socket, ground-contact and duplicate-mesh gate
npm run check:regions           # Per-region lazy asset budgets, boot-set exclusion and region GLB socket / footprint gate
npm run check:skills            # Domain skill validator: core sections, repo path hygiene and bloat cap
npm run check:release           # Static release guard on dist/: cache-busting headers, shipped asset hashes, visible version
npm run smoke:deploy            # Post-deploy check of the live Worker: version in shipped JS, 200s and _headers cache headers
npm run smoke:live              # Local real-time WebGPU load of the live site (`-- --preview` for dist/): passes once the loading screen clears and a non-black frame renders
npm run docs:sync               # Regenerate the marked README.md / AGENTS.md / CONTRIBUTING.md sections from code
npm run docs:check              # Fail when README.md / AGENTS.md / CONTRIBUTING.md drift from code
npm run version:bump            # Auto-increment the patch version (`major.feature.openStations.patch`) in package.json, package-lock.json and synced docs (--dry-run to preview)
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
npm run ref:fetch               # Fetch and stitch Esri World Imagery north-up reference tiles with exact Web Mercator / WGS84 framing metadata (`--lat/--lon | --bbox | --station`)
npm run ref:compare             # Render a self-contained tabbed dark-card three-way comparison HTML (real satellite + before + after + optional oblique closeups) from a JSON manifest
npm run legs:triage             # Cluster systemic root causes across inter-station leg scans and emit a P0-first impact-ranked batch repair worklist (Markdown + JSON)
npm run audit:loop              # Full-loop headless world audit every 2 km: floating trees, track clearance, bridge decks, tunnel cover (weekly CI)
npm run audit:scene             # Programmatic scene defect & curb-anchor audit across station kits and 3D road levels (--station <id> | --all)
npm run assets:hashes           # Regenerate src/generated/assetHashes.ts
npm run assets:build            # Rebuild Blender GLBs, KTX2 PBR maps and foliage textures
npm run assets:optimize         # Meshopt / dedup / prune every GLB
npm run assets:horizons         # Fill the colour under transparent horizon band texels (no dark fringe)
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

## Release guard

`npm run verify:release` is the one pre-release command. It runs every gate above, then the WebGPU player baseline (`npm run verify:player`), the visual check (`npm run verify:visual`) and the region shot pack (`npm run verify:regions`):

- **Latest assets**: every `/models/*` and `/textures/*` request carries the current `?h=<sha256>` and returns 200; `index.html` is served `must-revalidate`, hashed assets `immutable`.
- **Every car, every seat**: each selectable carriage and seat is swept through 8 yaw angles (360°) with a near-lens occlusion raycast, socket-mounted props, no duplicate props and zero floating trees; exterior views run along all cars.
- **Version tag**: the bottom HUD shows the `package.json` version, visible and uncovered.
- **Visual, ground contact & FPS**: 8 reference shots with zero floating trees; a 120-tick cruise per camera mode at a steady 45 FPS with even frame pacing; a repeated cruise with no GPU geometry or texture growth; every HUD control clicked without a frame over 50 ms.
- **Regions**: fixed shots per audited region (window seats, dusk, bridge, hub approach, both borders, plus low-sun water, window glass and night cabin) within the frame budget, zero floating trees, and an image diff against `src/__tests__/baselines/regions/` (`-- --update-baseline` to approve a change).

GitHub Actions (`.github/workflows/ci.yml`) runs the gates of `npm run verify:release -- --ci` on every pull request and push to `main`, without a GPU, in two jobs side by side: `tests` (only the `core` group, `npm run test:ci`) and `build` (every other gate, and the bake of the station packs when their inputs change). The job `release-guard` passes only when both pass. The browser checks and `npm run bench:lighting` need real WebGPU, so run them locally before a release and before and after lighting changes.

Before and after a change of land, streets, bridges, houses, a station kit or a line, run the open-line inspector, `node tools/station-refs/suspects.mjs --line <station>|all`. It lists the faults of every open leg in about 50 s, without a browser. How to compare: [`docs/landscape/areas/CHECKS.md`](docs/landscape/areas/CHECKS.md).

A weekly workflow (`.github/workflows/audit-loop.yml`) runs `npm run audit:loop`, the headless world audit every 2 km around the whole loop, and every test group with `AUDIT_ALL=1`. Some tests look at a sample of the stations; with `AUDIT_ALL=1` they look at all of them.

`npm run docs:sync` regenerates the marked sections of `README.md`, `AGENTS.md` and this file from code; CI fails when they drift.

## Landscape regions

Every station belongs to one of <!-- docs:begin region-count -->25<!-- docs:end region-count --> landscape regions (`src/world/regions/`). Regions blend over a 25 km band between stations and switch sharply inside subsea tunnels. <!-- docs:begin art-region-count -->1<!-- docs:end art-region-count --> regions ship their own art so far; the rest render the shared look. Plan: [`docs/LANDSCAPE_PLAN.md`](docs/LANDSCAPE_PLAN.md).

<!-- docs:begin regions -->
| Region | Id | Stations | Art wave | Own art |
| --- | --- | --- | --- | --- |
| Alps | `alps` | 1–4, 188 | baseline | no |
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
| Maritimes | `maritimes` | 164–170 | 4 | no |
| North Atlantic | `north-atlantic` | 171–175 | 4 | no |
| Britain | `britain` | 176–182 | 5 | no |
| France | `france` | 183–187 | 5 | no |
<!-- docs:end regions -->

## Deployment

Configured by [`wrangler.jsonc`](wrangler.jsonc) and [`public/_headers`](public/_headers) for Cloudflare Workers Static Assets (`assets.directory = "./dist"`, SPA routing, immutable `/assets/*`, `/models/*` and `/textures/*` caching).

Every push to `main` deploys itself: after the `release-guard` job passes, the `deploy` job in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs `npm run build`, `npx wrangler deploy`, then `npm run smoke:deploy`. The smoke check fetches https://chill-window.orriduck.workers.dev and fails unless the live JS embeds the `package.json` version and `/`, the entry chunk, a model and a texture return 200 with the `Cache-Control` from `public/_headers`.

The job needs the repository secrets `CLOUDFLARE_API_TOKEN` (a token with the "Edit Cloudflare Workers" permission) and `CLOUDFLARE_ACCOUNT_ID`. Without them it skips with a notice and CI stays green. A manual deploy is the same two commands:

```bash
npm run build
npx wrangler deploy
```

## Retired

Do not bring these back:

<!-- docs:begin retired -->
- CABIN dollhouse cutaway camera mode — migrated to `window`
- Platform camera view — removed in v2.4.89
- Focus Journey timer — removed in v2.1.2; focus comes from the ride itself
- Manual biome / time-of-day / weather controls — zero-switch immersion; the Itinerary only boards a clicked station
- Synthetic accelerated day/night cycle — real UTC wall clock and astronomical sun position
- Scaled 72 km loop — replaced by the true 1:1 real-distance circuit
- `howler` — pure native Web Audio
- `@react-three/*` — plain Three.js WebGPU
- `three-stdlib` — three/addons
- `tailwindcss` — plain CSS tokens
<!-- docs:end retired -->
