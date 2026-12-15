# Carriage Interior Craft Pipeline

This document codifies Chill Window 2.0's reusable **6-stage Carriage Interior Craft Pipeline** for authoring, auditing, and verifying any current (`Car 02`, `Car 04`, `Car 05`, `Car 07`) or future rolling-stock interior inside **Layer 3B (`src/train-interior/`)**.

All interior craft is evaluated strictly from **real first-person passenger viewpoints (`WINDOW` mode)**—never from immersion-breaking dollhouse cutaway views. The application maintains strictly **3 immersive camera modes**: `WINDOW` (`1`), `EXTERIOR` (`2`), and `PLATFORM` (`3`), with permanently solid, opaque carriage roofs and walls.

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
| 6 | **Berth Privacy Curtains (包厢拉帘)** | `berthCurtain` | Animated pleated sliding privacy curtains (`berthCurtain`) on `Car 04` & `Car 05` + soft fabric swoosh foley |
| 7 | **Compartment Sliding Doors (包厢推拉门)** | `compartmentDoor` | Animated track-guided sliding compartment doors (`compartmentDoor`) on `Car 04` & `Car 05` + pneumatic track glide foley |

## Stage 5 — Author & Optimize in Blender 5.3 + Layer 3B Runtime
- Author geometry cleanly in `tools/asset-studio/blender/build_interior.py` and `build_train.py` with `1 m` metric UVs and semantic node names for animated parts (`sliding_door_leaf_*`, `vest_door_leaf_*`, `turntable`).
- Export & compress via `tools/asset-studio/optimize-assets.mjs` (`@gltf-transform` `dedup`/`prune`/`meshopt`, `cwebp`), staying strictly within CI budgets (`<= 10.0 MB` GLBs, `<= 4.0 MB` textures, `<= 550.0 KB` initial JS gzip).
- Wire runtime controllers, animation springs, and `CabinInteraction` raycast tags inside Layer 3B (`CarriageBuilder.ts`, `TrainConsist.ts`, `cabinProps.ts`, `CabinInteraction.ts`).

## Stage 6 — Multi-Angle Automated WebGPU Verification
Run the deterministic headless Chromium WebGPU verification harness:

```bash
npm run build
node scripts/verify-interior-pipeline.mjs --out-dir /path/to/captures
```

The harness boots at `1280x800` (`dpr = 1.5`), asserts:
- Strictly **3 camera modes** (`Window`, `Exterior`, `Platform`) with zero cutaway button
- `0` console errors, `0` page errors, `floatingTreeCount === 0`, `outOfTerrainBoundsTrees === 0`
- All 4 carriages (`Car 02`, `Car 04`, `Car 05`, `Car 07`) and all 7 interactive states (including writing, stamping, and persisting a `Travel Journal` note)
- Visually inspect every captured PNG before shipping!
