---
name: station-surroundings-10km
description: Author, upgrade, and verify the 10 km surroundings of any Chill Window station — OSM Rings A/B/C/D and 2–10 km corridor, streets & Road Stages A1–B2 (roadGraph + roads.png SDF), coastline sea polygonization, steep-slope grounding, seasonal snowline & zero-texture apron detail, and Pack v2 streaming. Load before editing station kits, street/road compilers, coastline extraction, kit ground materials, or station pack baking.
---

# Station Surroundings (0–10 km)

This skill governs everything **outside the station building/platforms** within `10 km` of a station stop: OSM building rings (`A/B/C/D` + `2–10 km` corridor), road networks (`Road Stages A1–B2`), water & `natural=coastline`, `terrain.bin` DEM grounding, seasonal snowline/apron shading, and Pack v2 streaming.

> **Scope boundary:** Do not use this skill to sculpt station headhouses/platforms (use [`station-craft`](../station-craft/SKILL.md)), trace main-line `realTrack` curves or trackside furniture (use [`railway-craft`](../railway-craft/SKILL.md)), or tune open-line forests/horizons beyond station kits (use [`en-route-scenery`](../en-route-scenery/SKILL.md)).

---

## 1. Architecture & File Map

| Subsystem | Authoring / Offline Bake | Runtime |
| --- | --- | --- |
| OSM Ring A/B/C/D + land cover (`lc`) | `tools/station-refs/lib/derive.mjs`, `rings.mjs`, `outer.mjs`, `corridor.mjs`, `kit.mjs` | `src/world/stations/StationKitGeometry.ts`, `StationSurroundings.ts`, `stationKits.ts` |
| Street graph & Road Stage A1–B1b | `tools/station-refs/lib/streets.mjs`, `roadGraph.mjs`, `tools/station-packs/bakeGlb.mjs` | `buildRoads`, `buildTram`, `buildStreetProps` (`StationKitGeometry.ts`), `roadMarkingRules.ts` |
| Road Stage B2 (2–10.5 km SDF splat) | `tools/station-packs/bakeRoadSplat.mjs` (`roads.png`, 4-bit gray PNG) | `src/world/stations/roadSplat.ts`, `WorldStreamer.ts` (terrain), `StationKitMaterials.ts` (kit pads) |
| Coastline sea/bay polygonization | `tools/station-refs/lib/coastline.mjs` (called by `derive.mjs` & `corridor.mjs`) | `buildWater` (`StationKitGeometry.ts`) |
| Station DEM (`terrain.bin`) | `tools/station-refs/lib/terrain.mjs`, `terrainGrid.mjs` (`121×121 @ 150 m` Int16 dm) | `applyStationKitFlatten` (`stationKits.ts`), `UnifiedWorldSurface.ts` |
| Seasonal snowline & apron micro-detail | Zero extra textures (reuses `SharedSeamlessTslNoiseLUT`) | `src/world/stations/StationKitMaterials.ts` (`evaluateKitSnowMask`, `groundWithSplat`) |
| Pack v2 bundler & cache streaming | `tools/station-packs/bake.mjs`, `bakeGlb.mjs` | `src/world/stations/StationPackLoader.ts` (`chill-window-packs-v1`) |

### Ring & Corridor Radii

| Ring | Radius / Band | Content | Runtime Geometry / LOD |
| --- | --- | --- | --- |
| **Ring A** | `0–0.5 km` | Nearest buildings, street furniture, tram, detailed junctions/crossings | Baked into `scene.glb` (`EXT_meshopt_compression`), `receiveShadow = true` |
| **Ring B / Bfar** | `0.5–2.0 km` | Full urban block massing (`2 km` chunks), merged far blocks | Built incrementally (`BUILD_BUDGET_MS = 3`, boot `14 ms`), dither swap at `STATION_KIT_B_LOD_M = [1300, 1700]` m |
| **Corridor (`e`/`ef`)** | `2.0–10.0 km` | Buildings (`≤ 700 m` of real line), water (`≤ 1.8 km`, clipped `7.4 km`), `250 m` `ct` tiles | `4 km` far chunks (`CORRIDOR_FAR_CHUNK_M = 4000`); tiles with `>= 20%` cover suppress procedural trees/grass |
| **Ring C / D** | `2.0–10.0 km` | Skyline tiles, landmarks (`>= 25 m`), `200×200` `rings.D.cover` (`lc`) | Baked into `scene.glb`; `lc` controls `stationKitTreeKeep` (`1 km` edge fade) |
| **Roads 0–2 km** | `0–2.0 km` | Full filleted junctions & crossings `≤ 600 m`, boundary-preserving simplification `600–2000 m` (`3–4` vertex target) | Baked into `scene.glb` (`roads`, `roads_outer`, `EXT_mesh_gpu_instancing` props) |
| **Roads 2–10.5 km** | `1.975–10.5 km` | 4-bit grayscale SDF `roads.png` (`max 2048 px`, `cls 0..7`, rail ballast masked) | Sampled in `WorldStreamer.ts` terrain shader + `StationKitMaterials.ts` corridor pads with `fwidth` anti-aliasing |

