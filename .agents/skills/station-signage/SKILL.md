---
name: station-signage
description: Reusable photo-backed workflow for auditing, authoring, and verifying Chill Window station nameplates, track/platform numbers, overhead wayfinding boards, and backlit signage across all operators and tiers. Load before adding or editing station signs, operator sign presets, `src/stations/stationSignage.ts`, `sign_board` GLB geometry, or `signageAndFurniture` in `arch.json`.
---

# Station Signage (Photo-Backed Audit, Authoring & Verification)

> Order of work, proof, and checks for a station area: [`area-design`](../area-design/SKILL.md). Headhouse/platform architecture: [`station-craft`](../station-craft/SKILL.md).

This skill defines the repeatable workflow for making every station's platform nameplates, track/platform numbers, sector tags, and directional/overhead wayfinding boards match real station photographs—with zero blank boxes, zero copied country templates, crisp day/night backlit legibility, and near-zero Initial JS cost.

---

## 1. Architecture & File Map

| Layer | Responsibility | Key Files |
| --- | --- | --- |
| **Photo-Backed Config & Renderer (Lazy Chunk)** | Data-driven per-station signage schema, operator presets, high-DPI `CanvasTexture` painting (no Initial JS bloat, 0 new static textures). | `src/stations/stationSignage.ts` |
| **Runtime Binding & Night Backlighting** | Lazy-loads `stationSignage.ts`, binds `sign_board` / `departure_board` meshes on hero GLBs & procedural/district stations, updates backlit emissive smoothly from noon to night. | `src/stations/StationBuilder.ts` |
| **Hanging Departure PID Boards** | Live route & solar-time departure screen per operator/corridor (SBB, ÖBB, Amtrak NEC/Empire/Downeaster, MTA, MBTA, etc.). | `src/stations/StationDwellCraft.ts` |
| **Hero GLB Geometry (`sign_board` UV Panels)** | Double-sided hanging nameplates & track/sector boards snapped to column-free mid-bays (`<= 12` draw calls total, `TEXCOORD_0` kept by `/sign\|clock\|board/i`). | `tools/asset-studio/blender/station_common.py`, `tools/asset-studio/blender/station_tier2.py`, `tools/asset-studio/blender/stations/` |
| **Downeaster & MBTA Corridor Stations** | Single merged UV-mapped `sign_board` mesh per `stationPlan.ts` station (replaces blank painted rectangles; lazy-loaded). | `src/world/boston/portland/stationParts.ts`, `src/world/boston/portland/stationPlan.ts` |
| **Station Specs & Photo Pinning** | Pinned Wikimedia Commons / Panoramax `signPhotoRef`, operator palette, track labels, and verified vs. estimated notes. | `docs/landscape/stations/arch/` |

### Data-Driven Signage Schema (`StationSignageConfig`)

Every open station registers an explicit record in `src/stations/stationSignage.ts` (and pins its photo URL in `docs/landscape/stations/arch/<id>.arch.json` under `signageAndFurniture`):

- `style`: Operator visual system (`sbb-cobalt`, `oebb-blue`, `amtrak-nec`, `amtrak-downeaster`, `mbta-commuter`, `mta-metro-north-hudson`, `mta-metro-north-nh`, `nyc-penn-triband`, `boston-south-hub`, `providence-joint`, etc.).
- `primary`: Exact station nameplate wording as photographed (e.g., `Zürich HB`, `Salzburg Hbf.`, `New York · Penn Station`, `Rochester, NY`).
- `secondary` / `wayfinding`: Track/platform numbers, sector letters, concourse/exit arrows, or co-operator tag (`Gleis 4 / 5 · Sektor A–D`, `← Südtiroler Platz`, `← Moynihan Train Hall`).
- `photoRef`: Direct Wikimedia Commons / Panoramax file reference verified visually.
- `verified`: `'photo'` when every layout element was checked against a real platform photograph, or `'estimated'` with a note on what remains to confirm.

---

## 2. Five-Step Photo-Backed Workflow

1. **Photo Collection & Visual Inspection**
   - Query Wikimedia Commons categories (`Category:<Station>`, `Platforms at ...`, `Signs at ...`) for real platform-level sign photos.
   - Visually inspect each photo before writing code: record exact background hex, stripe/divider colors, border vs. borderless, alignment (left vs. centered), typography family, track/sector/exit wording, and mounting type (canopy hang, soffit rail, twin post, wall band).
   - Never assume neighbouring stations share an operator style (e.g., New Haven uses white MTA red-stripe boards; Poughkeepsie uses white MTA green-stripe boards; Providence pairs Amtrak cobalt with MBTA purple; Maine Downeaster stations are Amtrak navy, NOT MBTA purple).
2. **Schema & Spec Update**
   - Pin `signPhotoRef`, `operator`, `signStyle`, `trackLabels`, and `sectorLabels` in `docs/landscape/stations/arch/<id>.arch.json` (when the station has an arch file).
   - Add or update the station's `StationSignageConfig` entry in `src/stations/stationSignage.ts` and verify its PID header/track/service labels in `src/stations/StationDwellCraft.ts`.
