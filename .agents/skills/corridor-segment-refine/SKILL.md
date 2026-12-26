---
name: corridor-segment-refine
description: Standardized 20 km x 5 km corridor segment refinement workflow for Swarm workers across US and European open routes. Audits and fixes each segment across six lenses (station, roads, bridges/tunnels, environment detail, asset hygiene, terrain calibration) with non-colliding ownership, GPU locking, and dual-light verification.
---

# Corridor Segment Refinement (20 km × 5 km)

> Macro five-round build order: [`area-design`](../area-design/SKILL.md). Per-part craft rules: [`station-craft`](../station-craft/SKILL.md), [`station-signage`](../station-signage/SKILL.md), [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md), [`railway-craft`](../railway-craft/SKILL.md), [`en-route-scenery`](../en-route-scenery/SKILL.md). Acceptance scoring: [`landscape-acceptance`](../landscape-acceptance/SKILL.md).

Standardizes corridor polish into deterministic **20 km × 5 km** work units so Swarm workers can refine all open routes in parallel without file collisions, missed boundary seams, or regressions.

> **Shift-left baseline:** New stations and open-line PRs are now expected to land the [Build-Time Refinement Baseline](../area-design/SKILL.md#build-time-refinement-baseline-shift-left) during Round 2. This full `20 km × 5 km` refinement workflow stays unchanged in scope, rigor, and steps so each pass can concentrate on deep visual polish, photo fidelity, micro-transitions, and edge cases.

## 1. Segment Spec, Architecture & File Map

- **Footprint:** `[startKm, endKm]` along track (**20 km** nominal; trailing leg remainder `< 4 km` folds into the final segment so no tiny stub exists) × **`±2.5 km` lateral** (`5 km` corridor width: near `0–150 m`, mid `150–600 m` 3D roads/houses, far `600 m–2.5 km` terrain/water/horizon).
- **Boundary overlap & tie-breaker:** Inspect **`±0.5 km`** past interior 20 km boundaries (`inspectFromKm`, `inspectToKm`) so straddling bridges, road cuts, or seams are never missed. Ownership is half-open `[startKm, endKm)` at interior boundaries (closed on the final segment): the segment containing a feature's midpoint owns edits to it.
- **Priority order:** **P1 Chicago ↔ New York** (Lake Shore Limited / Empire open legs) → **P2 NEC & Maine** (`new-york-penn` → `brunswick`) → **P3 Europe** (`zurich-hb` → `salzburg-hbf`).
- **Deterministic planner:** Run `tools/station-refs/planSegments.mjs` to list segments, ranges, station ownership, and exact inspector commands.

| Responsibility | Key Files |
| --- | --- |
| Segment planner, verifier & dynamic workflow | `tools/station-refs/planSegments.mjs`, `tools/station-refs/verifySegment.mjs`, `tools/station-refs/workflows/corridor_20x5_workflow.py`, `src/world/openStations.ts` |
| Rebake of a leg's map data (one command) | `tools/station-refs/rebakeLeg.mjs`, `tools/station-refs/lines/<line>.json` |
| Per-segment audit card template | `docs/landscape/segments/TEMPLATE.md` |
| Open-line inspector & LiDAR check | `tools/station-refs/suspects.mjs`, `tools/station-refs/corridorCheck.mjs` |
| Dual-light visual sweep & checks | `scripts/ride-sweep.mjs`, `docs/landscape/areas/CHECKS.md`, `docs/landscape/areas/TOOLS.md` |
| Station signage & hero checks | `src/stations/stationSignage.ts`, `src/stations/StationDwellCraft.ts` |
| Roads, crossings & `BRIDGE=128` | `tools/station-refs/legroads.py`, `src/world/stations/legRoads.ts`, `src/world/stations/StationKitGeometry.ts`, `scripts/lib/roadMetrics.mjs` |
| Environment, water & window shadows | `src/world/stations/StationSurroundings.ts`, `src/world/stations/LegTowns.ts`, `src/world/trainWindowSpill.ts`, `src/world/WorldStreamer.ts` |
| Leg landmarks, budgets & skill gate | `tools/asset-studio/build-leg-landmarks.mjs`, `docs/ASSET_LOADING.md`, `scripts/ci/check-skill-loop.mjs` |

## 2. Swarm Slicing, Ownership & PR Rules

1. **Claim a non-colliding slice:** Generate the table via `node tools/station-refs/planSegments.mjs --priority P1`. Assign **one active writer per leg** when modifying leg-level config or generated files (`tools/station-refs/lines/<line>.json`, `src/generated/lines/<line>/*`), because `legroads.py`/`legtowns.py`/`legcrossings.py`/`legscape.py` bake whole legs at once. Parallel workers on different legs (`erie-buffalo`, `buffalo-rochester`, `rochester-syracuse`, etc.) never collide.
2. **Canonical station ownership (zero double-edits):**
   - Segment `s01` (`0–20 km`) owns the leg's `from` station (`hero.glb`, `arch.json`, `stationSignage.ts`, kit/pack).
   - A section-end terminus (`brunswick`, `salzburg-hbf`) is owned by the final segment of its inbound leg.
   - Non-terminal final segments check the `to` station's **arrival approach seam only**; they never edit the `to` station's hero or signage (owned by the next leg's `s01`).
3. **Shared-code isolation:** Fixes to shared runtime builders (`StationKitGeometry.ts`, `legRoads.ts`, `LegTowns.ts`, `WorldStreamer.ts`) land in their own focused PR first (tested on two other legs). One exception: a shared fix that only this leg's data can reach may stay in the segment PR; name it there. Segment PRs modify only their segment card, leg data, leg landmarks, or owned station assets.
4. **GPU lock (`/tmp/chill-window-gpu.lock`):** WebGPU sweeps, Playwright screenshots, and `verify:route-stability` start through `/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock <command>` (one GPU browser run at a time across the host; do CPU/inspector work while waiting). `lockf` holds the lock for the time of the command. The empty file always exists and says nothing: do not test for it and do not delete it.
5. **PR granularity & autonomous fix vs follow-up:**
   - Target **1 PR per refined segment** (or one cohesive batch PR when adjacent segments on one leg share a single rebake).
   - Fix all concrete P0/P1 faults autonomously before merge: zero `thing-in-train`, zero `land-over-rail`, zero new unverified inspector rows, green CI.
   - Defer to an explicit follow-up issue/card item **only** when a fix requires a cross-leg shared-engine redesign or external survey data that is unavailable; never silently ignore a red finding.

## 3. Six-Lens Audit & Fix Checklist

**First pass: the settings of the leg, not single places.** An older leg lacks what the newer legs take from the map, and one rebake then clears more rows than a day of single fixes (Zürich `s01`: 362 to 249). Compare `tools/station-refs/lines/<line>.json` with a newer leg before you open one sheet:

- `roads.widths: "mapped"` and `roads.tracksM`: street widths, bridge flags and farm tracks.
- `towns.buildingTags` and `towns.looks`: roofs, storeys and a regional look (`src/world/stations/townLooks.ts`).
- `trackside.toM`: measured ground beside the line for the first 20 km, where the source has 2 m tiles or better.
- `openGround`: the same past 20 km, out to 220 m. Raise `openGround.toM` for the next segment and bake with `--steps ground --pin`. A station pack ends 30 km from its stop, so it cannot hold this ground.

Audit every claimed segment across all six lenses and record outcomes in a card copied from `docs/landscape/segments/TEMPLATE.md`:

| # | Lens | What to Verify & Fix | Primary Checks |
| --- | --- | --- | --- |
| **1** | **Station (if present)** | Owned station hero GLB (`<= 12` draws, 0 embedded images, clean sockets), platform/canopy/overpass alignment, [`station-signage`](../station-signage/SKILL.md) photo-backed nameplates & live PID screens (`stationSignage.ts`, `StationDwellCraft.ts`), zero train/pillar clipping. | `npm run check:station-heroes`, close-up seat + platform shots |
| **2** | **Roads** | Real OSM `lanes`/`width`/`surface`, split carriageways with median gap (`gradeSeparatedRoadsOnly`), PR #585 outer-curb signal poles & crosswalk stop bars (`StationKitGeometry.ts`, `roadMetrics.mjs`), US MUTCD / local grade crossings, zero dead-end roads at rail (`street-cut-by-line`, `street-ends-at-line`, `street-gap`). | `suspects.mjs --line`, `roadMetrics.test.ts` |
| **3** | **Bridges & Tunnels** | `BRIDGE = 128` flag (`legroads.py` / `legRoads.ts`) grade-separating decks off-track, underpass clearances (`>= 4.6 m` road; country rail clearance), pier/abutment seating (`bridge-end-in-air`, `bridge-as-bank`), tunnel portal/floor seals, zero sky/light leaks at noon and low sun. | `suspects.mjs --line`, `corridorCheck.mjs`, noon + `--hour 17.8` shots |
| **4** | **Environment Detail** | Real OSM building tags/roofs/materials (`buildingTags: true`, zero fake filler blocks), curb/lot aprons, forest/water shoreline continuity, `farBlocked()` protecting water (`StationSurroundings.ts`), seated-window train shadows, night ground spill, and zero mid-view pop-ins (PR #607, `trainWindowSpill.ts`). | Noon + `--hour 17.8` + night window shots, `windowPopPrevention.test.ts` |
| **5** | **Asset Hygiene** | Oversized landmarks authored as dedicated Leg-class Blender 5.3 Meshopt GLBs (`build-leg-landmarks.mjs`), delete superseded dead assets in same PR, KTX2 textures & strict caps (`Initial JS <= 550 KB gz`, `Shared <= 20 MB`, `Leg <= 40 MB`, `Pack <= 8 MB raw / <= 3 MB gz`, zero static line profile/bend imports per PR #605). | `npm run check:budgets`, `docs/ASSET_LOADING.md` |
| **6** | **Terrain Calibration** | 1 m LiDAR / USGS 3DEP bare-earth where available (else DEM trend explicitly marked **estimated**), bathymetry void clamping, zero cliff spikes (`land-step`, `land-seam`, `land-over-rail`), rail & ground rise aligned. | `npm run check:heights`, `suspects.mjs --line` |

## 4. Exact Commands & Verification Recipes

```sh
# 1. Plan & claim deterministic 20 km x 5 km segments (Markdown or JSON)
node tools/station-refs/planSegments.mjs --priority P1 --format md
node tools/station-refs/planSegments.mjs --line erie-buffalo --format json
python3 tools/station-refs/workflows/corridor_20x5_workflow.py --priority P1 --dry-run

# 2. Fast non-GPU 6-lens segment verifier + open-line inspector (±0.5 km overlap)
node tools/station-refs/verifySegment.mjs --segment <segmentId>
node tools/station-refs/suspects.mjs --line <fromStation> --from <inspectFromKm> --to <inspectToKm> --reach 600 --json /tmp/seg-before.json
# ... apply fixes & rebuild ...
node tools/station-refs/suspects.mjs --line <fromStation> --from <inspectFromKm> --to <inspectToKm> --reach 600 --json /tmp/seg-after.json

# 2b. Bake the map data of the whole leg after a change of tools/station-refs/lines/<line>.json (needs osmium and uv)
#     PROFILE: the survey on branch data/global-rail-network (Git LFS), or the output of openline.py. REGION: a Geofabrik extract.
node tools/station-refs/rebakeLeg.mjs <line> --profile PROFILE.json.gz --extract REGION.osm.pbf [--steps crossings,roads,towns,trackside,ground] [--keep] [--pin]

# 3. Heights & LiDAR interchange levels (where LiDAR levels exist, e.g. boston-south)
npm run check:heights
node tools/station-refs/corridorCheck.mjs --levels <stationId>

# 4. Dual-light WebGPU visual sweep (GPU lock; distances are metres from the stop)
npm run build
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock node scripts/ride-sweep.mjs --station <fromStation> --from <m0> --to <m1> --step 250 --hour 13 --label noon --out /tmp/seg-sweep
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock node scripts/ride-sweep.mjs --station <fromStation> --from <m0> --to <m1> --step 250 --hour 17.8 --label lowsun --out /tmp/seg-sweep
# Close-ups + satellite side-by-side (also works past Boston South where ride-sweep does not reach):
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock node tools/station-refs/suspects.mjs --line <fromStation> --from <inspectFromKm> --to <inspectToKm> --limit 12 --sheet /tmp/seg-sheets

# 5. Performance, budgets, skills, docs, types & area tests
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock npm run verify:route-stability   # when geometry/materials changed
npm run check:budgets && npm run check:skills && npm run docs:check && npm run typecheck
npm run test:areas
```

**Screenshot verification rules:**
- **Never commit screenshots, contact sheets, or `.verify/` artifacts to git.** Write all inspection imagery strictly to `/tmp/` (e.g. `/tmp/seg-sweep`, `/tmp/seg-sheets`, `/tmp/seg-closeups`).
- Open and zoom into close-ups before claiming a lens clean: inspect **outer-curb signal poles & stop bars** (no pole in a lane), **bridge piers/abutments & tunnel mouths** (zero floating ends or sky slivers), **floating shards/trees/houses**, and **noon vs low-sun (`--hour 17.8`) shadows, night window spill, and pop-ins**.
- Report exact before/after inspector counts, metrics, and visual findings directly in chat and the PR body.

## 5. Gotchas & Pitfalls

- **Whole-leg rebakes:** Never invoke `legroads.py`, `legtowns.py`, `legcrossings.py`, or `legscape.py` on a 20 km sub-range—they overwrite the whole leg's generated file. Edit the leg's config for the segment's range, rebake the full leg, and diff `suspects.mjs --line <from>` across the entire leg so adjacent segments stay clean.
- **Order of a rebake:** crossings, then streets, then houses; `trackCuts.mjs` after `trackside.py`, which writes its block without `cuts`. `rebakeLeg.mjs` keeps this order. Compare the inspector of the whole leg after each run.
- **A longer `trackside` needs a check of the land, not only of the bake.** Print the land height at 18, 42 and 90 m beside the line, before and after. A change of the station disk can hide the strip (PR #609 did, from 9.9 km on), or put a false cliff beside it where the line comes back into the disk.
- **A longer `trackside` needs the fence rule too.** `isThroughTrackside` in `surveyedRail.ts` stops the general fence where the strip builds the real edge. Two fences side by side mean that it does not cover the new part.
- **A house that is on no map:** the line of the game bends otherwise than the real one, so a house 1.4 km beside km 41 came down on the bed at km 44. `standHouse` in `LegTowns.ts` leaves such a house out within 600 m of the line. The inspector skips a house of another stretch, so look for one from above, and compare with the list of `decodeTowns`.
- **Houses in a street:** `legtowns.py` cuts an L or U outline into boxes, and moves a wall that stands on the asphalt of `roads.ts` by at most 35 % of the house. More than 150 m from the line, a house that would lose more moves as a whole, at most 12 m. It reads `roads.ts`, so bake the streets first. What is left is mostly a yard street that runs into a hall.
- **A hill with a flat top, or a cliff beside a tunnel:** the heights of `ground.ts` are bytes. `trackside.py` prints how many reach the limit (38 m at 4 m from the line, 151 m at 100 m). Over a tunnel the measured hill is drawn, with the hood of the portal at each end.
- **A river beside the line needs `towns.rivers`:** the measured ground holds its trench, but not its water. Name the river and its width, and limit it with `riversFromM`, `riversToM` and `riversSideM`.
- **A check of a place against the official Swiss map:** `https://wms.geo.admin.ch/` serves `ch.swisstopo.swissimage` (photo) and `ch.swisstopo.pixelkarte-farbe` (map) for a box in EPSG:2056, the grid of the profile. Unlike the photo of a sheet, it is on the metre.
- **`npm run build` takes 5 to 10 minutes after a change of the shared builders or `src/generated/lines/index.ts`:** `prebuild` bakes every station pack again. Collect such changes, and start one build.
- **`scape.ts` can be coarse:** its header names the land source. AWS Terrain Tiles are **estimated**, and a finer `scape.stepM` over them brings no gain.
- **A street on a slope beside the line:** `levelStreet` in `legRoads.ts` lifts it by at most 2 m, nearly level across, with a stone wall down to the land. A joint with another street keeps its height. A street on a steeper cliff still tilts: its place on the map or the land is wrong there, so check both.
- **Ground tiles hold the surface of a lake:** `trackside.py` cuts the bed 4 m deeper where the ground lies within 0.4 m of `lakes.levelM`. If islands show in a lake, compare that level with the tiles: Lake Zürich is 405.7 m in swissALTI3D and 406 m in the settings.
- **A path under the line beside a lake:** the one water plane floods all land below its level. `crossings.ts` keeps such a path 0.35 m over the lake. If less than 2 m is left under the rail, list the path in `crossings.closedSubways`: only the stair houses stand then.
- **Tiles for a wider strip:** a `KeyError` of `trackside.py` names a tile that `swissalti3d/<line>.tiles` does not list. For `ground`, `--pin` adds it with its year and SHA-256.
- **`vite preview --outDir` still serves `dist` of this worktree**, and a running preview keeps the old index after a build. For a "before" picture start the preview in a worktree of `main`, and compare the `index-*.js` name of both.
- **The aerial photo of a sheet can be off:** its place comes from the simple line of the Itinerary map. At Zürich it is some 100 m off past 15 km. Find a crossing in both pictures before you trust it; else use the map and the measured ground.
- **Boston–Brunswick branch (`boston-portland`, `portland-freeport`, `freeport-brunswick`):** Runs on its own route off the world loop, so `scripts/ride-sweep.mjs` does not cover it; use `suspects.mjs --line <from> --at KM,LEFT --sheet /tmp/...` or `--open 1` instead.
- **Boston district rebake:** After any shared change to `StationKitGeometry.ts` or road levels, run `node tools/station-refs/boston-entry/bake.mjs` before `npm run packs:bake`, or `check:budgets` flags it stale.
- **Initial JS cap (PR #605):** Never add static `import` statements to `src/generated/lines/*/profile.ts` or `bends.ts`; keep all measured line data behind lazy `loadProfile` / `loadBends` imports.
- **GPU contention:** A browser run stalled `> 60 s` usually means another worker holds the GPU—always honor `/tmp/chill-window-gpu.lock`.

## 6. Open Gaps

- **Unopened P1 western legs:** `chicago-union` → `south-bend` → `toledo` → `cleveland` → `erie` will appear automatically in `planSegments.mjs` under P1 as soon as each leg lands in `tools/station-refs/lines/` and `src/world/openStations.ts`.
- **Single-command cruise + LoAF audit:** Tracked in [`landscape-acceptance`](../landscape-acceptance/SKILL.md) section 4c; until unified, run `suspects.mjs --line`, dual-light `ride-sweep.mjs`, and `verify:route-stability` on the same build.
- **LiDAR level coverage:** `corridorCheck.mjs --levels` currently has point-cloud output for `boston-south` only; other segments rely on USGS 3DEP / DEM checks and must mark non-LiDAR heights **estimated**.
