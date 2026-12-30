# Carriage Interior Craft Pipeline

This document codifies Chill Window 2.0's reusable **Carriage Interior Craft Pipeline** for authoring, auditing, and verifying any current (`Car 01`, `Car 02`, `Car 05`, `Car 06`) or future rolling-stock interior inside **Layer 3B (`src/train-interior/`)**. For the full end-to-end single-train-model workflow (both exterior rolling stock and interiors), see the repo skill [`.agents/skills/rolling-stock-craft/SKILL.md`](../.agents/skills/rolling-stock-craft/SKILL.md).

All interior craft is evaluated strictly from **real first-person passenger viewpoints (`WINDOW` mode)**—never from immersion-breaking dollhouse cutaway views. The application has **2 camera modes**: `WINDOW` (`1`) and `EXTERIOR` (`2`), with permanently solid, opaque carriage roofs and walls.

---

## Stage 1 — Collect Visual & Spatial References
- Gather multi-angle real interior & exterior photography plus train-simulator cabin breakdowns for the target rolling stock (seated window sightline, opposite bay/armchair, corridor perspective, vestibule/doorway detail, and exterior window-band cadence).
- Document key reference sources and visual invariants in [`REFERENCES.md`](../REFERENCES.md).
- Lock the carriage's exact exterior/interior window bay pitch (`2.20 m` standard SBB Giruno / Nightjet or `5.00 m` Deluxe Suite) before authoring geometry.

## Stage 2 — Audit Materials & WebGPU Optics
- **Non-Wood Modern Architectural PBR**: Bind exclusively to the shared 11-family WebP PBR library (`public/textures/pbr/`) via `TrainMaterialPalette.bindGlbMaterials()`—brushed anodized aluminum, Kvadrat acoustic wool, matte mineral composite panels, terrazzo vestibule tiles, and granite galley stone.
- **Texture Sampling Discipline**: Enforce `8x` anisotropic filtering (`DEFAULT_ANISOTROPY_CAP = 8`) via Layer 5 (`src/assets/AssetFoundation.ts`).
- **Clear Dusk/Night Glazing**: Keep central `82%` of window glazing optically clear with Fresnel sky reflection and subtle corner frost only.
- **Zero Runtime Shader Recompiles**: Drive all cabin lighting through the permanent `ActiveCarriageInteriorLightRig` (`3` floor-cleared `PointLight`s with `lightY - distance > 0`) modulated by `intensity` / emissive uniforms only—zero `scene.add` / `scene.remove` or light visibility toggling.

## Stage 3 — Audit Layout & Spatial Proportions
- Verify `1:1` window-bay alignment between exterior coach shell (`public/models/train/coach-*.glb`) and interior module (`public/models/interior/*.glb`).
- Verify every authored first-person `CarriageSeatPose` (`eye`, `look`, `maxYawDeg`, `maxPitchDeg`) has unobstructed sightlines through the glazing and across signature cabin props—zero clipping into headrests, mullions, arch bridges, or ceiling headers.
- Verify floor/table/bed prop clearance (e.g., Merino Throw `+0.025 m` above duvet crown, coffee/journal flush on bistro/pedestal tables with zero overlap).

## Stage 4 — Audit the 7 Diegetic Interior Interactables
Every carriage registers its exact capability flags in [`src/train-interior/CarInteriorSpec.ts`](../src/train-interior/CarInteriorSpec.ts) (`InteriorInteractableCapabilities`):

| # | Category | Capability Flag | 3D Fixture / Behavior |
|---|----------|-----------------|-----------------------|
| 1 | **Lights (灯)** | `lights` | Clickable reading/table/cove switches (`lamp` / `stove`) modulating intensity/emissive only + relay click foley |
| 2 | **Seats & Berths (更换位置)** | `seats` | Direct 3D clickable seats, berths, armchairs, pods & corridors (`[ / ]` or click) with `0.48 s` smooth eye-glide |
| 3 | **Coffee & Tea (咖啡)** | `coffee` | Clickable carafe / cup (`tea`) triggering animated steam burst + warm porcelain clink foley |
| 4 | **Travel Journal (可留言)** | `journal` | Clickable 3D `Travel Journal` (`journal`) opening lazy-loaded `TravelJournalModal` (`0 KB` boot JS) with station, real IANA `LOCAL TIME`, coordinates & weather stamp persisted in `localStorage` |
| 5 | **Window Blinds (窗帘)** | `windowBlind` | Animated top-down roller blinds (`curtain`) per window bay + whisper-quiet motorized shade foley |
| 6 | **Berth Privacy Curtains (包厢拉帘)** | `berthCurtain` | Animated pleated sliding privacy curtains (`berthCurtain`) on `sleeper` & `deluxe` + soft fabric swoosh foley |
| 7 | **Compartment Sliding Doors (包厢推拉门)** | `compartmentDoor` | Animated track-guided sliding compartment doors (`compartmentDoor`) on `sleeper` & `deluxe` + pneumatic track glide foley |

