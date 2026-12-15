---
name: rolling-stock-craft
description: Single-train-model craft, upgrade, and iteration workflow for Chill Window 2.0 covering both sculpted Blender 5.3 exterior rolling stock (Layer 2 & 3A) and living first-person carriage interiors (Layer 3B). Load this skill whenever authoring, upgrading, fixing, or auditing any locomotive, coach shell, carriage interior, cabin prop, sleeper berth, corridor curtain, or rolling-stock livery in this repository.
---

# Rolling-Stock Craft Workflow (Chill Window 2.0)

Use this 7-stage pipeline whenever adding, upgrading, or auditing a train model (exterior shell or carriage interior). Do not skip stages or eyeball proportions from memory.

---

## Stage 1 — Collect Multi-Angle References

- Gather multi-angle real exterior and interior photography plus train-simulator rolling-stock anatomy breakdowns (`Train Sim World` / `Train Simulator`) before writing geometry code.
- Archive key visual references and proportions in [`REFERENCES.md`](../../../REFERENCES.md).
- Lock structural dimensions up front: exact carriage length (`18.0 m`), width (`3.04 m`), floor height (`CARRIAGE_FLOOR_Y = 1.08 m`), window-bay pitch (`2.20 m` standard Giruno/Nightjet or `5.00 m` Deluxe Suite), and flush roofline continuity across lead power car, coaches, and gangway bellows.

## Stage 2 — Define Composable Domain Specs

- Register exterior rolling-stock models and regional passing liveries declaratively in Layer 2 (`src/rolling-stock/TrainModelSpec.ts`, `TrainModelRegistry.ts`).
- Register every selectable passenger interior in Layer 3B (`src/train-interior/CarInteriorSpec.ts`) with:
  - One **single canonical interior style** per train model (`CANONICAL_CABIN_STYLE` — no multi-theme switcher).
  - Explicit 7-capability flags (`lights`, `seats`, `coffee`, `journal`, `windowBlind`, `berthCurtain`, `compartmentDoor`).
  - Matching `CarriageSeatPose` entries (`eye`, `look`, `maxYawDeg`, `maxPitchDeg`) for every seat, berth, pod, and corridor viewpoint.

## Stage 3 — Evaluate Materials & Lighting

- **Non-Wood Architectural PBR**: Bind exclusively through `TrainMaterialPalette.bindGlbMaterials()` to the shared tileable WebP PBR library (`public/textures/pbr/`) via `SharedTextureCache` (`8×` anisotropy cap, trilinear mipmaps, strict `tex.image != null` guard before cloning).
- **WebGPU/TSL Only**: Import exclusively from `three/webgpu` and `three/tsl`. Never introduce legacy GLSL `ShaderMaterial` or `RawShaderMaterial`.
- **Glazing Contrast**: Keep the central interior glazing optically clear with Fresnel sky reflection and corner-only frost, paired with warm dusk/night exterior contrast.
- **Zero Runtime Shader Recompiles**: Drive interior lighting strictly through the permanently mounted, floor-cleared `PointLight` rig (`lightY - distance > 0`) modulated by `intensity` and emissive uniforms only — zero runtime `scene.add` / `scene.remove` or light visibility toggling.

## Stage 4 — Evaluate Spatial Layout & Author Blender Sockets

- **Blender 5.3 Asset Foundry (`tools/asset-studio/blender/`)**: Author sculpted geometry with `1 m` metric UVs (`foundry_common.py`, `build_train.py`, `build_interior.py`).
- **Train-Sim Exterior Anatomy**: Model rooftop pantographs, HVAC fairings, HV busbars, corrugated Jacobs gangway bellows, railhead-seated air-suspension bogies with animated `wheel_axle_*` pivots, beveled window gaskets, recessed door tracks/ready LEDs, and distance-tiered exterior LODs (`LOD0`–`LOD2`).
- **Solid Opaque Interiors**: Keep carriage roofs and walls permanently solid and opaque across strictly 3 immersive camera modes (`Window`, `Exterior`, `Platform`) — never add a dollhouse cutaway mode.
- **Corridor-Parallel Privacy Curtains**: Mount sleeper/suite privacy curtains strictly parallel to the corridor partition along the `Z` axis (`slideAxis: 'z'`), tucked tight when open so they never cut perpendicularly across horizontal beds or block `0°`/`180°` sightlines.
- **Named Blender `socket_*` Empties (Single Source of Truth)**:
  - Export named Blender `Empty` socket nodes via `make_socket()` inside both coach shells (`interior_sockets` group at `y = FLOOR_Y`) and modular furniture GLBs (`lounge-table.glb`, `armchair.glb`, `bistro-bench.glb`, `sleeper-berth.glb`, `sleeper-deluxe.glb`, `cafe-counter.glb`): `socket_tea_service`, `socket_journal`, `socket_speaker`, `socket_lantern`, `socket_fern`, `socket_laptop`, `socket_throw`, `socket_table_lamp`, `socket_corridor_curtain`.
  - Include `extras = { hostSurface, surfaceBounds: [minX, maxX, minZ, maxZ, topY] }` on surface sockets so runtime (`CarriageBuilder.ts` / `cabinProps.ts`) and static CI (`scripts/ci/check-interiors.mjs`) share ONE mathematical source of truth.
  - Place small tabletop/audio props on dedicated tables, shelves, or ledges — never perched on bed cushion corners.

