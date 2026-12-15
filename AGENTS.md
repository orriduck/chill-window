# Chill Window 2.0 — Engineering Guidelines

Chill Window 2.0 is a 3D globe-trotting scenic railway focus experience built with **Three.js WebGPU/TSL**, **React 19**, **Zustand**, and **pure native Web Audio API**, deployed to **Cloudflare Workers Static Assets**.

## Architecture & Rendering Invariants

1. **WebGPU/TSL Only**: Import exclusively from `three/webgpu` and `three/tsl`. Never introduce legacy GLSL `ShaderMaterial` or `RawShaderMaterial`. Preserve `WebGPURenderer` with automatic `forceWebGL` fallback, `AgXToneMapping`, and the 3-tier `RenderPipeline` fallback ladder.
2. **Permanent Light Pool & Cutaway Contract**: Keep the permanent 5-`PointLight` interior light pool mounted for the entire session (zero runtime `scene.add` / `scene.remove` of lights) with strict floor clearance (`lightY - distance > 0`) to prevent under-chassis light leaks. Dynamic cutaway materials must obey the opaque-when-closed contract (`opacity >= 0.99 => transparent = false, depthWrite = true`).
3. **<!-- docs:begin car-count -->16<!-- docs:end car-count -->-Car Modern Nordic Express & <!-- docs:begin station-count -->190<!-- docs:end station-count -->-Station Global Network**: Maintain the <!-- docs:begin car-count -->16<!-- docs:end car-count -->-car (~<!-- docs:begin consist-length-m -->301<!-- docs:end consist-length-m --> m) GPU-instanced Modern Nordic Express (`src/train/TrainConsist.ts`) on the continuous <!-- docs:begin station-count -->190<!-- docs:end station-count -->-station, <!-- docs:begin circuit-km -->44,771<!-- docs:end circuit-km --> km 1:1 real-distance planetary loop (`src/world/GlobalRailNetwork.ts`) backed by the unified 3-ring concentric terrain (`UnifiedWorldSurface.ts`, `ConcentricTerrainSystem.ts`) with the hard invariant `floatingTreeCount === 0 && outOfTerrainBoundsTrees === 0`. Every station carries one of <!-- docs:begin region-count -->25<!-- docs:end region-count --> landscape regions (`src/world/regions/`); region art follows [`docs/LANDSCAPE_PLAN.md`](docs/LANDSCAPE_PLAN.md) and must pass `regionContract.test.ts`.
4. **Zero-Switch Immersion UX**: Never add manual biome, time-of-day, or weather override controls to the UI. The Global Rail Atlas's only control is click-to-board (a station dot or timetable row docks the train at that platform), keep `>95%` of the viewport unobstructed, use system typography (zero Google Fonts CDN), and keep pure native Web Audio strictly muted on boot.
5. **Blender 5.3 + Meshopt/WebP PBR Asset Foundry & Structural Guards**: Author 3D assets via `tools/asset-studio/` (Blender 5.3 `bpy`/`bmesh` with 1 m metric UVs, named `socket_*` Empties as the single coordinate source of truth for carriage props & corridor rails, `@gltf-transform` `dedup`/`prune`/`meshopt`, `cwebp` encoding) and share the tileable WebP PBR material library (`public/textures/pbr/`) + foliage/bark maps (`public/textures/foliage/`) through `SharedTextureCache`. Every `/models/*.glb` and `/textures/*.webp` URL must flow through `withAssetVersion()` backed by the build-time per-file SHA-256 manifest (`src/generated/assetHashes.ts` -> `?h=<8-char-sha256>`). Stay within CI budgets (`<= 10 MB` GLBs, `<= 4 MB` textures, `<= 550 KB` initial JS gzip) and pass `scripts/ci/check-interiors.mjs` (wired into `npm run check:budgets`).
6. **Rolling-Stock Craft Skill**: Load [`.agents/skills/rolling-stock-craft/SKILL.md`](.agents/skills/rolling-stock-craft/SKILL.md) whenever authoring, upgrading, fixing, or auditing any exterior rolling-stock model or carriage interior.
7. **Landscape Acceptance Skill**: Load [`.agents/skills/landscape-acceptance/SKILL.md`](.agents/skills/landscape-acceptance/SKILL.md) before starting, reviewing, or merging any station, region, ring, or horizon art; score it with `npm run score:landscape` and commit the scorecard with the PR.

## Performance & Verification Gates

- **Steady 45 FPS Cap**: The render loop is capped at a steady 45 FPS on every device and refresh rate (`src/core/FrameLimiter.ts`, accumulator paced against rAF timestamps) to cut GPU/CPU load and heat; never raise the cap. All motion must stay time-based (`dt`), and skipped rAF ticks do no simulation or render work. Maintain `<= 220` active draw calls, zero UI/mode-switch WebGPU stalls, zero console/page errors, and a steady 45 FPS cruise with even frame pacing verified via `npm run verify:visual` (part of `npm run verify:release`).
- **Mandatory Gates Before Commit/Push**: run `npm run verify:release` (one command; `-- --ci` skips the WebGPU browser checks, which CI also skips). It covers:
  - `npm run typecheck`
  - `npm run build`
  - `npm test` (includes `src/__tests__/renderStability.test.ts`, the rendering-stability baseline)
  - `npm run check:budgets`
  - `npm run check:release`
  - `npm run docs:check` (run `npm run docs:sync` after changing stations, cars, scripts, shortcuts or the version)
  - `npx wrangler deploy --dry-run`
- **Lighting Changes**: run `npm run bench:lighting -- --label before` before and `-- --label after --compare before` after; attach the numbers and images to the PR.
- **Scope & Hygiene**: Edit only files relevant to the current task. Document major architectural or visual references in [`REFERENCES.md`](REFERENCES.md). Do not reintroduce retired libraries (`howler`, `@react-three/*`, `three-stdlib`, `tailwindcss`).