3. **High-DPI Canvas & Backlight Craft**
   - Render at `1024×256` (4:1 wide boards) or `1024×512` (multi-band/atlas boards like Zürich HB), with `anisotropy = 8`, `LinearMipmapLinearFilter`, `SRGBColorSpace`, and generous inner margins so mipmaps never bleed border colors.
   - Keep `signMat` on standard `map` + `emissiveMap` (zero custom TSL node graphs per station -> zero WebGPU shader stalls). Clamp night `emissiveIntensity <= 0.56` so light enamel boards (MTA white, TCDD off-white) stay razor-sharp under AgX without bloom blowout while dark navy/cobalt boards read cleanly under dark canopies at noon and night.
4. **3D Mounting & Clearance (Zero Floating / Clipping)**
   - **Hero GLBs:** Use `add_sbb_hanging_sign` (or `add_platform_hanging_sign`) in `station_common.py`, emitting ONE merged `operator_station_signs` mesh (`mats['sign_board']`, `uv_mode='keep'`) so draw calls stay `<= 12`. Place BOTH window-facing (`facing='x'`) and cross-platform (`facing='z'`) boards in column-free mid-bays covering both forward and tail-first consist window ranges, with hanger rods terminating flush inside the canopy/soffit ceiling.
   - **District / Procedural / Downeaster Stations:** Mount window-facing and cross-platform signs cleanly inside the platform envelope (`|x| > 1.68 m`, clear of Track 2), sharing ONE `signMat` per station.
5. **Visual & Automated Verification**
   - Verify with close-up WebGPU screenshots (`1280×800 @ 1.5x`, zero console errors, respecting `/tmp/chill-window-gpu.lock`) at both **window-seat** and **platform eye-level** views across day and dusk/night:
     - Zero blank/untextured signboards or placeholder colour bars.
     - Crisp legible station name, track/platform numbers, and operator styling.
     - Zero z-fighting (face offset `>= 30 mm` proud of frame backing), zero floating hanger rods, zero clipping into trains, pillars, shelters, or canopies.

---

## 3. Exact Commands & Recipes

```sh
# 1. Rebuild upgraded hero station GLBs (Blender 5.3 + meshopt, 16-bit position quantization)
node tools/asset-studio/build-station-hero.mjs --only erie buffalo-depew rochester syracuse albany-rensselaer poughkeepsie new-haven-union providence

# 2. Static hero GLB gate (meshopt, 0 embedded images, sockets, Track 1/2 clearance, <= 12 draws)
npm run check:station-heroes

# 3. Bake Pack v2, build, and check all budgets (verify Initial JS <= 550 KB gz)
npm run build && npm run check:budgets && npm run check:release

# 4. Run signage, station, core, and skill/doc gates
npm run typecheck && npm run check:skills && npm run docs:check
npm run test:areas
```

---

## 4. Gotchas & Pitfalls

- **Initial JS Budget Headroom:** Keep `src/stations/stationSignage.ts` strictly lazy-loaded (`import('./stationSignage')`) from `StationBuilder.ts`. Synchronously allocate the `CanvasTexture` at its final dimensions (`1024×256` or `1024×512`) so WebGPU never encounters a texture dimension mismatch when the lazy painter populates it.
- **UV Stripping in `build-station-hero.mjs`:** Only meshes whose names match `/sign|clock|board/i` retain `TEXCOORD_0`. Always include `sign` or `board` in the mesh name (e.g. `operator_station_signs`).
- **`flipY` Convention:** glTF planar `sign_board` UVs expect `tex.flipY = false`, whereas Three.js `BoxGeometry` procedural boards expect `tex.flipY = true`. Set `flipY` explicitly per geometry source so text is never upside down or mirrored.
- **Reversing / Tail-First Consists (`setsOutTailFirst`):** On the US Empire & NEC open section, Car 10 leads out of Erie–Penn so the rider's window docks near both ends of the platform depending on travel direction. Always span window-facing signs along the full covered canopy length (`z ∈ [-130, +36] m`), not just near `z = 0`.
- **Line Bridges Passing Through `bindHeroStationGlb`:** `PortlandStationScenes` also passes line structures (`north-0`, `coast-0`) through `bindHeroStationGlb`. Only bind signage when the ID matches a real station or `r2-*` station pack—never attach PID boards or signs to bridges.

---

## 5. Open Gaps

- **Closed Stations (`!isStationOpen`):** Reusable operator presets (SNCF, China Railway HSR, JR Hokkaido, MÁV, Srbija Voz, BDŽ, TCDD, GR, ADY, KTZ, UK LNER) live in `src/stations/stationSignage.ts` ready for reuse, while per-station photo audits and hero GLB sign audits for closed sections happen as each section opens.
- **Headhouse Entrance Facade Lettering:** Street-side monumental carved/mounted facade signs (e.g. "UNION STATION" over New Haven / Erie porticoes) can be added as dedicated `sign_board` atlas cells in future Tier 1/2 hero passes.