---

## 2. Exact Commands & Verification Gates

```sh
# Full station surroundings refresh (keep Geofabrik extracts across chained steps)
npm run refs:stations -- streets --only <id> --keep-extracts
npm run refs:stations -- osm --rederive --only <id> --keep-extracts
npm run refs:stations -- visual --only <id>
npm run refs:stations -- palette --only <id>
npm run refs:stations -- viewpoints --only <id>
npm run refs:stations -- corridor --only <id>
npm run refs:stations -- kit --only <id>
npm run packs:bake

# Static & unit verification (no GPU)
npx vitest run src/__tests__/stationRings.test.ts src/__tests__/roadMetrics.test.ts src/__tests__/roadTerrainConformance.test.ts src/__tests__/stationKitSnowApron.test.ts
npm run check:packs

# Muted WebGPU visual & streaming verification (wrap in GPU lock when concurrent workers run)
npm run build
node scripts/probe-station-packs.mjs ride-<id>
npm run score:landscape -- --station <id> --runs 3 --approach
```

### Hard Budgets & Invariants

- **Pack v2 size (`scripts/ci/check-packs.mjs`):** `<= 4.0 MiB` raw and `<= 1.50 MiB` gzip per station pack; `public/packs/index.json <= 32 KB` gzip.
- **WebGPU Fragment sampled-texture cap (`WorldStreamer.ts`):** `terrainMat` sits at **15 / 16** sampled textures after Stage B2 (`roads.png`). **Never** add a 16th/17th texture binding to `terrainMat` without retiring an existing fetch first; derive roughness/detail from existing albedo or `SharedSeamlessTslNoiseLUT`.
- **Zero floating buildings on steep DEM (`StationKitGeometry.ts`):** `buildRingB`, `buildRingBFar`, `buildRingC`, and `buildRingD` sample all footprint corners (`<= 16` verts) for minimum base height (`floating > 0.5 m === 0`, proven on `istanbul-marmaray` Üsküdar and `tbilisi-central` Kura canyon).
- **Exact reserve-box exclusion (`placedBlocked()`):** uses Liang-Barsky segment-vs-AABB intersection so diagonal building edges never clip yard or track reserve boxes even when all 4 corners lie outside.
- **Rebase safety:** `UnifiedWorldSurface`, `WorldStreamer`, and `ForestLodSystem` must refresh their `stopWorldPos` closure identity whenever `spline.getRebaseVersion()` increments so `stationKits.ts`'s `WeakMap` `stopPosCaches` never pins `terrain.bin` to a pre-jump pose.
- **City ground & snow continuity (`StationKitMaterials.ts`):** kit ground/roofs/ballast reuse `SharedSeamlessTslNoiseLUT` at frequencies matching `WorldStreamer.ts` (`0.011/16`, `0.042/16`) and live `uSnowLineM`/`uElevDatumM`/`uFreshSnow` so zero green-lawn vs winter-snow or flat beige apron seams appear at high-elevation stops (e.g. `erzurum`, `yozgat`, `akhalkalaki`).

---

## 3. Domain-Specific Gotchas (File-Cited)

- [2026-12-22, I-90 east](../../../src/__tests__/bostonCover.test.ts) — Check carriageway direction against route membership and the official axis. Removing a recessed ribbon from the junction inputs moved an adjacent crossing 2.5 m. Skip its asphalt and paint at emission while preserving neighbouring setbacks.

- [2026-12-22, South Bay](../../../src/__tests__/bostonCover.test.ts) — A ray from above the interchange can hit the upper road while missing a gap below. Probe each join at its own height across the skewed edges of both decoded meshes. Check normals on isolated paint quads after export.

- [2026-12-22, Zürich Zollstrasse](../../../docs/landscape/stations/footways/zurich-hb.json) — A detached walk has no lane edge to snap to. Use the mapped axis for direction, trace the paving seam and verge separately and reject any section that overlaps baked lanes or rail clearance.

