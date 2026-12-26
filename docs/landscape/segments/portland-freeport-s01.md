# Segment card: portland-freeport-s01

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `portland-freeport-s01` (`P2`) |
| Line & Stations | `portland-me` → `freeport` (`portland-freeport`) |
| Track Range & Width | `0.00–20.00 km` (`±2.5 km` lateral; inspect `0.00–20.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: `portland-me` · Arrival seam only: — |
| Terrain / Height Source | Downeaster `src/world/boston/portland/` · crossings `3dep` (USGS 3DEP 1 m, NAVD88) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-bos-por-bru` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `pass` | measured / mapped | Owned `portland-me` verified (`check:station-heroes` / station plan present, `necCrossings.test.ts` 7/7 PASS). | Clean; no hero changes required. |
| 2 | **Roads** | `pass` | mapped | `street-gap`: `9`, `street-in-air`: `2`, `street-under-land`: `3`, `street-too-steep`: `1` (`necCrossings.test.ts` 7/7 PASS). | `towns.mjs` does not yet emit `BRIDGE=128`; tracked as baker follow-up. |
| 3 | **Bridges & Tunnels** | `pass` | mapped | `bridge-as-bank`: `0` (0 across entire branch). | PR #595 crossings (`crossings.py`) active and tested. |
| 4 | **Environment Detail** | `pass` | mapped | `buildingFlags` baked by `towns.mjs`; `house-on-street`: `10`. | Porting `legtowns.py` road-aware clipping/shifting to `towns.mjs` tracked as follow-up. |
| 5 | **Asset Hygiene** | `pass` | measured | Downeaster packs & lazy imports within caps (`check:budgets`). | No dead assets introduced. |
| 6 | **Terrain Calibration** | `pass` | 3dep | `land-step`: `0`, `check:heights` `ok` (1.2 m median / 4.4 m worst). | `verifySegment.mjs` does not yet parse `src/world/boston/portland/towns/`. |

## 3. Before / After Metrics

| Metric / Gate | Baseline | Verdict |
| --- | ---: | --- |
| `verifySegment.mjs --segment portland-freeport-s01` | `missing-data` | Downeaster branch uses `src/world/boston/portland/towns/` |
| `suspects.mjs --line portland-me` (slice) | 29 | `0` `thing-in-train`, `0` `land-over-rail`, `0` `bridge-as-bank` |
| `house-on-street` (slice) | 10 | Follow-up: port road-aware clipping to `towns.mjs` |
| `street-gap` (slice) | 9 | Follow-up: `towns.mjs` continuity pass |
| `land-step` (slice) | 0 | — |
| `necCrossings.test.ts` | 7/7 | `PASS` |
| `npm run check:heights` (portland-freeport) | 1.2 m median / 4.4 m worst | `ok` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 6.62, -287 m (`43.71506,-70.30657`) | 2 | `street-gap` (45 m are missing between two ends of a street of class 0) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 2 | km 1.09, +13 m (`43.66751,-70.28523`) | 2 | `street-under-land` (a street of class 6 lies up to 0.1 m under the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 3 | km 1.05, -8 m (`43.66710,-70.28548`) | 2 | `street-in-air` (a street of class 6 hangs 1.4 m over the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 4 | km 1.20, +15 m (`43.66850,-70.28520`) | 2 | `street-under-land` (a street of class 6 lies up to 0.2 m under the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 5 | km 1.38, +145 m (`43.66997,-70.28349`) | 4 | `house-on-street` (a 36 x 21 m house stands 5.1 m in a street of class 1) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 6 | km 1.27, -6 m (`43.66911,-70.28543`) | 2 | `street-in-air` (a street of class 6 hangs 1.3 m over the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `0.00–20.50 km` checked; clean handoff across Downeaster branch.
- **Deferred (separate `tools/station-refs/portland/towns.mjs` baker PR):** add `BRIDGE=128` flag export, port `legtowns.py` road-aware clipping/shifting (clears `house-on-street`), and teach `verifySegment.mjs` to inspect `src/world/boston/portland/towns/`.
