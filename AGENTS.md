# Chill Window 2.0 — Engineering Guidelines

Chill Window 2.0 is a 3D globe-trotting scenic railway focus experience built with **Three.js WebGPU/TSL**, **React 19**, **Zustand**, and **pure native Web Audio API**, deployed to **Cloudflare Workers Static Assets**.

## Architecture & Rendering Invariants

1. **WebGPU/TSL Only**: Import exclusively from `three/webgpu` and `three/tsl`. Never introduce legacy GLSL `ShaderMaterial` or `RawShaderMaterial`. Preserve `WebGPURenderer` with automatic `forceWebGL` fallback, `AgXToneMapping`, and the 3-tier `RenderPipeline` fallback ladder.
2. **Permanent Light Pool & Cutaway Contract**: Keep the permanent 5-`PointLight` interior light pool mounted for the entire session (zero runtime `scene.add` / `scene.remove` of lights) with strict floor clearance (`lightY - distance > 0`) to prevent under-chassis light leaks. Dynamic cutaway materials must obey the opaque-when-closed contract (`opacity >= 0.99 => transparent = false, depthWrite = true`).
3. **<!-- docs:begin car-count -->8<!-- docs:end car-count -->-Car Modern Nordic Express & <!-- docs:begin station-count -->191<!-- docs:end station-count -->-Station Global Network**: Maintain the <!-- docs:begin car-count -->8<!-- docs:end car-count -->-car (~<!-- docs:begin consist-length-m -->188<!-- docs:end consist-length-m --> m) GPU-instanced Modern Nordic Express (`src/train/TrainConsist.ts`) on the continuous <!-- docs:begin station-count -->191<!-- docs:end station-count -->-station, <!-- docs:begin circuit-km -->44,854<!-- docs:end circuit-km --> km 1:1 real-distance planetary loop (`src/world/GlobalRailNetwork.ts`) backed by the unified 3-ring concentric terrain (`UnifiedWorldSurface.ts`, `ConcentricTerrainSystem.ts`) with the hard invariant `floatingTreeCount === 0 && outOfTerrainBoundsTrees === 0`. Every station carries one of <!-- docs:begin region-count -->25<!-- docs:end region-count --> landscape regions (`src/world/regions/`); region art follows [`docs/LANDSCAPE_PLAN.md`](docs/LANDSCAPE_PLAN.md) and must pass `regionContract.test.ts`.
4. **Zero-Switch Immersion UX**: Never add manual biome, time-of-day, or weather override controls to the UI. The Itinerary only chooses a station: a station dot or timetable row selects it and the map shows its leg, and the start button then docks the train at that platform. Nothing loads before that button. Only finished stations are open (`src/world/openStations.ts`); the others are listed but disabled, and the train runs to and fro between the ends of the open section. The one other station choice is the entry screen, which is there while the ride still loads: continue the saved ride or choose a start station (which opens the Itinerary). Keep `>95%` of the viewport unobstructed and use self-hosted interface fonts with system fallbacks (zero Google Fonts CDN). Pure native Web Audio stays silent until the entry click; that click starts the train sound only. The two volume sliders are the only sound level: no mute button. Background music uses exclusive toggles from `src/audio/radioChannels.ts` (currently one on-demand track, `Glass and Iron`, under `public/audio/` routed through `withAssetVersion()`; off by default; pressing the active one turns it off), saved with the ride. All train, space, rain, creak, chime and foley sounds remain pure native Web Audio.
   **Seamless Stops**: At an open station with more line ahead the train goes on without a turn. The train, the camera, the track and the scenery keep their place through arrival, dwell and departure: no jump, no rebuild, no loading screen. `src/__tests__/core/seamlessRide.test.ts` checks every open section.
5. **Blender 5.3 + Meshopt/WebP PBR Asset Foundry & Structural Guards**: Author 3D assets via `tools/asset-studio/` (Blender 5.3 `bpy`/`bmesh` with 1 m metric UVs, named `socket_*` Empties as the single coordinate source of truth for carriage props & corridor rails, `@gltf-transform` `dedup`/`prune`/`meshopt`, `cwebp` encoding) and share the tileable WebP PBR material library (`public/textures/pbr/`) + foliage/bark maps (`public/textures/foliage/`) through `SharedTextureCache`. Every `/models/*.glb` and `/textures/*.webp` URL must flow through `withAssetVersion()` backed by the build-time per-file SHA-256 manifest (`src/generated/assetHashes.ts` -> `?h=<8-char-sha256>`). Stay within CI budgets ([`docs/ASSET_LOADING.md`](docs/ASSET_LOADING.md)): shared assets `<= 20 MB`, downloaded at the first load; assets of one leg `<= 40 MB`, downloaded one leg ahead while "Depart" waits, with simple models on failure, and released behind the train; one station pack `<= 8 MB` raw and `<= 3 MB` gzip; `<= 550 KB` initial JS gzip; new textures in KTX2. Bytes count as transferred. Also pass `scripts/ci/check-interiors.mjs` (wired into `npm run check:budgets`).
6. **Rolling-Stock Craft Skill**: Load [`.agents/skills/rolling-stock-craft/SKILL.md`](.agents/skills/rolling-stock-craft/SKILL.md) whenever authoring, upgrading, fixing, or auditing any exterior rolling-stock model or carriage interior. Judge the result with [`.agents/skills/train-acceptance/SKILL.md`](.agents/skills/train-acceptance/SKILL.md) (`npm run score:landscape -- --train`) and report the scorecard results in chat. **One model per train type**: the player's, passing, parked and yard trains of a type all draw the same model (`src/train/TrainExteriors.ts`). When a type is rebuilt, outside or inside, delete every file and code path it replaces in the same PR. A lighter far version is allowed only if the frame rate needs it, and the build must make it from the same source.
7. **Landscape Acceptance Skill**: Load [`.agents/skills/landscape-acceptance/SKILL.md`](.agents/skills/landscape-acceptance/SKILL.md) at the end of a work package and before you call a station or region done; score it with `npm run score:landscape` and report the scorecard results in chat.
8. **Building Method**: Load [`.agents/skills/area-design/SKILL.md`](.agents/skills/area-design/SKILL.md) before building or improving any station, its surroundings, the open line or a region, and before choosing the next scenery task. It is the only method, in five rounds: collect the data, build, refine, find suspicious places, cross-check them against a second source and fix them. A change to land, streets, bridges, rivers, houses, a station kit or a line starts and ends with the open-line inspector (`node tools/station-refs/suspects.mjs --line <station>|all`): compare with `main`, bring no new fault, and put the counts in the PR. The craft skills only say how to build one part.
9. **Track Tool**: Load [`.agents/skills/track-tool/SKILL.md`](.agents/skills/track-tool/SKILL.md) before you add, change or judge any track, switch, siding, yard or track bed. The tool lays every track; no other code draws a rail, a sleeper or ballast.
10. **Sound, Start-Up and HUD**: Load [`.agents/skills/audio-craft/SKILL.md`](.agents/skills/audio-craft/SKILL.md) before you change a sound, and [`.agents/skills/runtime-ux-resilience/SKILL.md`](.agents/skills/runtime-ux-resilience/SKILL.md) before you change renderer start-up, the loading cover, the error screen or the HUD.