- [2026-12-22, Paris Bercy](../../../docs/landscape/stations/footways/paris-gare-de-lyon.json) — Five inferred crossings occupied a junction with four mapped axes. Check the full stripe rectangles against decoded lane triangles after quantisation. A mapped centre alone cannot establish that the paint stays on the road.

- [2026-12-22, Beijing South](../../../tools/station-packs/bakeGlb.mjs) — Compare decoded Ring C positions with the main pack. A changed outer height shifted the shared quantization origin and moved buildings within 2.8 km by up to 126 mm despite identical core terrain. Keeping the previous vertical origin preserved all 995 inner vertices.

- [2026-12-22, Hongqiao](../../../tools/station-refs/gedtm30/shanghai-hongqiao.md) — Check decoded Ring C positions as well as the DEM. A distant height extreme moved 650 city vertices by up to 0.149 m through shared quantization. Retaining the original vertical origin preserved all 63,118 vertices inside 2.8 km.

- [2026-12-22, Penn Station](../../../tools/station-refs/3dep/README.md) — The Hudson crosses the 74°W tile seam. Compare overlapping DEM cells before trimming. Mask water by polygon before averaging so negative land stays land. Check shore interpolation separately from open water.

- [2026-12-22, Paris IGN MNT](../../../tools/station-refs/ign-mnt/bake.py) — Apply `alignDistrict` before projection. The NW node sits on integer kilometres, so keep the 0.25 m WMS edge offset. Filter mapped water and dry ground separately across tile joins.

- [2026-12-22, Jinghu windows](../../../docs/landscape/stations/studies/jinghu.md) — Four near buildings and zero street trees left a bare field at −1,790 m under the 2 km city mask. Keep the regional approach beyond the 850 m first row and exclude mapped water and roads before the bake strips the polygons.

- **2026-12-21 — Outer junction attachment preservation:** Free three/four-vertex collapse cut approach connections in the actual Aral 413 and unchanged Shalkar 440 fixtures. Only remove a collinear point between its neighbours; keep the original boundary when the vertex target would cut it. The 600 m boundary, bridge handling and clearance predicates stay unchanged. CPU regression and bounded three-station forced-bake evidence accompany the generator-only patch (`roadJunctionAttachments.test.ts`); this is not a new landscape/GPU acceptance score.

- Keep the original grade below clipped frontage caps. Independent quantisation at T-junctions left gaps in an initially seamless source mesh. [Frontage checks](../../../docs/landscape/stations/FRONTAGES.md)

**Preserve evidence before simplification (2026-12-21).** Use a complete-ways OSM cut in the card frame, including tagged nodes. Run `osmium cat CUT.osm.pbf -f opl > CUT.opl`, then `node tools/station-refs/apartment-fronts.mjs CARD.json KIT.json CUT.opl NEW_DIR A0 A1 L0 L1` with along/left bounds in metres. The tool writes evidence and a separate compiler input. Inspect unknowns and conflicts before a bounded bake. The optional Ring A field carries above-ground levels and way ID for a stable window motif. It says nothing about actual opening dimensions or shop use. A shared entrance cannot pick a facade. A sidewalk side tag or centre line does not delimit a strip. Keep axis distances, closed area intersections, explicit absence and missing tags separate. Compare a positive and an unaffected passenger window, then check real motion for changes in mesh identity, visibility, transform and frame pacing. See `streetEvidence.test.ts`.