Viewpoint keeps the central seats and room shortcuts. Tap any visible chair or bunk, or use `[` and `]` to cycle every position. Aisle and sleeper corridor shortcuts show the direction of travel when the consist reverses. The physical chair stays in place. The first visible surface decides the click, including occupied seats and closed doors. The camera turns across the table in the lounge and settles at the destination in partitioned compartments.

Tap the upper wall rocker for cabin lamps and the lower panel for the cove. In Window view, `L`, `C`, `B`, `T`, and `J` operate the lights, cove, blinds, tea service, and journal. Props stay on their Blender sockets. The selected chair, lighting, shades, privacy curtain, and door are saved separately for each car when local storage is available.

## Stage 5 — Author & Optimize in Blender 5.3 + Named `socket_*` Empties + SHA-256 Asset Hashing
- **Blender 5.3 Named Socket Empties (Single Source of Truth)**: Author geometry cleanly in `tools/asset-studio/blender/build_interior.py` and `build_train.py` with `1 m` metric UVs, semantic animated nodes (`comp_door_leaf_*`, `vest_door_leaf_*`, `turntable`), and named `Empty` socket nodes via `make_socket()` (`socket_tea_service`, `socket_journal`, `socket_speaker`, `socket_lantern`, `socket_fern`, `socket_laptop`, `socket_throw`, `socket_table_lamp`, `socket_corridor_curtain`) carrying `extras: { hostSurface, surfaceBounds }`.
- **Runtime Resolution**: `CarriageBuilder.ts` and `cabinProps.ts` resolve prop, tea-service, lamp, and corridor-curtain transforms **first from the exported GLB `socket_*` nodes**, falling back to typed specs only in offline unit tests without HTTP GLB loading.
- **Per-File SHA-256 Content-Hash Manifest**: `scripts/generate-asset-hashes.mjs` (invoked automatically by Vite, `npm run assets:build`, and `npm run assets:optimize`) hashes every `.glb` in `public/models/` and `.webp` in `public/textures/` into `src/generated/assetHashes.ts` so `withAssetVersion()` emits `?h=<8-char-sha256>`—automatically busting 1-year `immutable` browser/CDN caches on any changed file while keeping unchanged assets cached.
- **Static GLB Contact & Duplicate-ID CI Gate (`scripts/ci/check-interiors.mjs`, wired into `npm run check:budgets`)**: Directly parses exported GLBs in Node and fails CI immediately if any required `socket_*` node is missing, any rigid prop floats `> 5 mm` above or penetrates `> 20 mm` below its host surface or overhangs its horizontal footprint, any carriage registers duplicate interactable/socket IDs, or any prop GLB embeds forbidden duplicate sub-meshes (e.g. a baked notebook inside `tea-service.glb`).

## Stage 6 — Multi-Angle 0°/180° Automated WebGPU Matrix Verification
Run the deterministic headless Chromium WebGPU matrix sweep:

```bash
npm run build
npm run check:budgets
node scripts/verify-interior-pipeline.mjs --out-dir /path/to/captures
```

The harness boots at `1280x800` (`dpr = 1.5`), asserts:
- **2 camera modes** (`Window`, `Exterior`) with zero cutaway button
- Click both facing window chairs and the wall switch from each resting position, checking camera direction and light state.
- Full **4-carriage × all-seat × `0° / 180°` yaw matrix sweep** (all registered positions) with center-frustum near-occlusion raycasting (`dist < 0.55 m` against opaque meshes = FAIL)
- `100%` of props resolved from Blender GLB sockets, `0` duplicate interactable IDs, `100%` of `/models/*` and `/textures/*` requests carrying valid `?h=<8-char-sha256>` hashes
- `0` console errors, `0` page errors, `floatingTreeCount === 0`, `outOfTerrainBoundsTrees === 0`
- All 7 interactive states (including writing, stamping, and persisting a `Travel Journal` note)
- Visually inspect every captured PNG before shipping!