## Performance & Verification Gates

- **Steady 45 FPS Cap**: The render loop is capped at a steady 45 FPS on every device and refresh rate (`src/core/FrameLimiter.ts`, accumulator paced against rAF timestamps) to cut GPU/CPU load and heat; never raise the cap. All motion must stay time-based (`dt`), and skipped rAF ticks do no simulation or render work. A steady 45 FPS on a named machine is the limit; 220 active draw calls is a guide: above it, look for the cause and let the frame rate decide. Maintain zero UI/mode-switch WebGPU stalls, zero console/page errors, and a steady 45 FPS cruise with even frame pacing verified via `npm run verify:visual` (part of `npm run verify:release`).
- **Mandatory Gates Before Commit/Push**: run `npm run verify:release` (one command; `-- --ci` skips the WebGPU browser checks, which CI also skips). It covers:
  - `npm run typecheck`
  - `npm run build`
  - `npm test` (every test group, with `src/__tests__/core/renderStability.test.ts`, the rendering-stability baseline)
  - `npm run check:budgets`
  - `npm run check:release`
  - `npm run docs:check` (run `npm run docs:sync` after changing stations, cars, scripts, shortcuts or the version)
  - `npx wrangler deploy --dry-run`
- **Lighting Changes**: run `npm run bench:lighting -- --label before` before and `-- --label after --compare before` after; report the numbers and visual findings in chat without recording or committing media.
- **Scope & Hygiene**: Edit only files relevant to the current task. Document major architectural or visual references in [`REFERENCES.md`](REFERENCES.md). Do not reintroduce retired libraries (`howler`, `@react-three/*`, `three-stdlib`, `tailwindcss`).

## Tests

- **Test Rule**: Write a test for a result that a rider or contributor would notice, never for the implementation. One fault, one test. No skill or doc asks for more tests than this.
- **CI runs only `src/__tests__/core/`** (`npm run test:ci`): saves, the ride and its stops, boarding, holes in the land, stable rendering, silence before the entry click, station pack loading and release files.
- **Every other group runs on your machine.** Before you open a PR, run `npm run test:areas` and name the groups that ran in the PR. It runs `core`, the groups of your changed files and every group whose tests import one (`-- --list` only prints them). One group: `npx vitest run src/__tests__/<group>/`.

| Group | Run it when you touch |
| --- | --- |
| `train` | `src/train*/`, `src/rolling-stock/`, `src/camera/`, `public/models/`, `tools/asset-studio/` |
| `track` | rail, route and terminus code in `src/world/`, `src/world/boston/`, `src/generated/`, `tools/station-refs/` |
| `roads` | streets, crossings, towns, `StationKitGeometry.ts` |
| `land` | terrain, vegetation and regions in `src/world/`, `src/atmosphere/`, `public/textures/` |
| `stations` | `src/stations/`, `src/world/stations/`, `public/stations/`, `tools/station-packs/` |
| `ui` | `src/ui/`, `src/store/` |
| `tools` | `scripts/` |

A change to `package.json`, the Vite or TypeScript config, the test setup, or a `src/` file that no group claims runs every group. The exact map is in `scripts/test-areas.mjs`.

- **A new test goes in the folder of its area.** Put it in `core` only if a rider would notice the fault after a change anywhere, and it runs in seconds. A test outside these folders never runs in CI.
- The weekly audit runs every group with `AUDIT_ALL=1`.

## Verification reporting

Report verification results directly in chat. Do not record screenshots or comparison videos, or commit generated verification media, scorecards, timing dumps or review attachments. Preserve production assets (including the README product screenshots in `docs/media/`), real reference/geographic inputs, design specifications and required test fixtures. This reporting policy supersedes older attachment instructions in the craft skills and verification guides.
