# Corridor Segment Refinement Card — `poughkeepsie-penn` (`s01`–`s06`, 116.96 km)

- **Leg:** `poughkeepsie-penn` (`poughkeepsie` → `new-york-penn`, `116,959 m`, `6` segments, terrain: `3dep`)
- **Owned station:** `poughkeepsie` (`s01`)
- **Arrival seam:** `new-york-penn` (`s06`)
- **Settings audit (v3 Pass-1 baseline):** `buildingTags: true`, `skipDriveways: true`, `skipDeadEndService: true`, `gradeSeparatedRoadsOnly: true`, `widths: "mapped"`, `tracksM: 150`, `mappedRiverBridges: true`, `BRIDGE=128` (`166/3,075` road rows).

## Hudson River Highway Corridor Refinement (Item 170)
Focused end-to-end audit and systemic fixes along the parallel Hudson River highways (**Henry Hudson Pkwy / NY-9A, I-95 George Washington Bridge, I-287 Gov. Mario M. Cuomo / Tappan Zee Bridge, US-9 / Bear Mountain Bridge, and I-84 Newburgh-Beacon Bridge**):

1. **Over-water river bridges, cliffside abutments & elevated viaduct handoffs (`legcrossings.py`, `legRoads.ts`, `legCrossings.ts`, `LegTowns.ts`):**
   - Kept open `bridge=yes` ends of `OVER` crossings elevated instead of plunging to Hudson River/park DEM (`I-84`, `I-287` + shared-use path, `GWB`, `W 158th St HHP`).
   - Pinned `BRIDGE=128` road endpoints in `prepareRoadTileLayout()` to matching `OVER` crossing decks and landing embankment highway heights (eliminating the vertical masonry wall step between Bear Mountain Bridge and US-9 east approach), left open mid-river bridge ends unpinned (propagating deck height horizontally on concrete piers instead of diving into water), kept dry-ground low-clearance bridge approaches (`< 1.8 m`) grounded on continuous coursed-stone retaining walls instead of floating over hollow air gaps, kept bridge decks laterally level on steep cliffside slopes, tapered two-way `cls <= 1` width steps flush, sealed retained junction apron perimeter masonry walls, and omitted redundant steel fence railings & mid-river abutment walls on US `cls <= 1` overbridges.
   - Added `clearForPier` checks to `legCrossings.ts` `buildDeck()` so George Washington Bridge piers shift clear of parallel Henry Hudson Parkway lanes underneath.
2. **Parallel highway continuity & waterfront causeways (`legroads.py`, `legRoads.ts`, `LegTowns.ts`):**
   - Made `covered()` grade-separated and heading-aligned (`|dot| > 0.85`) and guarded `cls <= 1` motorways from lower-class crossings — eliminated the `22 m` Dyckman St HHP gap (`km 101.88`) and `59 m` Riverbank HHP viaduct gap (`km 107.80–107.86`).
   - Allowed `beside_bed()` to nudge parallel `cls <= 1` highways staying clear of the rail bed (`>= bed_edge + 1.5 m`) — eliminated the `100 m` chopped HHP wall under the GWB (`km 103.97–104.07`).
   - Promoted non-bridge `cls <= 1` / one-way ramp segments dipping below `dryM` across shoreline coves into elevated waterfront causeway decks (`HHP SB km 108.01–108.35`).
   - Prevented `buildTownRoadJunctions()` Step 5 T-snaps from bridging loose stubs across grass onto `cls <= 1` motorways or across mismatched bridge/ground levels (eliminated the diagonal asphalt tongue at `km 107.60`).
   - Kept elevated rooftop pedestrian bridges (`W 145th St` to Riverbank State Park, `km 107.27`) on their deck instead of dumping a `17 m` earth mound onto the Henry Hudson Parkway underneath.
3. **Pass-1 v3 Gate (`verifyPass1.mjs --leg poughkeepsie-penn --strict`):**
   - **PASS (exit 0, 0 failures)**: added `skipDeadEndService: true` and bound `pok_bronze` in `StationBuilder.ts` (`bindHeroStationGlb`).
   - **Suspects (`suspects.mjs --line poughkeepsie --reach 600`):**
     - **Total:** `319 → 271` (`-48`)
     - **`street-in-water`:** **`2 → 0`** (100% eliminated on I-287 Tappan Zee)
     - **`bridge-end-in-air`:** **`6 → 1`** (`-83.3%`)
     - **`street-gap`:** **`33 → 23`** (`-10`, **`0` remaining `cls 0/1` highway gaps** across all 117 km!)
     - **`street-under-land`:** **`43 → 32`** (`-11`, HHP Riverbank `1,666 m² / 1,282 m² / 977 m² / 821 m²` eliminated)
     - **`street-too-steep`:** **`104 → 83`** (`-21`, Bear Mountain cliff roll & Riverbank `68%` HHP hump eliminated)
     - `0` `thing-in-train`, `0` `land-over-rail`, `0` `street-in-water`, `0` `house-in-water`, `0` `house-on-street`.
   - **Highway `cls <= 1` windows (`verifyPass1.mjs`):**
     - `I-84 (21.97 ± 0.5 km)`: `5 → 0 hits (CLEAN)`
     - `I-287 Tappan Zee (78.19–79.25 km)`: `8 (2 high-sev) → 2 (0 high-sev)`
     - `GWB (104.05 ± 0.5 km)`: `11 → 5`
     - `W 158th HHP (105.49 ± 0.5 km)`: `7 → 4 (0 high-sev)`
     - `Bannerman Castle (28.9 ± 1 km)`: `1 high-sev → 0 (CLEAN)`
     - `North River / Riverbank (107.1 ± 1 km)`: `24 (2 high-sev) → 20 (0 high-sev)`
