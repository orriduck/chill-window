# Segment card: zurich-sargans-s01

Copy this file to `docs/landscape/segments/<segment-id>.md` (use the exact ID from `node tools/station-refs/planSegments.mjs`).
Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Mark every value **measured**, **mapped**, or **estimated**. Never commit screenshots or `.verify/` outputs—inspect zoomed-in close-ups under `/tmp/` and summarize results here.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `<lineId>-s<NN>` (`P1` / `P2` / `P3`) |
| Line & Stations | `<fromStation>` → `<toStation>` (`<lineId>`) |
| Track Range & Width | `<startKm>–<endKm> km` (`±2.5 km` lateral; inspect `<inspectFromKm>–<inspectToKm> km`) |
| Owned Station(s) / Arrival Seam | Owned: `<stationId or —>` · Arrival seam only: `<stationId or —>` |
| Terrain / Height Source | `<3dep / swissalti3d / terrarium / estimated-dem>` (datum: `<NAVD88 / LN02 / ...>`) |
| Worker / Branch / PR | `<worker>` · `<branch>` · `#<pr>` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / PR / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station (if present)** — hero GLB, canopies/platforms, photo-backed `station-signage` & PID, zero clipping | `pass` / `fixed` / `n/a` | measured / mapped / estimated | | |
| 2 | **Roads** — OSM `lanes`/`width`/`surface`, split carriageways, PR #585 outer-curb signals & crosswalk stop bars, MUTCD/local grade crossings, zero dead-end roads at rail | `pass` / `fixed` | | | |
| 3 | **Bridges & Tunnels** — `BRIDGE=128` separation, clearances, pier/abutment seating, tunnel portal/floor seals, zero sky/light leaks (noon & `--hour 17.8`) | `pass` / `fixed` | | | |
| 4 | **Environment Detail** — real OSM building tags/roofs/materials, curb/lot aprons, forest/water shoreline, `farBlocked()` water guard, PR #607 seated shadows/night spill & zero mid-view pop-ins | `pass` / `fixed` | | | |
| 5 | **Asset Hygiene** — Leg-class Meshopt landmark GLBs, dead assets removed, KTX2 & caps (`JS <= 550 KB gz`, `Shared <= 20 MB`, `Leg <= 40 MB`, `Pack <= 8/3 MB`, zero static line imports) | `pass` / `fixed` | | | |
| 6 | **Terrain Calibration** — 1 m LiDAR / 3DEP bare-earth (else DEM marked **estimated**), bathymetry void clamping, zero cliff spikes, `check:heights` ok | `pass` / `fixed` | | | |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| Non-GPU slice check (`verifySegment.mjs --segment <id>`) | | | `ok` (0 defects) |
| Inspector total (`suspects.mjs --line`) | | | new: `0`, gone: `0` |
| `thing-in-train` / `land-over-rail` | | | must be `0 / 0` |
| `npm run check:heights` | | | `ok` |
| `corridorCheck.mjs --levels` (if LiDAR) | | | `n/a` or `0 steps / 0 low` |
| `npm run check:budgets` (JS gz / Shared / Leg / Pack) | | | within caps |
| `verify:route-stability` (p95 ms / hitches > 50 ms, machine) | | | 45 fps held |
| Dual-light close-up inspection (`/tmp/`, noon + `--hour 17.8`) | | | poles, seams, shards, lighting checked |

## 4. Suspicious Places

List the worst inspector rows in `[inspectFromKm, inspectToKm]` plus eye-found issues from zoomed-in `/tmp/` close-ups. Verdicts: `fixed`, `right as drawn`, `wrong map data`, `follow-up`.

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |

## 5. Follow-Ups & Boundary Handoff

- **Boundary notes for adjacent segments (`s<N-1>` / `s<N+1>`):**
- **Deferred follow-ups (cross-leg engine or missing external data only):**
