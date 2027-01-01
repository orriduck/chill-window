---
name: corridor-segment-refine
description: Standardized 20 km x 5 km corridor segment refinement workflow for Swarm workers across US open routes (Europe is a separate-owner track). Audits and fixes each segment across six lenses (station, roads, bridges/tunnels, environment detail, asset hygiene, terrain calibration) with non-colliding ownership, GPU locking, and dual-light verification.
---

# Corridor Segment Refinement (20 km × 5 km)

> Macro five-round build order: [`area-design`](../area-design/SKILL.md). Per-part craft rules: [`station-craft`](../station-craft/SKILL.md), [`station-signage`](../station-signage/SKILL.md), [`station-surroundings-10km`](../station-surroundings-10km/SKILL.md), [`railway-craft`](../railway-craft/SKILL.md), [`en-route-scenery`](../en-route-scenery/SKILL.md). Acceptance scoring: [`landscape-acceptance`](../landscape-acceptance/SKILL.md).

Standardizes corridor polish into deterministic **20 km × 5 km** work units so Swarm workers can refine all open routes in parallel without file collisions, missed boundary seams, or regressions.

> **Pass-1 Single-Shot Gate (v3):** Every new station and open-line PR must pass `node tools/station-refs/runLeg.mjs <west>-<east>` and the [Pass-1 Single-Shot Flow + 4-Quadrant Full-Frame Visual Gate](../area-design/SKILL.md#pass-1-single-shot-flow--4-quadrant-full-frame-visual-gate-v3) during Round 2. This full `20 km × 5 km` refinement workflow stays unchanged in scope, rigor, and steps so each pass concentrates on deep visual polish, photo fidelity, micro-transitions, and edge cases.

## 1. Segment Spec, Architecture & File Map

- **Footprint:** `[startKm, endKm]` along track (**20 km** nominal; trailing leg remainder `< 4 km` folds into the final segment so no tiny stub exists) × **`±2.5 km` lateral** (`5 km` corridor width: near `0–150 m`, mid `150–600 m` 3D roads/houses, far `600 m–2.5 km` terrain/water/horizon).
- **Boundary overlap & tie-breaker:** Inspect **`±0.5 km`** past interior 20 km boundaries (`inspectFromKm`, `inspectToKm`) so straddling bridges, road cuts, or seams are never missed. Ownership is half-open `[startKm, endKm)` at interior boundaries (closed on the final segment): the segment containing a feature's midpoint owns edits to it.
- **Priority order & US-only boundary:** **P1 California Zephyr westward from Chicago & Chicago ↔ New York** (`docs/landscape/areas/brief-california-zephyr.md` + Lake Shore Limited / Empire open legs) → **P2 NEC & Maine** (`new-york-penn` → `brunswick`). **Europe (`zurich-hb` → `salzburg-hbf`) is a separate-owner track:** US workers must never edit Europe packs, `src/world/stations/euHouseModels`, `src/__tests__/roads/europeHighways.test.ts`, or Alpine line configs.
- **Deterministic planner:** Run `tools/station-refs/planSegments.mjs` to list segments, ranges, station ownership, and exact inspector commands.

| Responsibility | Key Files |
| --- | --- |
| Segment planner, Pass-1 gate & verifier | `tools/station-refs/planSegments.mjs`, `tools/station-refs/verifyPass1.mjs`, `tools/station-refs/verifySegment.mjs`, `tools/station-refs/workflows/corridor_20x5_workflow.py`, `src/world/openStations.ts` |
| Rebake of a leg's map data (one command) | `tools/station-refs/rebakeLeg.mjs`, `tools/station-refs/lines/<line>.json` |
| Per-segment audit card template | `docs/landscape/segments/TEMPLATE.md` |
| Open-line inspector & LiDAR check | `tools/station-refs/suspects.mjs`, `tools/station-refs/corridorCheck.mjs` |
| References, guide lines, road network, buildings & dual-light scan | [`scene-toolkit`](../scene-toolkit/SKILL.md) (`npm run scene`), `docs/landscape/areas/CHECKS.md`, `docs/landscape/areas/TOOLS.md` |
| Station signage & hero checks | `src/stations/stationSignage.ts`, `src/stations/StationDwellCraft.ts` |
| Roads, crossings, furniture & `BRIDGE=128` | `tools/station-refs/legroads.py`, `src/world/stations/legRoads.ts`, `src/world/stations/legCrossings.ts`, `src/world/stations/highwayFurniture.ts`, `src/world/stations/StationKitGeometry.ts`, `scripts/lib/roadMetrics.mjs` |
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
5. **4-role refine loop (`Finder + Ref -> Fixer -> Verifier`):**
   - **Finder:** Runs `node tools/station-refs/runLeg.mjs <line> --base origin/main` (full-leg `strict: true` Pass-1 + inspector) and inventories P0/P1, `needs-review`, and worsened rows.
   - **Ref:** Gathers independent real-world satellite/aerial + street/cab photo references **before** any road, bridgehead, ramp, or interchange edit.
   - **Fixer:** Applies root-cause fixes on the claimed leg/assets (one active writer per leg) and runs `npm run test:areas` + `runLeg.mjs`.
   - **Verifier:** Independently re-runs `runLeg.mjs --base origin/main` (exit `0`) plus the 4-Quadrant Full-Frame Visual Gate (`13:00`/`18:36`/`21:18` + moving `INTERIOR`/`WINDOW`, **no "better than before" PASS**).
6. **PR granularity & autonomous fix vs follow-up:**
   - Target **1 PR per refined segment** (or one cohesive batch PR when adjacent segments on one leg share a single rebake).
   - Fix all concrete P0/P1, unresolved `needs-review`, and worsened faults autonomously before merge: zero `thing-in-train`, zero `land-over-rail`, green CI.
   - Defer to an explicit follow-up issue/card item **only** when a fix requires a cross-leg shared-engine redesign or external survey data that is unavailable; never silently ignore a red finding.

## 3. Six-Lens Audit & Fix Checklist

**Before the lenses:** get [levels and ground type](../../../docs/landscape/areas/CHECKS.md#levels-and-ground-first) right. Road markings are on hold, and detail has one distance rule: [fixed decisions](../area-design/SKILL.md#fixed-decisions-of-the-owner). The PR shows [rider views](../../../docs/landscape/areas/CHECKS.md#rider-views-before-and-after).

**First pass: the settings of the leg, not single places.** An older leg lacks what the newer legs take from the map, and one rebake then clears more rows than a day of single fixes (Zürich `s01`: 362 to 249). Compare `tools/station-refs/lines/<line>.json` with a newer leg before you open one sheet:

- `roads.widths: "mapped"` and `roads.tracksM`: street widths, bridge flags and farm tracks.
- `towns.buildingTags` and `towns.looks`: roofs, storeys and a regional look (`src/world/stations/townLooks.ts`).
- `trackside.toM`: measured ground beside the line for the first 20 km, where the source has 2 m tiles or better.
- `openGround`: the same past 20 km, out to 220 m. Raise `openGround.toM` for the next segment and bake with `--steps ground --pin`. A station pack ends 30 km from its stop, so it cannot hold this ground.

Audit every claimed segment across all six lenses and record outcomes in a card copied from `docs/landscape/segments/TEMPLATE.md`:

| # | Lens | What to Verify & Fix | Primary Checks |
| --- | --- | --- | --- |
| **1** | **Station (if present)** | Owned station hero GLB (`<= 12` draws, 0 embedded images, clean sockets), **Blender material names verified against `src/stations/StationBuilder.ts`** (zero untextured Play-Doh fallback, `#639`), platform/canopy/overpass alignment, [`station-signage`](../station-signage/SKILL.md) photo-backed nameplates & live PID, zero train/pillar clipping. | `npm run check:station-heroes`, tri-light (`13:00` / `18:36` / `21:18`) close-ups at `kit.reveal >= 0.99` |
| **2** | **Roads** | **PR #664 3 hard rules:** (1) verify real-world satellite/aerial + photo ref **before** editing/rebaking any road/highway/interchange (never patch blind from `suspects` alone); (2) capture **both bird's-eye top-down and tight road-level close-up + moving `INTERIOR`/`WINDOW`** for every touched interchange/approach; (3) **no "better than before" PASS**. Real OSM `lanes`/`width`/`surface`, split carriageways (`gradeSeparatedRoadsOnly`), PR #585 outer-curb signals & stop bars, dynamic `overbridgeRampM()` + retaining walls (no `BLEND_M = 8` drop, `#638`), ramp twist clamp (`cls <= 1 \|\| (cls === 5 && oneway)`, `#640`), ridge clearance (`legRoads.ts`), real-OSM `highwayFurniture.ts` (`overCrossingSegs` suppression, no guessed signs), zero dead-end roads at rail. | `runLeg.mjs`, `roadMetrics.test.ts`, `highwayFurniture.test.ts`, `lineRoads.test.ts` |
| **3** | **Bridges & Tunnels** | First-pass `BRIDGE=128` flags (`legroads.py`, `tools/station-refs/portland/towns.mjs`), honest `tools/station-refs/lib/openLine.mjs` `road.bridge` + `EDGE_CONCRETE_CODE` deck/wall recognition (`#638`), clearances (`>= 4.6 m` road; country rail clearance), pier/abutment seating, watertight extruded tunnel portals (no floating domino voussoirs, `#640`), zero sky/light leaks across midday/golden/dusk. | `suspects.mjs --line`, `corridorCheck.mjs`, `13:00` / `18:36` / `21:18` shots |
| **4** | **Environment Detail** | Real OSM building tags/roofs/materials (`buildingTags: true`, zero fake filler blocks), curb/lot aprons, forest/water shoreline continuity, `9.5 m` rail-clearance guard in `src/world/water/ShoreDressing.ts` (`#627`), `farBlocked()` water guard, sin-free IGN dither (`#626`), seated-window shadows, night spill, and zero mid-view pop-ins (`#607`). | Tri-light + seated `WINDOW` shots, `windowPopPrevention.test.ts` |
| **5** | **Asset Hygiene** | Dedicated Leg-class Blender 5.3 Meshopt landmark GLBs (`build-leg-landmarks.mjs`), dead assets removed, KTX2 & honest caps (`Initial JS <= 550 KB gz`, `Shared <= 12 MB` target / `20 MB` CI cap, `Leg <= 120 MB`, `Pack <= 8/3 MB`, zero static `profile.ts`/`bends.ts` imports), `StationKitRoad <= 15/16` texture slots, iOS JSC `Fn().toVar()` stack depth `<= 35` (`iosStackSafety.test.ts`), lazy SSR globals (`kitWater.ts`, `#636`), KTX2 idle-mode drain (`ktx2Loader.ts`, `#622`). | `npm run check:budgets`, `docs/ASSET_LOADING.md`, `iosStackSafety.test.ts` |
| **6** | **Terrain Calibration** | 1 m LiDAR / USGS 3DEP bare-earth where available (else DEM trend marked **estimated**), scrub AWS Terrarium / 3DEP bathymetry void & row-ringing spikes (`#631` `-181 m` Niantic abyss), zero cliff spikes (`land-step`, `land-seam`, `land-over-rail`), rail & ground rise aligned. | `npm run check:heights`, `suspects.mjs --line` |

For read-only desktop review, reuse one capture set across batches and roles with the [offline WINDOW ledger](../../../docs/landscape/DESKTOP_REVIEW.md). It links station and 20×5 km packages, flags retakes and reports coverage without replacing Finder or the visual gate.

## 4. Exact Commands & Verification Recipes

```sh
# 1. Plan & claim deterministic 20 km x 5 km segments (Markdown or JSON)
node tools/station-refs/planSegments.mjs --priority P1 --format md
node tools/station-refs/planSegments.mjs --line erie-buffalo --format json
python3 tools/station-refs/workflows/corridor_20x5_workflow.py --priority P1 --dry-run

# 2. All checks without a GPU, each fault graded P0 / P1 / P2, before and after; then the 6-lens segment verifier
node tools/station-refs/runLeg.mjs <line> --from <inspectFromKm> --to <inspectToKm> --base origin/main
node tools/station-refs/verifySegment.mjs --segment <segmentId>

# 2b. Bake the map data of the whole leg after a change of tools/station-refs/lines/<line>.json (needs osmium and uv)
#     PROFILE: the survey on branch data/global-rail-network (Git LFS), or the output of openline.py. REGION: a Geofabrik extract.
node tools/station-refs/rebakeLeg.mjs <line> --profile PROFILE.json.gz --extract REGION.osm.pbf [--steps crossings,roads,towns,trackside,ground] [--keep] [--pin]

# 3. Heights & LiDAR interchange levels (where LiDAR levels exist, e.g. boston-south)
npm run check:heights
node tools/station-refs/corridorCheck.mjs --levels <stationId>

# 4. Before you edit a place: references, guide lines, streets and buildings (scene-toolkit skill). Then the dual-light scan (GPU lock; km from the stop)
npm run build
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock npm run scene -- all <leg> --at <km>,<left>
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock npm run scene -- scan <leg> --from <km0> --to <km1> --step 250 --hours 13,17.8
# The worst rows of the inspector beside the aerial photo:
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock node tools/station-refs/suspects.mjs --line <fromStation> --from <inspectFromKm> --to <inspectToKm> --limit 12 --sheet /tmp/seg-sheets

# The west cut: walls, ramps, decks and streets where they meet (runLeg.mjs boston-portland runs it too)
node tools/station-refs/portland/checkWest.mjs

# 5. Performance, budgets, skills, docs, types & area tests
/usr/bin/lockf -k -t 900 /tmp/chill-window-gpu.lock npm run verify:route-stability   # when geometry/materials changed
npm run check:budgets && npm run check:skills && npm run docs:check && npm run typecheck
npm run test:areas
```

**Pictures:** the [visual gate of `area-design`](../area-design/SKILL.md#pass-1-single-shot-flow--4-quadrant-full-frame-visual-gate-v3) holds here too. Report the table of levels from `runLeg.mjs` and what you saw in chat and in the PR body.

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
- **The line of the Itinerary map is some 100 m off** past 15 km at Zürich, and up to 450 m on the way to Sargans. The toolkit finds the place by its streets (`npm run scene -- where`), and `--sheet` uses the same fit.
- **Change of ends (Boston–Brunswick):** `npm run scene -- where boston-south-allston --at KM` is the west cut, `boston-south` the line after the change of ends. Then ride both ways through the dwell. Log `PortlandRoute.journeyDistance`, arm, heading, seat and look direction for each frame. On the north arm journey metres equal twice the stop distance minus `d`. The same `d` on the west arm can be a different street. Pair left outbound with right inbound by a fixed landmark. Check that the same seat stays put during the cab change.
- **Roads beside a fork:** The open-line inspector sees one arm. Overlay the road axes on the decoded pavement of both arms and any dedicated viaduct in the same survey frame. Probe each height independently. A missing strip in one layer can be a duplicate below a complete deck. Check the last loaded tile in both directions before dropping a duplicate.
- **Divided roads at a rail cut:** Compare lane count, axis spacing and the width tag on both ways. A repeated width can cover the entire road. Trace the median to the merge and check the number of physical spans against an underside photo. Probe the opening along each track, then follow each lane through both bridge ends. On a diagonal crossing, test the entire bearing against both pavement edges. A wall clear of the rails can still block an outer motorway lane. Test station fences against the pavement footprint too. A ray at windscreen height passes over a low fence painted across a lane when a bridge screen loses its layer.
- **Boston district rebake:** After any shared change to `StationKitGeometry.ts` or road levels, run `node tools/station-refs/boston-entry/bake.mjs` before `npm run packs:bake`, or `check:budgets` flags it stale.
- **Saw teeth along a street or a river (PR #885):** a class that is chosen per triangle or per vertex shows the mesh. Give the land under a street the kind of the land beside it, blend colours at the vertices, and let the land fall evenly through the water line (`legWaterDepth`). A yes/no test for "in the water" draws a saw at every cell size.
- **Mounds behind a retaining wall (PR #885):** the survey puts the line of a wall up to 1.3 m in front of the real one and gives its top the height of the bushes behind it. Level the top (`evenTop`), fill the strip behind it (`fillBehind`), then smooth the bank (`smoothBank`), in this order: smoothing first pulls the land under the top, and it shows through the wall. A low wall holds a bank only where the land behind stands over its top; a thin barrier does not.
- **Survey rim (PR #885):** `boston-south.out.json.gz` fades its west rim (journey 1,900–2,040 m) down to rail level, and the 3DEP rows of `westLand.py` fade there too. Take the street level from the tops of the surveyed walls (`STREET` in `SouthBayCut.ts`), and lift the rim as the last step: a smoothing pass after it drags the high land back onto the railway.
- **Road through a tunnel (PR #885):** a bore with a dark end wall is only for a road that leaves the mapped area. When both mouths are in the game, draw the road from mouth to mouth (`TUNNEL` in `westLand.mjs`, mouth flag `through`). Then look for what stands in the lanes: old survey walls, house foundations, piers, and the row of terrain that steps up to the roof (`roadBore` in `route.ts`). Look from inside, from both mouths and from the air: a roof above the street shows as dark shards.
- **Junction at the foot of a deck (PR #885):** do not join crossing lines of the map with a ramp. Describe the junction once in `JUNCTIONS` in `westLand.mjs` (lanes, crossings, stop lines and islands of the map). `junction.py` makes one surface with round corners, kerbs and footways. Its asphalt is .45 m thick, not .46, or the paint of the decks goes over it. Check it from above, at the foot of the deck and at each street end.
- **A tile with its own origin (PR #885):** an entry of `westCorridor.json` can hold `at`. A tool that writes into its plan must use it: the walls of tile 5400 stood 23 m off, on the ramp of Commonwealth Avenue.
- **A clipped street (PR #885):** clip the part that lies on a ramp or a cut, never the whole segment of the map. A long segment left a ramp that ended in the grass 20 m before its street.
- **A filter or a bake that you change but do not see:** the pack of Boston South copies `boston-district.glb`. Bake that first, then the packs, then `npx vite build`, then start the preview again.
- **Streets that the bake drops (PR #885):** count the length before and after. A step of the map longer than the byte of the format lost 11 of 133 km without a word. The writer now stops the bake. A mapped `width` in Boston is that of the plot, so cap it by the lanes.
- **A tunnel mouth is a hole, not a wall:** give it a bore with walls, a roof, a road and lamps that fade (`boreOf` in `roadLevels.ts`). The survey smears the slope behind the mouth over some 12 m, so the roof comes from the mouth and not from the grid.
- **A pier stays under its deck:** a skew bridge has its columns in the median, along the lower road. A beam that sticks out more than 2.5 m needs a span of more than 55 m as its reason.
- **A covered line has a city on it:** the bed rule must not remove streets and houses there. The land steps up to the roof in one row, which is open over the tracks; a slow fade buries the tracks. A house over the rails stands on the roof, and its base wall goes down beside the tracks only.
- **A road that ends in a yard** gets a cross piece to turn on, and a deck takes away the mapped street under it.
- **Look inside after each change on top:** stand in the hall and in the bore and look both ways. A foundation, a land sheet or a gap to the sky shows only there.
- **A brown barn as large as a block:** the map tags a car park with floors as `garages`, the tag of a shed. A shed gets a gable and no windows. `towns.mjs` makes a garage of 600 m² or more a flat concrete car park.
- **Take one picture for each fault of the audit, from the camera of the audit.** An aerial view of the same place hides what the window shows. Put it beside the old picture before you write "fixed".
- **Teeth on top of a retaining wall:** the survey rounds the land behind a wall into a slope of grid steps. `fillBehind` in `groundCut.ts` fills it to the wall where the bank is as high as the wall, `closeWalls` closes a wall where a bridge hides it from the survey and the open nose of a bank, and `wallUnderDecks` keeps the coping under the slab.
- **A deck that ends on a street is a crossing:** lane lines stop there. Give bridges of class 2 to 4 to `junctionPaintGaps` too, or the paint of the deck runs over the street.
- **A pit beside a house can be a building site:** 3DEP shows the ground on the day of the flight. A hole of some 100 m in the city with street level on both sides goes into `PITS` in `ground.py`.
- **A park in the city is no forest:** `treeShare` in `route.ts` keeps a quarter of the trees of the region on the green land of the city map and a tenth on paved ground.
- **Look from above first:** one picture from 170 m over each bridge shows loose ends, walls in a road and missing streets that ten pictures from the window hide. Then check the seat, because only the seat sets the level.
- **Initial JS cap (PR #605):** Never add static `import` statements to `src/generated/lines/*/profile.ts` or `bends.ts`; keep all measured line data behind lazy `loadProfile` / `loadBends` imports.
- **US residential & yards kit (PR #677 pilot):** Configured in `src/world/stations/usHouseLegs.json` (`penn-new-haven`, `lincoln-ne-omaha`), driven by `src/world/stations/usHouseKit.ts`, `src/world/stations/usTownLots.ts`, and `src/world/stations/usYards.ts` (built via `tools/asset-studio/build-us-house-kit.mjs`). **Corner-shop retention:** untagged `commercial-corner` footprints keep their upper-storey storefront (`planLot` returns `null`); tagged houses still replace. **2 m privacy fence setback:** `Obstacles.screensWall` holds privacy fences `Math.ceil(dims.privacy[2]) = 2 m` clear of mapped walls/windows across tile boundaries.
- **Trees among the houses of a line with `looks`:** US lines with `looks` do not yet thin/shrink town trees (unlike the separate EU alpine legs).
- **EU-only track gotchas (reference only — US workers do not edit EU files):** Alpine `roads.signs` / `roads.boredM` / `europeHighways.test.ts`, `euHouseMatch.ts` / `euHouseModels` (`build-eu-house-kit.mjs`), and `wms.geo.admin.ch` / `swissalti3d` notes apply solely to the separate-owner Europe track.
- **GPU contention:** A browser run stalled `> 60 s` usually means another worker holds the GPU—always honor `/tmp/chill-window-gpu.lock`.

## 6. Open Gaps

- **Unopened P1 California Zephyr westward legs (W2–W4):** Wave 1 (`galesburg`, `osceola`, `omaha`, `lincoln-ne`) is open on `main`; remaining legs from `hastings-ne` → `denver-union` → `san-francisco-bay` (kickoff plan in `docs/landscape/areas/brief-california-zephyr.md`) appear in `planSegments.mjs` under P1 as each lands in `tools/station-refs/lines/` and `src/world/openStations.ts`.
- **Single-command cruise + LoAF audit:** Tracked in [`landscape-acceptance`](../landscape-acceptance/SKILL.md) section 4c; until unified, run `runLeg.mjs`, a dual-light `npm run scene -- scan`, and `verify:route-stability` on the same build.
- **LiDAR level coverage:** `corridorCheck.mjs --levels` currently has point-cloud output for `boston-south` only; other segments rely on USGS 3DEP / DEM checks and must mark non-LiDAR heights **estimated**.
