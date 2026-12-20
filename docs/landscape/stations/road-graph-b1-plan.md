# Road Stage B1 — Offline Topology-Preserving Road-Graph Compiler & Stage B1b Handoff Plan

Offline compiler implemented in [`tools/station-refs/lib/roadGraph.mjs`](../../../tools/station-refs/lib/roadGraph.mjs) with CLI inspection via:

```sh
npm run refs:stations -- road-graph --only zurich-hb,basel-sbb,plovdiv
```

## 1. Prototype Evaluation: `osm2streets-js-node` vs Pure-Node `roadGraph.mjs`

We benchmarked `osm2streets-js-node@0.1.4` (Apache-2.0, `registry.npmjs.org`) in an isolated scratch harness against synthetic OSM XML reconstructed from the local `zurich-hb`, `basel-sbb`, and `plovdiv` street channels before committing to an implementation:

| Metric | `osm2streets-js-node@0.1.4` (WASM) | Pure-Node `roadGraph.mjs` |
| --- | --- | --- |
| Maintenance & dependency weight | Frozen at `0.1.4` (June 2023); `711 KB` tarball / `1.92 MB` unpacked WASM | Zero external runtime or dev dependencies |
| Native input format | Requires WGS84 OSM XML + `osm2lanes` config (round-trip reprojection required) | Consumes local decimetre `streets/<id>.json` + `osm/<id>.json` directly |
| Runtime (`basel-sbb` / `plovdiv` / `zurich-hb`) | `464 ms` / `399 ms` / `827 ms` | `158 ms` / `208 ms` / `349 ms` (2.0–2.9× faster) |
| European OSM geometry failures (3 stations) | **4,657 failures** (`4,299` empty intersection polygons, `240` roads trimmed into oblivion, `98` degenerate intersections, `20` skipped roads) + ~400 KB noisy stdout | **0 failures** (`0` bad junctions, `0` negative setbacks, `0` skipped roads) |
| Chill Window contract alignment | No rail/water clearance ramps, no tunnel portal cuts, no `expectedWidthM` contract, explodes Zurich to `10,499` GeoJSON features | Exact `roadHalfWidthDm` contract, `+6.5 m` rail / `+3.0 m` water ramps (`<= 6%`), tunnel portals, compact decimetre arrays |

**Decision:** Reject `osm2streets-js` / `osm2streets-js-node` and ship pure-Node [`roadGraph.mjs`](../../../tools/station-refs/lib/roadGraph.mjs).

## 2. Measured Before vs After Metrics (`0–2 km` Street Channel)

Measured offline against committed `docs/landscape/stations/streets/<id>.json`, `docs/landscape/stations/osm/<id>.json`, and `public/stations/<id>.json` (zero network downloads):

| Metric | `zurich-hb` (Before → After) | `basel-sbb` (Before → After) | `plovdiv` (Before → After) |
| --- | --- | --- | --- |
| Compile runtime | `349 ms` | `158 ms` | `208 ms` |
| Degree-2 same-attr seams | `686` → **`0`** (`-100%`) | `391` → **`0`** (`-100%`) | `297` → **`0`** (`-100%`) |
| Junctions (`degree >= 3`) | `3,486` → `3,450` (`3,341` fillet / `109` hull) | `1,949` → `1,950` (`1,901` fillet / `49` hull) | `2,569` → `2,567` (`2,506` fillet / `61` hull) |
| Bad / overlapping junctions | `2,343` (`67.2%`) → **`0` (`0.0%`)** | `1,217` (`62.4%`) → **`0` (`0.0%`)** | `1,601` (`62.3%`) → **`0` (`0.0%`)** |
| Pinned junction max drift | **`0.000 m`** | **`0.000 m`** | **`0.000 m`** |
| Centreline drift vs raw OSM (p90 / median) | kit `1.24 m` → **`0.29 m`** (`0.01 m` med) | kit `1.08 m` → **`0.28 m`** (`0.00 m` med) | kit `1.12 m` → **`0.15 m`** (`0.00 m` med) |
| Micro-stubs (`< 8 m`, degree-1) | `326` → **`0`** (`97` pruned) | `62` → **`0`** (`32` pruned) | `32` → **`0`** (`26` pruned) |
| Dangling ends (internal `< 1995 m`) | `2,052` → `1,939` (`4` snapped) | `662` → `625` (`0` snapped) | `847` → `823` (`0` snapped) |
| Paired dual-carriageway boulevards | `250` pairs (`49` named boulevards) | `214` pairs (`39` named boulevards) | `266` pairs (`21` named boulevards) |
| Setback crossing anchors | `1,623` (`1,195` OSM / `428` inferred) | `1,124` (`781` OSM / `343` inferred) | `1,151` (`654` OSM / `497` inferred) |
| Bridges preserved (`noBallastCut`) | `115` (`19` rail, `48` water, `23` road) | `69` (`31` rail, `4` water, `13` road) | `18` (`3` rail, `0` water, `9` road) |
| Max bridge ramp grade | **`0.060`** (`<= 6.0%`) | **`0.060`** (`<= 6.0%`) | **`0.060`** (`<= 6.0%`) |
| Tunnel portal cut markers | `647` | `133` | `42` |

## 3. Serialized Size & `zurich-hb` Pack Headroom Analysis

Current baked station pack budget cap (`scripts/ci/check-packs.mjs`): `4.00 MiB` raw / **`1.50 MiB` (`1,572,864 B`) gzip**.

