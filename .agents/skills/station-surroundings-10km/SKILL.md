---
name: station-surroundings-10km
description: Author, upgrade, and verify the 10 km surroundings of any Chill Window station — OSM Rings A/B/C/D and 2–10 km corridor, streets & Road Stages A1–B2 (roadGraph + roads.png SDF), coastline sea polygonization, steep-slope grounding, seasonal snowline & zero-texture apron detail, and Pack v2 streaming. Load before editing station kits, street/road compilers, coastline extraction, kit ground materials, or station pack baking.
---

# Station Surroundings (0–10 km)

> Order of work, proof, checks and who owns which part: [`area-design`](../area-design/SKILL.md). This skill only says how this part is built.
>
> [Levels and ground type](../../../docs/landscape/areas/CHECKS.md#levels-and-ground-first) come before detail. Road markings are on hold: [fixed decisions](../area-design/SKILL.md#fixed-decisions-of-the-owner).

This skill governs everything **outside the station building/platforms** within `10 km` of a station stop: OSM building rings (`A/B/C/D` + `2–10 km` corridor), road networks (`Road Stages A1–B2`), water & `natural=coastline`, `terrain.bin` DEM grounding, seasonal snowline/apron shading, and Pack v2 streaming.

---

## 1. Architecture & File Map

| Subsystem | Authoring / Offline Bake | Runtime |
| --- | --- | --- |
| OSM Ring A/B/C/D + land cover (`lc`) | `tools/station-refs/lib/derive.mjs`, `rings.mjs`, `outer.mjs`, `corridor.mjs`, `kit.mjs` | `src/world/stations/StationKitGeometry.ts`, `StationSurroundings.ts`, `stationKits.ts` |
| Street graph & Road Stage A1–B1b | `tools/station-refs/lib/streets.mjs`, `roadGraph.mjs`, `tools/station-packs/bakeGlb.mjs` | `buildRoads`, `buildTram`, `buildStreetProps` (`StationKitGeometry.ts`), `roadMarkingRules.ts` |
| Road Stage B2 (2–10.5 km SDF splat) | `tools/station-packs/bakeRoadSplat.mjs` (`roads.png`, 4-bit gray PNG) | `src/world/stations/roadSplat.ts`, `WorldStreamer.ts` (terrain), `StationKitMaterials.ts` (kit pads) |
| Coastline sea/bay polygonization | `tools/station-refs/lib/coastline.mjs` (called by `derive.mjs` & `corridor.mjs`) | `buildWater` (`StationKitGeometry.ts`) |
| Station DEM (`terrain.bin`) | `tools/station-refs/lib/terrain.mjs`, `terrainGrid.mjs` (`121×121 @ 150 m`, or `309×309 @ 75 m` with a survey, Int16 dm) | `applyStationKitFlatten` (`stationKits.ts`), `UnifiedWorldSurface.ts` |
| Seasonal snowline & apron micro-detail | Zero extra textures (reuses `SharedSeamlessTslNoiseLUT`) | `src/world/stations/StationKitMaterials.ts` (`groundWithSplat`) |
| Pack v2 bundler & cache streaming | `tools/station-packs/bake.mjs`, `bakeGlb.mjs` | `src/world/stations/StationPackLoader.ts` (`chill-window-packs-v1`) |

### Ring & Corridor Radii

| Ring | Radius / Band | Content | Runtime Geometry / LOD |
| --- | --- | --- | --- |
| **Ring A** | `0–0.5 km` | Nearest buildings, street furniture, tram, detailed junctions/crossings | Baked into `scene.glb` (`EXT_meshopt_compression`), `receiveShadow = true` |
| **Ring B / Bfar** | `0.5–2.0 km` | Full urban block massing, merged far blocks (chunk sizes: constants at the top of `StationSurroundings.ts`) | Built incrementally (`BUILD_BUDGET_MS = 3`, jump curtain `12 ms`, boot `14 ms`), dither swap at `STATION_KIT_B_LOD_M = [1300, 1700]` m |
| **Corridor (`e`/`ef`)** | `2.0–10.0 km` | Buildings (`≤ 700 m` of real line), water (`≤ 1.8 km` of the line, out to `10 km`), `250 m` `ct` tiles | `CORRIDOR_FAR_CHUNK_M = 10000`; tiles with `>= 20%` cover suppress procedural trees/grass |
| **Ring C / D** | `2.0–10.0 km` | Skyline tiles, landmarks (`>= 25 m`), `200×200` `rings.D.cover` (`lc`) | Baked into `scene.glb`; `lc` controls `stationKitTreeKeep` (`1 km` edge fade) |
| **Roads 0–2 km** | `0–2.0 km` | Full filleted junctions & crossings `≤ 600 m`, boundary-preserving simplification `600–2000 m` (`3–4` vertex target) | Baked into `scene.glb` (`roads`, `roads_outer`, `EXT_mesh_gpu_instancing` props) |
| **Roads 2–10.5 km** | `1.975–10.5 km` | 4-bit grayscale SDF `roads.png` (`max 2048 px`, `cls 0..7`, rail ballast masked) | Sampled in `WorldStreamer.ts` terrain shader + `StationKitMaterials.ts` corridor pads with `fwidth` anti-aliasing |

---

## 2. Exact Commands & Verification Gates

```sh
# Build order of a station: docs/landscape/areas/TOOLS.md, "Start a station"
npm run refs:stations -- kit --only <id>
npm run packs:bake

# Static & unit verification (no GPU)
npx vitest run src/__tests__/stations/
npm run check:packs

# Station list, then the open legs on both sides: a kit, its ground and its streets meet the open line at 2 km and 10.5 km
node tools/station-refs/suspects.mjs <id>
node tools/station-refs/suspects.mjs --line <first station of the leg>   # before and after: docs/landscape/areas/CHECKS.md

# Muted WebGPU visual & streaming verification (wrap in GPU lock when concurrent workers run)
npm run build
node scripts/probe-station-packs.mjs ride-<id>      # real time from 34 km before the stop: some minutes
```

### Hard Budgets & Invariants

- **Pack size:** the limits are in `scripts/ci/check-packs.mjs`.
- **WebGPU Fragment sampled-texture & iOS JSC stack caps (`WorldStreamer.ts`, `StationKitMaterials.ts`):** Fragment sampled-texture limit is 16 (`terrainMat` uses 10 via `terrainTextureArray.ts`; keep `StationKitRoad <= 15/16` by reusing bound scans + `SharedSeamlessTslNoiseLUT`). Keep `Fn().toVar()` shader build stack depth `<= 35` on `kit.road` (`<= 38` on `kit.facade`, guarded by `src/__tests__/core/iosStackSafety.test.ts`), and use sin-free IGN in `ditherMask`/`lodCut` (`#626`).
- **Zero floating buildings on steep DEM (`StationKitGeometry.ts`):** `buildRingB`, `buildRingBFar`, `buildRingC`, and `buildRingD` sample all footprint corners (`<= 16` verts) for minimum base height (`floating > 0.5 m === 0`, proven on `istanbul-marmaray` Üsküdar and `tbilisi-central` Kura canyon).
- **Exact reserve-box exclusion (`placedBlocked()`):** uses Liang-Barsky segment-vs-AABB intersection so diagonal building edges never clip yard or track reserve boxes even when all 4 corners lie outside.
- **Rebase safety:** `UnifiedWorldSurface`, `WorldStreamer`, and `ForestLodSystem` must refresh their `stopWorldPos` closure identity whenever `spline.getRebaseVersion()` increments so `stationKits.ts`'s `WeakMap` `stopPosCaches` never pins `terrain.bin` to a pre-jump pose.
- **City ground & snow continuity (`StationKitMaterials.ts`):** kit ground/roofs/ballast reuse `SharedSeamlessTslNoiseLUT` at frequencies matching `WorldStreamer.ts` (`0.011/16`, `0.042/16`) and live `uSnowLineM`/`uElevDatumM`/`uFreshSnow` so zero green-lawn vs winter-snow or flat beige apron seams appear at high-elevation stops (e.g. `erzurum`, `yozgat`, `akhalkalaki`).

---

## 3. Domain-Specific Gotchas (File-Cited)

**Joins and paint.** Check the baked mesh, not the source: quantisation moves edges.
- Never take the distance along a road modulo the paint pitch at each vertex: a long segment then loses its dashes. Reset it by a whole number of pitches on a doubled row.
- Keep the original setback until the GLB is quantised. Ends that were rounded apart missed their junction by up to 9.1 cm. Keep the original grade below clipped frontage caps ([frontages](../../../docs/landscape/stations/FRONTAGES.md)).
- To remove a buried or lifted road, skip its asphalt and paint at emission. Removing it from the junction inputs moved a crossing 2.5 m. When you raise a crossing, remove its flat source rows.
- Probe each join of two decks at its own height. A ray from above hits the upper road and misses the gap below.
- Check whole stripe rectangles against the lane triangles. A mapped centre does not keep the paint on the road ([Paris Bercy](../../../docs/landscape/stations/footways/paris-gare-de-lyon.json)).
- A detached walk has no lane edge: take its direction from the map and its edges from the aerial photo. Drop a part that overlaps lanes or rail clearance ([Zollstrasse](../../../docs/landscape/stations/footways/zurich-hb.json)).
- Simplify an outer junction only by points on a straight edge. A free collapse to three or four corners cut the roads off.

**Ground and origin.**
- A changed outer height moves the shared quantisation origin: near houses moved by up to 0.15 m. Keep the old vertical origin and compare decoded positions inside 2.8 km ([Hongqiao](../../../tools/station-refs/gedtm30/shanghai-hongqiao.md)).
- Apply `alignDistrict` before you project a survey. Filter water and dry ground apart across tile joins ([IGN](../../../tools/station-refs/ign-mnt/bake.py), [3DEP](../../../tools/station-refs/3dep/README.md)).
- In a test, sync the surface cache to the stop and check that a point outside the core changes: the cache starts at route zero, so unchanged heights can be a false pass. On a bend, search the streamed section before you apply the radial limit ([kit terrain](../../../src/__tests__/stations/stationKitTerrain.test.ts)).
- When a station point misses the platforms, move buildings, streets, water, green, far landmarks and heights together, and drop the visibility tiles of the old origin ([six cities](../../../docs/landscape/stations/studies/six-city.md)).
- Ground follows building cover: no building near keeps the land, under 10 % cover is garden, more is paving (`gardenCover` overrides that limit; see Close-up street-surface rules below).
- Four buildings and no trees left a bare field at -1,790 m under the 2 km city mask. Keep the regional land beyond the first row ([Jinghu](../../../docs/landscape/stations/studies/jinghu.md)).
- Move or remove houses in the source kit, not only in the bake: the streamed kit must agree ([Penn west](../../../docs/landscape/stations/studies/penn-west.md)).

**Streets of the open line** (`legroads.py`, `legcrossings.py`; `src/world/stations/legRoads.ts`, `legCrossings.ts`, `highwayFurniture.ts`). They start 2 km from the stop. The inspector measures them; it does not measure the streets of the kit.
- **Fix the data or the builder, never one street.** The kind of the row says where to look ([`CHECKS.md`](../../../docs/landscape/areas/CHECKS.md), "The inspector of the open line").
- A street that crosses the line has two owners: `legroads.py` leaves out the part that `legcrossings.py` draws. Run both, `legcrossings.py` first.
- **Bake `BRIDGE=128` on the first pass** (`legroads.py` / `tools/station-refs/portland/towns.mjs`). `prepareRoadTileLayout` solves bridge decks between banks with clearance below and clamps against natural terrain crests; `tools/station-refs/lib/openLine.mjs` recognizes `road.bridge` and `EDGE_CONCRETE_CODE` (`#638`). Lines baked before `#598` lack bit 7 and must be rebaked.
- **Overbridge ramps & ridge clearance (`#638`, `#640`):** Descend elevated overbridges with dynamic `overbridgeRampM()` + smoothstep + grounded concrete retaining walls (never fixed `BLEND_M = 8` waterfall drops); clamp lateral cross-slope with a unified deck weight on divided highway ramps (`cls <= 1 || (cls === 5 && oneway)`) so crests never spike into pyramids; verify multi-width midpoint ridge clearance in `buildTownRoad`/`emitStripBetween` so terrain ridges never poke through asphalt.
- **OSM-driven highway furniture (`src/world/stations/highwayFurniture.ts`, `#640`):** Place Jersey barriers, W-beam guardrails, streetlights, and delineators strictly from real OSM fields (`cls`, `oneway`, `bridge`, `halfM`) + MUTCD/AASHTO norms (no guessed green exit/destination boards); suppress ramp guardrails overlapping `overCrossingSegs` so merge lanes stay clean.
- Ramps, gaps up to 12.5 m and changes of width on a motorway are closed by `buildTownRoadJunctions`. A change here goes to all lines: run `--line all`.

**Close-up street-surface rules.**
- **Parking & landuse fidelity (`tools/station-refs/lib/derive.mjs`, `kit.mjs`, `StationKitGeometry.ts`):** Extract OSM `amenity=parking` polygons (`>= 120 m²`, `<= 1.2 km`) into `kit.parking` to drive `LOT_ASPHALT`, stall striping, and `extractParkingLotCars`; keep the random `LOT_SHARE` hash only as fallback when `kit.parking` is empty. Derive `gardenCover` from `landuse=residential` share (e.g. `0.24` for US/suburban residential towns) so Overture building backfill never flips residential blocks from grass into solid 40 m `PAVING` slabs.
- **Parks, sidewalks & street-tree floor:** Lower Ring A `GREEN_MIN_M2` from `400` to `150 m²`, preserve the `green` class (`park`/`pitch`/`playground`), extract Ring A `highway=footway` (`<= 500 m`) as low concrete ribbons, interpolate `natural=tree_row` spacing, and synthesize deterministic verge street trees along `cls 4..6` residential/collector roads whenever OSM `kit.trees.length < 40` (strictly clear of ballast, roads, footprints, and sightlines).
- **1-story Overture facades (`StationKitGeometry.ts`, `StationKitMaterials.ts`):** Never route `2.6–4.5 m` residential buildings to windowless `SURF_PLAIN`. Give 1-story footprints (`h >= 2.6 m`) residential windows/door with clapboard/brick wall style and warm US residential tones instead of desaturated gray runs.
- **No clear-weather sheen or station mist (`src/atmosphere/ValleyMist.ts`, `StationKitMaterials.ts`):** Suppress `ValleyMistSystem` at stations (`stationFactor > 0.05` or `insideStationKitCity`) and set `weather === 'clear'` mist opacity to `0`. Keep dry `PAVING` roughness `>= 0.84`, exclude `isGrassPad` from the wet-ground roughness drop, and gate mirror puddles to real rain (`uWetness >= 0.35`, `roughness >= 0.08`).

**Signals and crossings.** `placeSignals` puts a pole on the outer kerb behind the stop line, clear of all lanes, junctions and crossings, 5 m or more from the next one. A crossing on a stub, or in a junction, is left out.

**Buildings.**
- Station buildings count 4.0 m per level (median of 122 OSM stations), houses 3.2 m. `building:part` rows can cover only a part: draw the whole outline, then the parts that rise above it. Keep a generated roof inside the OSM height.
- A hall with no height tag gets 12 m. A through hall with no `roof:shape` gets a round vault over the tracks; a flat slab reads as a car park.
- Filter roof courses by their size on the screen (`fwidth`). Unfiltered, slate roofs at 100 to 200 m show rings.
- A suspended eave needs a soffit that faces down, and shared edges between roof parts.
- Kit tints are sRGB. The road material converts them; without that, all paving reads near white.
- Raw photo colours carry the exposure. `palette` scales each photo to 0.9 at its 90th percentile and drops saturation over 0.5.
- `tools/station-refs/apartment-fronts.mjs` reads levels and entrances for Ring A. It says nothing about window sizes or shops. Keep "unknown" apart from "absent" ([frontages](../../../docs/landscape/stations/FRONTAGES.md)).

**The hero hall and the kit.** `kit.station`, canopies and `kind=10` rows inside the `excludeBoxes[]` of the hall are left out. Neighbour towers and water stay.

**Road interchanges at real levels.** `tools/station-refs/roadlevels.py` builds one from map tags, a point cloud and the rail; `src/world/stations/roadLevels.ts` draws it. First use: [Boston South](../../../docs/landscape/areas/providence-boston.md#d-south-bay-and-back-bay).
- The map gives the order of the roads (`layer`, `bridge`, `tunnel`), never a height. Take decks from lidar class 17 and ground from class 2. Under a deck there is no ground return: carry the low land on, do not fill it from the bank.
- The drawn rail is not the surveyed rail. Move the survey by the difference, or a deck comes down on the train. Measure that difference on open track only: over a covered line the cloud shows the roof.
- One kit can serve two lines. Give `levelRails.mjs` every line, and check the finished mesh with `clearanceSweep` on each: ground that is clear of one line rose into the car on the other.
- Two models of one place fight. Take the old hand-made spans, the flat street rows and the plans of the next stop out of the surveyed area (`cropCorridor.mjs`), or a bridge shows twice.
- Where a square end of a bridge would reach over the bed, end the bridge along the tracks (`endsOverBed`, `deckEnds` and `wall` in `legCrossings.ts`): a square end wall of a bridge at 60° to the line reached across both rails. Check surfaces with `clearanceSweep`, not corners: such a wall has all its corners outside the train.
- Beside an underpass the bed ends in a wall. A street sampled there takes the height of the bed, or the mean of the bed and the cut. Ask `bedOfLine` (`legRoads.ts`): no street lies on the bed, except at a level crossing.
- When you raise a deck for the train, raise the street before and behind it and the land beside it too. Else there is a step at both ends of the bridge.
- A wall cap or a parapet that crosses a street stands in the roadway. End it under the street. Walk along the street in a test: more than 0.2 m between two points is a fault. Never close a gap in a parapet where another road joins at an angle.
- Extend the surveyed area to the next cover or station. A short area ends in a flat rim, and the cut beside the line stops in the open.
- A street the map does not call a bridge can still cross the cut: where the road is 2.5 m over the ground, draw a deck.
- The terrain runs below the surveyed land. What the terrain plants (trees) must ask `stationKitLandAt` for its height, or it is buried.
- A near tower must not also stand on the panorama ring. The ring turns with the camera, so the second one looks huge. Leave low blocks on the ring: without them 24 stations lost their skyline.

1. **Frame drift between `streets/<id>.json` and `osm/<id>.json` (`kit.mjs` Stage A1):** Rederiving `osm` shifts the snapped frame (`sargans`: `43 m / 13.3°`). `kit.mjs` transforms `streets` into `osm.frame` via `makeFrame` and indexes surface ways (`!tunnel && layer >= 0`) separately from subsurface ways; never allow a surface road touching a tunnel portal (`ankara-yht`) to inherit `meta.layer = -1`.
2. **Ring 0 phantom spikes during offline bake (`StationSurroundings.ts` / `bakeGlb.mjs` Stage A2):** `kitGamePath()` clamps `s` at `±10.6 km`; always project with `surface.evaluateWorldSurface(wx, wz)` when sampling Ring 0 heights. Zero unused `_SPAN` on `code < 8` vertices (city ground with `PAD_EDGE_SPAN` keeps its own) and apply `spanScale: 0.1` / `normalSnap: 8` on `roads_outer` (`> 200 KB` gzip saved).
3. **Stage B1b junction bloat (`roadGraph.mjs` / `bakeGlb.mjs`):** Keep 8.5-vertex filleted junctions, crossings, and bridge soffits inside `600 m` (plus soffits on all rail bridges); simplify outer junctions (`> 600 m`) toward `3–4` verts only when redundant collinear points can be removed without changing the original boundary or road-end attachments; retain more vertices when needed. Mark junction discs with `tint.b = 1` on `ROAD_MARK_CODE + dominantCls` (zero lane dashes, 0 draw calls), and strip raw `roadGraph` from `kit.json`.
4. **Stage B2 road-splat binding (`StationKitMaterials.ts` & `WorldStreamer.ts`):** Bind `roads.png` with its **own dedicated 1×1 zero placeholder** on both `terrainMat` and `StationKitRoad` (`roadCode < 1.5`, `r > 1985 m`) so corridor roads stay continuous across built-up `cityTiles` as well as open terrain; feather across `1985–2005 m` to prevent double-darkening at the 2 km 3D ribbon seam.
5. **Coastline orientation & water edge refinement (`coastline.mjs` / `StationKitGeometry.ts`):** OSM `natural=coastline` ways always have **land on the left** and **water on the right** (East-North). Close open chains **clockwise** on the bbox perimeter with CCW islands as holes, and refine `buildWater` edges `> 250 m` so sea polygons hug coastal terrain ramps cleanly (`baku-central`, `istanbul-marmaray`, `izmit`).
6. **Palette contamination (`palette.mjs`):** Commons geosearch near rural/steppe stations can return high-altitude aircraft (`yozgat`) or `ISS*` orbital photos (`aktau-port`) that tint untagged buildings sky-blue. Strip aerial/orbital files before running `palette`; require `>= 3` ground photos or fall back to regional palette defaults.
7. **`building=roof` duplication (`derive.mjs` & `kit.mjs`):** Exclude `building=roof`, `building=no`, and `man_made=canopy` within `600 m` from `buildings[]` and `massing` so canopies do not also extrude as 3.2 m walled boxes.
8. **Terrarium DEM single-pixel voids (`terrain.mjs`):** AWS Terrarium zoom-12 tiles occasionally contain single-pixel voids (e.g. `baku-central` `-191.8 m` at `[0, 1800]`). `filterDemVoids` repairs single cells; still check `min/max` after `osm --rederive`.
9. **Placer at a terminus or junction:** `placer.track()` uses the straight frame only within 2 km of the stop. The path lookup is `kitGamePath`, and heights are sampled with the cache centred on the point (`withCacheFocus`). Without them houses stood on the way out, and floated 9 km out.
10. **Two frames:** a kit lives in the spline frame it was built in. A jump of more than 40 km moves the frame (`getFrameVersion()`): free the old kit at once. A change of line at a stop does not move it: keep the kit. Two laps can give two frames: check clearance in both.

---

## 4. Station packs and streaming

Every station comes as one pack with a hash in its path, loaded ahead of the train. Bake: `tools/station-packs/bake.mjs`. Client: `src/world/stations/StationPackLoader.ts`. Gate: `scripts/ci/check-packs.mjs`. Probe: `scripts/probe-station-packs.mjs`.

```text
public/packs/index.json                  id, position, path, hash, sizes, files   (Cache-Control: no-cache)
public/packs/stations/<id>/<hash>/       manifest.json, kit.json, scene.glb, terrain.bin, track.bin,
                                         roads.png, hero-station.glb, landmarks.glb   (immutable, one year)
```

| Step | When |
| --- | --- |
| Put the files in the browser cache | One leg ahead; "Depart" waits for them. Caps, the wait and the traps: [`docs/ASSET_LOADING.md`](../../../docs/ASSET_LOADING.md) |
| Load the bytes | The stop is `max(60 km, 20 minutes at this speed)` ahead, at most 250 km |
| Build the kit | Within 30 km, in slices of 3 ms per frame, compiled off-scene, then faded in |
| Free it | More than 32 km behind |

- `terrain.bin`: Int16 LE, decimetres. `track.bin`: curvature, Int16 LE, 1e-6/m per 8 m, in then out. Kit JSON stays JSON: a binary form saved only 4 % gzip.
- Ring A, C, D, near roads and street props are baked in `scene.glb`. Ring B, 3D rails and the corridor stay as outlines and are built in the game: baked, Zürich needed 5.1 MB gzip.
- A quantised mesh scales `positionLocal`. Shaders must rebuild metres from `uMeshScale` and `uMeshOffset`. Keep the scale equal in X, Y and Z on facades.
- The probe reads 16.7 and 33.4 ms in turn: that is 45 fps on a 60 Hz screen. Count only gaps above 33.4 ms.

**Compile rules** (each one once caused a frozen or black view; [record](../../../docs/perf/wien-approach-stall.md)):
- Compile against the canvas, never in the scene pass. Run one `compileAsync` at a time: it is not reentrant.
- Compile one mesh per material and layout, one frame apart. Keep every mesh visible while the kit compiles: hidden meshes are skipped and then stall at first sight.
- A long frame with 3 to 5 ms of script is a pipeline compile, not slow code.
- The start station is finished behind the loading screen (`npm run probe:zurich`).

---

## 5. Open Gaps

- **Sparse regions:** no fallback for buildings and roads where OSM is thin (Central Asia). Overture Maps is a candidate.
- **Street furniture:** no regional lamp and shelter shapes, no tram wires.
- **Shared parts:** facade atlases and props that several stations use are not in a shared pack yet. New shared textures use KTX2.
