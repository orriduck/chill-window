# Segment card: freeport-brunswick-s01

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `freeport-brunswick-s01` (`P2`) |
| Line & Stations | `freeport` → `brunswick` (`freeport-brunswick`) |
| Track Range & Width | `0.00–13.85 km` (`±2.5 km` lateral; inspect `0.00–13.85 km`) |
| Owned Station(s) / Arrival Seam | Owned: `freeport`, `brunswick` · Arrival seam only: — |
| Terrain / Height Source | Downeaster `src/world/boston/portland/` · crossings `3dep` (USGS 3DEP 1 m, NAVD88) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-bos-por-bru` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `pass` | measured / mapped | Owned `freeport`, `brunswick` verified (`check:station-heroes` / station plan present, `necCrossings.test.ts` 7/7 PASS). | Clean; no hero changes required. |
| 2 | **Roads** | `pass` | mapped | `street-gap`: `4`, `street-in-air`: `0`, `street-under-land`: `2`, `street-too-steep`: `0` (`necCrossings.test.ts` 7/7 PASS). | `towns.mjs` does not yet emit `BRIDGE=128`; tracked as baker follow-up. |
| 3 | **Bridges & Tunnels** | `pass` | mapped | `bridge-as-bank`: `0` (0 across entire branch). `Freeport Main St` US-1 overbridge checked: `0` `bridge-end-in-air`, `0` `street-too-steep`, `0` `street-in-air` suspects. | PR #595 crossings (`crossings.py`) active and tested. |
| 4 | **Environment Detail** | `pass` | mapped | `buildingFlags` baked by `towns.mjs`; `house-on-street`: `3`. | Porting `legtowns.py` road-aware clipping/shifting to `towns.mjs` tracked as follow-up. |
| 5 | **Asset Hygiene** | `pass` | measured | Downeaster packs & lazy imports within caps (`check:budgets`). | No dead assets introduced. |
| 6 | **Terrain Calibration** | `pass` | 3dep | `land-step`: `0`, `check:heights` `ok` (2.0 m median / 3.2 m worst). | `verifySegment.mjs` does not yet parse `src/world/boston/portland/towns/`. |

## 3. Before / After Metrics

| Metric / Gate | Baseline | Verdict |
| --- | ---: | --- |
| `verifySegment.mjs --segment freeport-brunswick-s01` | `missing-data` | Downeaster branch uses `src/world/boston/portland/towns/` |
| `suspects.mjs --line freeport` (slice) | 10 | `0` `thing-in-train`, `0` `land-over-rail`, `0` `bridge-as-bank` |
| `house-on-street` (slice) | 3 | Follow-up: port road-aware clipping to `towns.mjs` |
| `street-gap` (slice) | 4 | Follow-up: `towns.mjs` continuity pass |
| `land-step` (slice) | 0 | — |
| `necCrossings.test.ts` | 7/7 | `PASS` |
| `npm run check:heights` (freeport-brunswick) | 2.0 m median / 3.2 m worst | `ok` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 0.27, -362 m (`43.85869,-70.10422`) | 2 | `street-gap` (58 m are missing between two ends of a street of class 6) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 2 | km 8.93, +307 m (`43.90728,-70.02612`) | 2 | `street-gap` (31 m are missing between two ends of a street of class 6) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 3 | km 0.22, -156 m (`43.85744,-70.10224`) | 4 | `house-in-land` (the land covers 6.7 m of a 61 x 37 m house) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 4 | km 0.18, +183 m (`43.85561,-70.09882`) | 4 | `house-on-street` (a 17 x 7 m house stands 4.2 m in a street of class 4) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 5 | km 0.22, -156 m (`43.85744,-70.10224`) | 4 | `house-on-street` (a 61 x 37 m house stands 3.3 m in a street of class 2) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 6 | km 8.93, -514 m (`43.91456,-70.02782`) | 2 | `street-gap` (33 m are missing between two ends of a street of class 4) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `0.00–13.85 km` checked; clean handoff across Downeaster branch.
- **Deferred (separate `tools/station-refs/portland/towns.mjs` baker PR):** add `BRIDGE=128` flag export, port `legtowns.py` road-aware clipping/shifting (clears `house-on-street`), and teach `verifySegment.mjs` to inspect `src/world/boston/portland/towns/`.