## Stage 5 — Audit & Wire All 7 Interior Interactables

Verify every selectable carriage wires its declared capabilities via `CabinInteraction.ts`:

1. **Lights**: Clickable switches/lamps (`lamp` / `stove`) modulating intensity/emissive only + relay foley.
2. **Seats & Berths**: Clickable 3D seat triggers + `[ / ]` cycling with smooth eye-glide and full unrestricted `360°` interior yaw (`-55°..+60°` pitch, shortest-path recenter).
3. **Coffee & Tea**: Strictly one `InteractiveTeaService` (`tea-service.glb`) per carriage with steam burst + porcelain foley — zero baked duplicate notebooks/pens inside `tea-service.glb`.
4. **Travel Journal**: Strictly one clickable `Travel Journal` (`prop-sketchbook.glb`) per carriage opening the lazy-loaded `TravelJournalModal` stamped with station, real IANA local time, coordinates, and weather.
5. **Window Roller Blinds**: Top-down motorized roller shades (`curtain`) per window bay.
6. **Berth / Suite Privacy Curtains**: Corridor-parallel pleated linen curtains (`berthCurtain`) where `capabilities.berthCurtain` is true (`Car 04`, `Car 05`).
7. **Compartment Sliding Doors**: Track-guided sliding corridor doors (`compartmentDoor`) extracted from GLB `comp_door_leaf_*` nodes where `capabilities.compartmentDoor` is true (`Car 04`, `Car 05`).

## Stage 6 — Build, Content-Hash & Static CI Gates

Run all build and static verification gates before visual testing or committing:

```sh
npm run assets:build        # Blender 5.3 export -> Meshopt/WebP optimize -> auto-refresh SHA-256 manifest
npm run typecheck           # 0 TypeScript errors
npm test                    # Vitest suite (socket contracts, SHA-256 coverage, ground contact, UX)
npm run build               # Production bundle (initial JS gzip <= 550.0 KB)
npm run check:budgets       # Budgets (GLBs <= 10 MB, textures <= 4 MB), SHA-256 freshness,
                            # 0 unhashed static URLs, & static GLB socket/contact/duplicate-ID gate
npx wrangler deploy --dry-run
```

Every `/models/*.glb` and `/textures/*.webp` URL must flow through `withAssetVersion()` backed by `src/generated/assetHashes.ts` (`?h=<8-char-sha256>`) so 1-year `immutable` CDN/browser caches bust automatically on any asset change.

## Stage 7 — Multi-Angle 360° & Multi-Zoom WebGPU Evaluation

Verify real rendered output in headless Chromium WebGPU before shipping:

1. **Full 4-Car × All-Seat `0° / 180°` Matrix Sweep**:
   ```sh
   node scripts/verify-interior-pipeline.mjs --out-dir /path/to/captures
   ```
   Assert across EVERY carriage × EVERY seat at both `0°` and `180°` yaw: `0` near-occlusion hits (`dist < 0.55 m` against opaque meshes), `0` duplicate interactable IDs, `100%` of props resolved from Blender GLB sockets, `100%` of `/models/*` and `/textures/*` requests carrying valid `?h=<sha256>`, `floatingTreeCount === 0`, and `0` console/page errors.
2. **Multi-Zoom Exterior Audit** (when modifying exterior rolling stock):
   ```sh
   node scripts/verify-zoom-quality.mjs
   ```
   Inspect `18 m / 65 m / 190 m / 340 m` bands for LOD stability, flush rooflines, and zero moiré or clipping.
3. **65-Second Retina 1.5× WebGPU Soak**:
   ```sh
   node scripts/verify-stage2-perf.mjs --seconds=65
   ```
   Assert locked **60 FPS** (`avg <= 17.5 ms`, `p95 <= 18.0 ms`, `framesOver50ms === 0`, `texDelta === 0`, `floatingTreeCount === 0`, `0` console/page errors).
4. **Direct Visual Inspection**: Open and visually inspect every captured PNG before committing or deploying.