1. **Frame drift between `streets/<id>.json` and `osm/<id>.json` (`kit.mjs` Stage A1):** Rederiving `osm` shifts the snapped frame (e.g. `sargans` `43 m / 13.3°`, `basel-sbb` `108.4°`). `kit.mjs` transforms `streets` into `osm.frame` via `makeFrame` and indexes surface ways (`!tunnel && layer >= 0`) separately from subsurface ways; never allow a surface road touching a tunnel portal (`ankara-yht`) to inherit `meta.layer = -1`.
2. **Ring 0 phantom spikes during offline bake (`StationSurroundings.ts` / `bakeGlb.mjs` Stage A2):** `kitGamePath()` clamps `s` at `±10.6 km`; always project with `surface.evaluateWorldSurface(wx, wz)` when sampling Ring 0 heights. Zero unused `_SPAN` on `code < 8` vertices and apply `spanScale: 0.1` / `normalSnap: 8` on `roads_outer` (`> 200 KB` gzip saved).
3. **Stage B1b junction bloat (`roadGraph.mjs` / `bakeGlb.mjs`):** Keep 8.5-vertex filleted junctions, crossings, and bridge soffits inside `600 m` (plus soffits on all rail bridges); simplify outer junctions (`> 600 m`) toward `3–4` verts only when redundant collinear points can be removed without changing the original boundary or road-end attachments; retain more vertices when needed. Mark junction discs with `tint.b = 1` on `ROAD_MARK_CODE + dominantCls` (zero lane dashes, 0 draw calls), and strip raw `roadGraph` from `kit.json`.
4. **Stage B2 road-splat binding (`StationKitMaterials.ts` & `WorldStreamer.ts`):** Bind `roads.png` with its **own dedicated 1×1 zero placeholder** on both `terrainMat` and `StationKitRoad` (`roadCode < 1.5`, `r > 1985 m`) so corridor roads stay continuous across built-up `cityTiles` as well as open terrain; feather across `1985–2005 m` to prevent double-darkening at the 2 km 3D ribbon seam.
5. **Coastline orientation & water edge refinement (`coastline.mjs` / `StationKitGeometry.ts`):** OSM `natural=coastline` ways always have **land on the left** and **water on the right** (East-North). Close open chains **clockwise** on the bbox perimeter with CCW islands as holes, and refine `buildWater` edges `> 250 m` so sea polygons hug coastal terrain ramps cleanly (`baku-central`, `istanbul-marmaray`, `izmit`).
6. **Palette contamination (`palette.mjs`):** Commons geosearch near rural/steppe stations can return high-altitude aircraft (`yozgat`) or `ISS*` orbital photos (`aktau-port`) that tint untagged buildings sky-blue. Strip aerial/orbital files before running `palette`; require `>= 3` ground photos or fall back to regional palette defaults.
7. **`building=roof` duplication (`derive.mjs` & `kit.mjs`):** Exclude `building=roof`, `building=no`, and `man_made=canopy` within `600 m` from `buildings[]` and `massing` so canopies do not also extrude as 3.2 m walled boxes.
8. **Terrarium DEM single-pixel voids (`terrain.mjs`):** AWS Terrarium zoom-12 tiles occasionally contain single-pixel voids (e.g. `baku-central` `-191.8 m` at `[0, 1800]`). Check `min/max` terrain elevation after `osm --rederive` before shipping.
9. **Memory on huge hubs:** `london-st-pancras` and `paris-gare-de-lyon` require `NODE_OPTIONS=--max-old-space-size=14000` for `osm --rederive`.

---

## 4. Cross-Composition & Handoff Matrix

| Neighbour Skill | Interface Contract (Single Source of Truth) | Who Owns What |
| --- | --- | --- |
| [`station-craft`](../station-craft/SKILL.md) | `excludeBoxes[]` (`socket_exclude_<group>_0..3` in `hero-station.glb`) & `files.hero` in `public/packs/index.json` | `station-surroundings-10km` omits `kit.station`, overlapping `kit.canopies`, and `kind=10` `kit.a` rows inside `excludeBoxes[]` without deleting adjacent OSM towers or water. |
| [`railway-craft`](../railway-craft/SKILL.md) | `osm/<id>.json` frame (`resolved.snap`, `travelBearingDeg`), `track.bin`, `ex.ballast`, `KIT_ROAD_FLAG_NO_BALLAST_CUT` | `railway-craft` owns `realTrack` curves, `overrides.json`, and `kitTrackGraph` rail joins; `station-surroundings-10km` consumes the frame and keeps roads/buildings clear of `ex.ballast` (except graded bridges). |
| [`en-route-scenery`](../en-route-scenery/SKILL.md) | `rings.D.cover` (`lc`), `insideStationKitCity`, `StationPanorama` (`city-ring`), `uSnowLineM` / `uElevDatumM` | `station-surroundings-10km` populates `lc`, `ct`, and `city-ring` out to `10 km`; `en-route-scenery` blends procedural trees (`LAND_COVER_EDGE_FADE_M = 1000`), horizon bands, and terrain snow outside `10 km`. |
| [`landscape-acceptance`](../landscape-acceptance/SKILL.md) | `docs/landscape/stations/streets/<id>.json`, `refs/<id>.viewpoints.json`, `score:landscape` | Acceptance scorer measures `roads`, `fidelity`, `detail`, `completeness`, and `performance` produced by this skill. |

---

## 5. Iteration Log & Open Gaps

- [2026-12-22, Beijing South](../../../tools/station-packs/beijingSouth.test.mjs) — Retain the original setback until GLB quantisation. Independently rounded ends missed the junction by up to 9.1 cm. All twelve arm edges now match the decoded fills in XYZ.