| Station | Current Pack Gzip (Headroom) | Current `kit.roads` Near (`0–2 km`) | Compiled Graph JSON (`raw` / `gzip`) | Compiled Graph Binary (`raw` / `gzip`) | Stage B1b Pack GLB Est. Gzip Delta |
| --- | --- | --- | --- | --- | --- |
| `zurich-hb` | `1,554,741 B` (**`18,123 B`** headroom) | `202,678 B` / `74,603 B` gz | `715,039 B` / `284,538 B` gz (`+209.9 KB` gz) | `261,289 B` / `175,975 B` gz | **`~-16,257 B` gz** (`-5,418` tris net) |
| `basel-sbb` | `830,340 B` (`742,524 B` headroom) | `111,992 B` / `41,224 B` gz | `394,284 B` / `158,471 B` gz (`+117.2 KB` gz) | `144,908 B` / `98,011 B` gz | **`~-9,270 B` gz** (`-3,088` tris net) |
| `plovdiv` | `705,130 B` (`867,734 B` headroom) | `114,407 B` / `41,736 B` gz | `482,794 B` / `192,907 B` gz (`+151.2 KB` gz) | `177,542 B` / `114,587 B` gz | **`~-11,706 B` gz** (`-3,900` tris net) |

### Key Budget Finding for `zurich-hb`
- Shipping full compiled `roadGraph` JSON inside `public/packs/.../kit.json` would add **`+209.9 KB` gzip** and overflow `zurich-hb`'s **`18,123 B`** pack headroom.
- **Solution already aligned with Pack v2 (`bakeGlb.mjs`):** `tools/station-packs/bakeGlb.mjs` already bakes all streets (`roads`, `tram`, `water`, `signals`, props) into meshopt-compressed `scene.glb` and strips `roads: []` from the pack's `trimmedKit` (`kit.json`).
- Therefore, Stage B1b **must NOT ship raw `roadGraph` in the pack's `trimmedKit`**. Instead, `bakeGlb.mjs` compiles `compileRoadGraph({ streets, osm })` offline during `npm run packs:bake` (`~0.16–0.35 s`/station) and bakes the resulting setback ribbons, CCW junction fill polygons, setback crossings, bridge decks/ramps, and tunnel portals directly into `scene.glb`. Trimming overlapping ribbon ends inside junctions removes more quads than flat junction polygon fans add, yielding an estimated **`-9` to `-16 KB` gzip net reduction** on `scene.glb` — preserving or expanding `zurich-hb`'s pack headroom.

## 4. Minimal Stage B1b Integration Plan (After `cw-fix-linz-vault` Merges)

Keep Stage B1b strictly additive and backward-compatible with legacy `kit.roads`:

1. **`tools/station-packs/bakeGlb.mjs` (offline bake entrypoint):**
   - Load `docs/landscape/stations/streets/<id>.json` and `docs/landscape/stations/osm/<id>.json` when present (fallback to `kit.roads` if absent).
   - Call `serializeRoadGraph(compileRoadGraph({ streets, osm }))` in memory and pass `{ roadGraph }` as an optional parameter to `geomMod.buildRoads()` and `geomMod.buildStreetProps()`.
   - Keep `trimmedKit` stripped of `roadGraph` (same as `roads: []`, `water`, `signals`) so `public/packs/.../kit.json` gains **`+0 B`** and `zurich-hb` stays safely under `1.50 MiB` gzip.
   - Bump `BAKE_GLB_SCHEMA_VERSION` by `+1` so the bake cache invalidates cleanly.
2. **`src/world/stations/StationKitGeometry.ts` (geometry consumption):**
   - Add optional `roadGraph?: SerializedRoadGraph` parameter (or optional field on `StationKitData` with `roads` fallback for stations without a `streets/<id>.json` channel).
   - **Edges & ballast preservation:** emit ribbons along `roadGraph.edges` (already setback-trimmed). When `flags & KIT_ROAD_FLAG_NO_BALLAST_CUT` (`32`) is set, **skip `ex.ballast` chopping** in `ribbons()` and lift vertices by interpolating the matching `roadGraph.bridges` ramp/deck clearance profile (`+6.5 m` rail / `+3.0 m` water, `<= 6%` grade) plus pier/abutment skirts down to ground.
   - **Junction fill polygons:** triangulate each CCW polygon in `roadGraph.junctions` (`earcut` / simple fan for convex hulls and monotone/ear-clipping for fillet loops) at `ground(x, z) + roadLiftM(dominantCls)` with plain asphalt tint (no centreline dash paint-through!).
   - **Crossings:** render zebra bands directly from `roadGraph.crossings` (`[xDm, yDm, angleDeg, halfWidthDm, kindCode]`) at exact setback lines instead of heuristically guessing arm setbacks in `crossingPaths()`.
   - **Dual carriageways & portals:** when `flags & KIT_ROAD_FLAG_PAIRED_DUAL` (`64`) is set, suppress median-side lamps/parked cars; at `roadGraph.portals`, terminate ribbon skirts cleanly with a dark portal cutoff face.
3. **`tools/station-refs/lib/kit.mjs` (optional opt-in only):**
   - Do **not** embed `roadGraph` into committed `public/stations/<id>.json` by default unless a non-pack fallback path requires it; if opt-in `--with-road-graph` is added later, `bakeGlb.mjs` must continue omitting it from `trimmedKit`.
4. **Verification gates for Stage B1b:**
   - Run `npm run packs:bake` + `npm run check:packs` (verify `zurich-hb` stays `< 1.50 MiB` gzip!).
   - Run `npm run score:landscape -- --only zurich-hb,basel-sbb,plovdiv` and verify `roads` dimension gains (`junctionSurface.badPct`, `danglingEnds`, `bridgeGaps`, `centrelineErrorP90M`).
