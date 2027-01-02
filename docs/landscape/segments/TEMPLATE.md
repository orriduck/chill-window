# Segment card: <segment-id>

Copy this file to `docs/landscape/segments/<segment-id>.md` (use the exact ID from `node tools/station-refs/planSegments.mjs`).
Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Mark every value **measured**, **mapped**, or **estimated**. Save all Before/After screenshots strictly under `/tmp/<task>/` (never `brain/` or git), always wait for `kit.reveal >= 0.99`, and summarize results here.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `<lineId>-s<NN>` (`P1` / `P2`; EU is separate-owner track, never edited by US workers) |
| Line & Stations | `<fromStation>` → `<toStation>` (`<lineId>`) |
| Track Range & Width | `<startKm>–<endKm> km` (`±2.5 km` lateral; inspect `<inspectFromKm>–<inspectToKm> km`) |
| Owned Station(s) / Arrival Seam | Owned: `<stationId or —>` · Arrival seam only: `<stationId or —>` |
| Terrain / Height Source | `<3dep / swissalti3d / terrarium / estimated-dem>` (datum: `<NAVD88 / LN02 / ...>`) |
| Worker / Branch / PR | `<worker>` · `<branch>` · `#<pr>` |
| Role Handoff (`Finder+Ref / Fixer / Verifier`) | `Finder`: `<who>` · `Ref`: `<sources>` · `Fixer`: `<who>` · `Verifier`: `<who>` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / PR / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station (if present)** — hero GLB, **Blender material keys matched in `StationBuilder.ts`** (no Play-Doh plastic), canopies/platforms, photo-backed `station-signage` & PID, zero clipping, tri-light (`13:00`/`18:36`/`21:18`) at `kit.reveal >= 0.99` | `pass` / `fixed` / `n/a` | measured / mapped / estimated | | |
| 2 | **Roads** — **PR #664 3 hard rules** (ref-first satellite/photo check before editing; bird's-eye + tight road-level close-up + moving `INTERIOR`/`WINDOW`; NO "better than before" PASS), OSM `lanes`/`width`/`surface`, split carriageways, outer-curb signals, dynamic `overbridgeRampM()` + retaining walls, ramp lateral twist clamp, multi-width ridge clearance, OSM `highwayFurniture` (`overCrossingSegs` suppressed, no guessed signs), zero dead-end roads at rail | `pass` / `fixed` | | | |
| 3 | **Bridges & Tunnels** — first-pass `BRIDGE=128`, honest `openLine.mjs` `road.bridge` + `EDGE_CONCRETE_CODE`, clearances, pier/abutment seating, watertight tunnel portals (no floating domino voussoirs), zero sky/light leaks (`13:00`/`18:36`/`21:18`) | `pass` / `fixed` | | | |
| 4 | **Environment Detail** — real OSM building tags/roofs/materials, curb/lot aprons, forest/water shoreline, `ShoreDressing` `9.5 m` rail clearance, `farBlocked()` water guard, sin-free IGN dither, seated `WINDOW` shadows/night spill & zero mid-view pop-ins | `pass` / `fixed` | | | |
| 5 | **Asset Hygiene** — Leg-class Meshopt landmark GLBs, dead assets removed, KTX2 & caps (`JS <= 550 KB gz`, `Shared <= 12 MB` target / `20 MB` CI cap, `Leg <= 120 MB`, `Pack <= 8/3 MB`, lazy `profile`/`bends`), `StationKitRoad <= 15/16` slots, iOS JSC stack `<= 35`, lazy SSR globals, KTX2 queue drain | `pass` / `fixed` | | | |
| 6 | **Terrain Calibration** — 1 m LiDAR / 3DEP bare-earth (else DEM marked **estimated**), Terrarium/3DEP void & row-ringing scrub (`voidCells === 0`), zero cliff spikes, `check:heights` ok | `pass` / `fixed` | | | |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| Non-GPU slice check (`verifySegment.mjs --segment <id>`) | | | `ok` (0 defects) |
| Full-leg gate (`runLeg.mjs <west>-<east> --base origin/main`) | | | exit `0` (`0` current P0/P1, `0` unresolved `needs-review`, `0` worsened; `fresh` / `worsened` / `gone` listed) |
| `thing-in-train` / `land-over-rail` | | | must be `0 / 0` |
| `npm run check:heights` | | | `ok` |
| `corridorCheck.mjs --levels` (if LiDAR) | | | `n/a` or `0 steps / 0 low` |
| `npm run check:budgets` (JS gz / Shared / Leg / Pack) | | | within caps |
| `verify:route-stability` (p95 ms / hitches > 50 ms, machine) | | | 60 fps held |
| Tri-light + dual-angle + seated `WINDOW` gate (`/tmp/<task>/`, `13:00`/`18:36`/`21:18`, `kit.reveal >= 0.99`) | | | 0 errors; ref-first checked, bird's-eye + close-up + moving `INTERIOR`/`WINDOW`, **no "better than before" PASS** |
| Departure 2-min + Arrival 2-min video/frame gate (`WINDOW` + elevated overview; `suspects.mjs` entries inventoried) | | | all P0/P1 visible defects fixed before merge |
| Station pack bearing sanity check (`travelBearingDeg` vs actual leg departure heading) | | | `pass` / `n/a` (never chord dot-product alone) |

## 4. Suspicious Places

List the worst inspector rows in `[inspectFromKm, inspectToKm]` plus eye-found issues from zoomed-in `/tmp/` close-ups. Verdicts: `fixed`, `right as drawn`, `wrong map data`, `follow-up`.

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |

## 5. Follow-Ups & Boundary Handoff

- **Boundary notes for adjacent segments (`s<N-1>` / `s<N+1>`):**
- **Deferred follow-ups (cross-leg engine or missing external data only):**