- [2026-12-22, Penn west approach](../../../docs/landscape/stations/studies/penn-west.md) — Separate the two A and five B buildings, three far hulls and 63 tree pairs in the source kit. Moving them only in the bake leaves the streamed kit inconsistent with its source.

- [2026-12-22, Hongqiao](../../../docs/landscape/stations/studies/platform-approaches.md) — Keep the 21 whole mapped rail ways. When raising the departure crossing, remove its three source rows from the flat road bake and check the downward faces over the yard.
Append one dated line per PR that changes this domain (link PR/commit + evidence).

- [Six-city window evidence, 2026-12-21](../../../docs/landscape/stations/studies/six-city.md) — A box with an upward cap leaves daylight under a suspended eave. Share the edge vertices between adjacent roof sections and include downward-facing soffits for passengers looking up from the platform.

- **2026-12-19 (v2.4.139–v2.4.156):** Landed Road Stages A1, A2, B1 (`roadGraph.mjs`), B1b (outer simplification + junction fills), and B2 (`roads.png` 4-bit SDF + `fwidth` TSL mixing, `15/16` fragment textures).
- **2026-12-20 (v2.4.158–v2.4.175):** Landed steep-slope full-corner grounding (`buildRingB..D`), exact Liang-Barsky `placedBlocked()`, `coastline.mjs` sea polygonizer, `stopWorldPos` rebase refresh, and live snowline + zero-texture apron micro-detail (`31764faa`).
- **2026-12-20 (Wave 2B — `feat-dem-void-stagec-qa`):** Added conservative interior 8-neighbor single-pixel negative void filter (`filterDemVoids`, `thresholdM = 60`, snapshot 8-neighbor median) in `tools/station-refs/lib/terrainGrid.mjs` with `src/__tests__/demVoidFilter.test.ts`, repairing Port Baku `[60, 72]` (`along=0, left=1800`, `-191.8 m → -12.2 m`; 0 other voids across all 33 shipped `*.terrain.json`). Fixed KartaView API URL (`api.openstreetcam.org → api.kartaview.org`) in `tools/station-refs/lib/visual.mjs` and added offline-safe Stage C open-data QA overlay CLI helper (`tools/station-refs/lib/qaOverlay.mjs`, `npm run refs:stations -- qa-overlay --only <id> --manifest`) covering `swisstopo`, `basemap.at`, `IGN BD ORTHO`, `NAIP`, `Panoramax`, `Mapillary`, and `KartaView` (hard-blocking Google/EOX NC hosts).
- **2026-12-20 (Wave 4A — `perf-zurich-tris-trim`):** Lossless Zurich HB station-city triangle trim (`s=280` muted WebGPU: window `926.7k → 706.3k` tris `-220.4k` / 198 draws / 45.6 fps; exterior `1,186.1k → 804.9k` tris `-381.2k` / 169 draws / 45.8 fps; `verify:visual` cruise `44.94 fps`, draws `<= 218` window & `<= 211` exterior, `geoΔ=0 texΔ=0`; evidence historical verification). Spatially chunked baked `roads_near` (2 halves) and `roads_outer` (4 radial wedges + 1 outer bucket preserving `InterleavedBufferAttribute` 4-byte alignment) while dropping redundant `>= 2005 m` street ribbons beyond the Road Stage B2 `roads.png` SDF feather and sub-pixel `> 600 m` grooved tram rails; split runtime `buildRails` into chunked rail beds/PR #423 turnouts plus distance-culled 3D rails (`280 m`) and 3D sleepers (`160 m`); tightened Ring B/Bfar chunks (`2000 → 1200/1400 m`) with exact `Box3` LOD distance bounds and `280 m` street-prop culling; added per-car `120 m` sculpted `coach-lounge-lod.glb` LOD to `ParkedTrainBuilder` and strict frustum-only culling (zero distance popout) to `YardSleepers` (`src/__tests__/zurichTrisTrim.test.ts`).
- **Open Gap — Road Stage C (Sparse Regions):** Overture Maps building/road fallback where OSM is sparse (Central Asia / Steppe).
- **Open Gap — DEM Resolution Audit:** Evaluate `150 m → 75 m` DEM grid for steep river canyons & coasts (`terrain.bin` `29 KB → ~116 KB`).
- **Open Gap — Regional Street Props & Overhead Tram Wires:** Extend `streetPropGeometry.ts` with regional lamp/bus-shelter silhouettes and light overhead tram contact wires where `streets.tram` is non-empty.
