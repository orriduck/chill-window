---
name: corridor-segment-refine
description: Standardized 20 km x 5 km corridor segment refinement workflow for Swarm workers across US and European open routes. Audits and fixes each segment across six lenses (station, roads, bridges/tunnels, environment detail, asset hygiene, terrain calibration) with non-colliding ownership, GPU locking, and dual-light verification.
---

# Corridor Segment Refinement (20 km × 5 km)

> Macro five-round build order: [`area-design`](../area-design/SKILL.md). Per-part craft rules: [`station-craft`](../station-craft/SKILL.md), [`station-signage`](../station-signage/SKILL.md), [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md), [`railway-craft`](../railway-craft/SKILL.md), [`en-route-scenery`](../en-route-scenery/SKILL.md). Acceptance scoring: [`landscape-acceptance`](../landscape-acceptance/SKILL.md).

Standardizes corridor polish into deterministic **20 km × 5 km** work units so Swarm workers can refine all open routes in parallel without file collisions, missed boundary seams, or regressions.

## 1. Segment Spec, Architecture & File Map

- **Footprint:** `[startKm, endKm]` along track (**20 km** nominal; trailing leg remainder `< 4 km` folds into the final segment so no tiny stub exists) × **`±2.5 km` lateral** (`5 km` corridor width: near `0–150 m`, mid `150–600 m` 3D roads/houses, far `600 m–2.5 km` terrain/water/horizon).
- **Boundary overlap & tie-breaker:** Inspect **`±0.5 km`** past interior 20 km boundaries (`inspectFromKm`, `inspectToKm`) so straddling bridges, road cuts, or seams are never missed. Ownership is half-open `[startKm, endKm)` at interior boundaries (closed on the final segment): the segment containing a feature's midpoint owns edits to it.
- **Priority order:** **P1 Chicago ↔ New York** (Lake Shore Limited / Empire open legs) → **P2 NEC & Maine** (`new-york-penn` → `brunswick`) → **P3 Europe** (`zurich-hb` → `salzburg-hbf`).
- **Deterministic planner:** Run `tools/station-refs/planSegments.mjs` to list segments, ranges, station ownership, and exact inspector commands.

| Responsibility | Key Files |
| --- | --- |
| Segment planner, verifier & dynamic workflow | `tools/station-refs/planSegments.mjs`, `tools/station-refs/verifySegment.mjs`, `tools/station-refs/workflows/corridor_20x5_workflow.py`, `src/world/openStations.ts` |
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
3. **Shared-code isolation:** Fixes to shared runtime builders (`StationKitGeometry.ts`, `legRoads.ts`, `LegTowns.ts`, `WorldStreamer.ts`) land in their own focused PR first (tested on two other legs). Segment PRs modify only their segment card, leg data, leg landmarks, or owned station assets.
4. **GPU lock (`/tmp/chill-window-gpu.lock`):** WebGPU sweeps, Playwright screenshots, and `verify:route-stability` must acquire `/tmp/chill-window-gpu.lock` (one GPU browser run at a time across the host; do CPU/inspector work while waiting; release on exit via `trap`).
5. **PR granularity & autonomous fix vs follow-up:**
   - Target **1 PR per refined segment** (or one cohesive batch PR when adjacent segments on one leg share a single rebake).
   - Fix all concrete P0/P1 faults autonomously before merge: zero `thing-in-train`, zero `land-over-rail`, zero new unverified inspector rows, green CI.
   - Defer to an explicit follow-up issue/card item **only** when a fix requires a cross-leg shared-engine redesign or external survey data that is unavailable; never silently ignore a red finding.

## 3. Six-Lens Audit & Fix Checklist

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

# 3. Heights & LiDAR interchange levels (where LiDAR levels exist, e.g. boston-south)
npm run check:heights
node tools/station-refs/corridorCheck.mjs --levels <stationId>

# 4. Dual-light WebGPU visual sweep (acquire /tmp/chill-window-gpu.lock first!)
npm run build
node scripts/ride-sweep.mjs --station <fromStation> --s <stopS> --from <m0> --to <m1> --step 250 --hour 13 --label noon --out /tmp/seg-sweep
node scripts/ride-sweep.mjs --station <fromStation> --s <stopS> --from <m0> --to <m1> --step 250 --hour 17.8 --label lowsun --out /tmp/seg-sweep
# Close-ups + satellite side-by-side (also works past Boston South where ride-sweep does not reach):
node tools/station-refs/suspects.mjs --line <fromStation> --from <inspectFromKm> --to <inspectToKm> --limit 12 --sheet /tmp/seg-sheets

# 5. Performance, budgets, skills, docs, types & area tests
npm run verify:route-stability   # under /tmp/chill-window-gpu.lock when geometry/materials changed
npm run check:budgets && npm run check:skills && npm run docs:check && npm run typecheck
npm run test:areas
```

**Screenshot verification rules:**
- **Never commit screenshots, contact sheets, or `.verify/` artifacts to git.** Write all inspection imagery strictly to `/tmp/` (e.g. `/tmp/seg-sweep`, `/tmp/seg-sheets`, `/tmp/seg-closeups`).
- Open and zoom into close-ups before claiming a lens clean: inspect **outer-curb signal poles & stop bars** (no pole in a lane), **bridge piers/abutments & tunnel mouths** (zero floating ends or sky slivers), **floating shards/trees/houses**, and **noon vs low-sun (`--hour 17.8`) shadows, night window spill, and pop-ins**.
- Report exact before/after inspector counts, metrics, and visual findings directly in chat and the PR body.

## 5. Gotchas & Pitfalls

- **Whole-leg rebakes:** Never invoke `legroads.py`, `legtowns.py`, `legcrossings.py`, or `legscape.py` on a 20 km sub-range—they overwrite the whole leg's generated file. Edit the leg's config for the segment's range, rebake the full leg, and diff `suspects.mjs --line <from>` across the entire leg so adjacent segments stay clean.
- **Boston–Brunswick branch (`boston-portland`, `portland-freeport`, `freeport-brunswick`):** Runs on its own route off the world loop, so `scripts/ride-sweep.mjs` does not cover it; use `suspects.mjs --line <from> --at KM,LEFT --sheet /tmp/...` or `--open 1` instead.
- **Boston district rebake:** After any shared change to `StationKitGeometry.ts` or road levels, run `node tools/station-refs/boston-entry/bake.mjs` before `npm run packs:bake`, or `check:budgets` flags it stale.
- **Initial JS cap (PR #605):** Never add static `import` statements to `src/generated/lines/*/profile.ts` or `bends.ts`; keep all measured line data behind lazy `loadProfile` / `loadBends` imports.
- **GPU contention:** A browser run stalled `> 60 s` usually means another worker holds the GPU—always honor `/tmp/chill-window-gpu.lock`.

## 6. Open Gaps

- **Unopened P1 western legs:** `chicago-union` → `south-bend` → `toledo` → `cleveland` → `erie` will appear automatically in `planSegments.mjs` under P1 as soon as each leg lands in `tools/station-refs/lines/` and `src/world/openStations.ts`.
- **Single-command cruise + LoAF audit:** Tracked in [`landscape-acceptance`](../landscape-acceptance/SKILL.md) section 4c; until unified, run `suspects.mjs --line`, dual-light `ride-sweep.mjs`, and `verify:route-stability` on the same build.
- **LiDAR level coverage:** `corridorCheck.mjs --levels` currently has point-cloud output for `boston-south` only; other segments rely on USGS 3DEP / DEM checks and must mark non-LiDAR heights **estimated**.