4. **Visual verification (WebGPU `1280×800`, 0 errors):**
   - Verified 12 Before→After exterior 4-quadrant close-ups (`Poughkeepsie`, `I-84`, `Bear Mtn`, `Bear Mtn close-up`, `Peekskill`, `Croton`, `I-287`, `Spuyten/Dyckman`, `GWB`, `W 158th`, `Riverbank`, `Riverbank South`) AND 9 moving `INTERIOR` / seated `WINDOW` progression frames (`177–193 km/h`) through `I-84`, `I-287`, `W 158th HHP`, and `Riverbank HHP`.

## Bear Mountain Bridge East Approach Real-World Rework (`km 45.79`)
Full real-world rework of **Bear Mountain Bridge East Approach (US-6 / US-202 / NY-9D at Anthony's Nose, `41.3199, -73.9796`)** against USGS 3DEP 1 m LiDAR, OSM, and NYSBA bridge geometry:
- **Real 1 m USGS 3DEP `openGround` (`45.2–46.4 km`, `5 m` step, lazy `ground.ts` 9.1 KB):** Replaced the inverted procedural tunnel dome (`legScape.ts` had suppressed `scape` within `±60 m` of Anthony's Nose tunnel `45741–45847`, creating a fake `53 m` ridge over the tunnel and a `39 m` bowl under the intersection plus a `49 m` grassy bluff into the Hudson River) with real 1 m bare-earth relief — restoring the dead-flat `~58.4 m` blasted granite plateau (`±0.5 m`), true Hudson shoreline at `lat = +36 m`, and smooth Goat Trail rock bench.
- **Systemic road/interchange & portal fixes (`legRoads.ts`, `highwayFurniture.ts`, `WorldSpline.ts`, `WorldStreamer.ts`, `WorldStructures.ts`):**
  - Capped hillside highway embankment uplift to `<= 1.8 m` above centerline and fixed midpoint ridge bump double-accumulation (`+=` → per-vertex max) so sheer rock-cut shelves never float into the air.
  - Generalized `isInsideOtherHighway()` + `isSharedBridgeEdge()` across all `cls <= 5` joining/merging roads, skipped `upExcess` on pinned land-abutment endpoints so `R#361`→`R#366` meets flush, used girder-only deck edges for US ramp bridges, and raised non-interstate at-grade guardrail drop threshold to `0.80 m` so flat Y-intersection grass islands stay free of stray guardrail stubs.
  - Added flared stone masonry portal wing walls (`WorldStructures.ts`, `>= 4.3 m` clear of both tracks) and tightened `openPortal` / `tunnelBoreRoofClose` alignment (`WorldStreamer.ts` / `WorldSpline.ts`) to seal Ring-0 tunnel portal side gaps cleanly from seated `WINDOW` view.
- **Sculpted 1924 Bear Mountain Bridge Leg landmark (`bear-mountain-bridge.glb`, 51.4 KB raw / 9.2 KB gz, strictly lazy Leg asset) + `excludePiers`:** Built in Blender Python (`hudson_landmarks.py`) with the iconic 107 m X-braced dark steel east suspension tower on shore plinths, Warren-truss stiffening span, sloped east approach steel girders + masonry cliff pier, catenary main cables + suspenders, and rock-cut backstay cable anchorages tucked cleanly beneath the approach roadway.
- **Verification:** `verifyPass1.mjs --leg poughkeepsie-penn --strict` exit 0 (`global suspects 271 → 257`, `0` `thing-in-train`, `0` `land-over-rail`), `typecheck` PASS, `test:ci` PASS, `lineRoads.test.ts` 55/55 PASS, `check:budgets` PASS, `docs:check` PASS, and 7 WebGPU screenshots (`/tmp/bearmtn-us9-shots/`, `1280×800`, `0` errors: same-angle, tight road-level close-up, bird's-eye top-down aerial, rail-side looking up, wide cliff overview, and moving seated `WINDOW` `t0 → t1`).
