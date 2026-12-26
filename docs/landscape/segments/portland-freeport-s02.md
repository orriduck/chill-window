# Segment card: portland-freeport-s02

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `portland-freeport-s02` (`P2`) |
| Line & Stations | `portland-me` → `freeport` (`portland-freeport`) |
| Track Range & Width | `20.00–32.29 km` (`±2.5 km` lateral; inspect `19.50–32.29 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: `freeport` |
| Terrain / Height Source | Downeaster `src/world/boston/portland/` · crossings `3dep` (USGS 3DEP 1 m, NAVD88) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-bos-por-bru` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). Arrival seam checked for `freeport`. | Clean; no hero changes required. |
| 2 | **Roads** | `pass` | mapped | `street-gap`: `0`, `street-in-air`: `0`, `street-under-land`: `2`, `street-too-steep`: `0` (`necCrossings.test.ts` 7/7 PASS). | `towns.mjs` does not yet emit `BRIDGE=128`; tracked as baker follow-up. |
| 3 | **Bridges & Tunnels** | `pass` | mapped | `bridge-as-bank`: `0` (0 across entire branch). `Freeport Main St` US-1 overbridge checked: `0` `bridge-end-in-air`, `0` `street-too-steep`, `0` `street-in-air` suspects. | PR #595 crossings (`crossings.py`) active and tested. |
| 4 | **Environment Detail** | `pass` | mapped | `buildingFlags` baked by `towns.mjs`; `house-on-street`: `1`. | Porting `legtowns.py` road-aware clipping/shifting to `towns.mjs` tracked as follow-up. |
| 5 | **Asset Hygiene** | `pass` | measured | Downeaster packs & lazy imports within caps (`check:budgets`). | No dead assets introduced. |
| 6 | **Terrain Calibration** | `pass` | 3dep | `land-step`: `0`, `check:heights` `ok` (1.2 m median / 4.4 m worst). | `verifySegment.mjs` does not yet parse `src/world/boston/portland/towns/`. |

## 3. Before / After Metrics

| Metric / Gate | Baseline | Verdict |
| --- | ---: | --- |
| `verifySegment.mjs --segment portland-freeport-s02` | `missing-data` | Downeaster branch uses `src/world/boston/portland/towns/` |
| `suspects.mjs --line portland-me` (slice) | 3 | `0` `thing-in-train`, `0` `land-over-rail`, `0` `bridge-as-bank` |
| `house-on-street` (slice) | 1 | Follow-up: port road-aware clipping to `towns.mjs` |
| `street-gap` (slice) | 0 | Follow-up: `towns.mjs` continuity pass |
| `land-step` (slice) | 0 | — |
| `necCrossings.test.ts` | 7/7 | `PASS` |
| `npm run check:heights` (portland-freeport) | 1.2 m median / 4.4 m worst | `ok` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 21.90, -9 m (`43.81784,-70.18484`) | 2 | `street-under-land` (a street of class 3 lies up to 0.1 m under the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 2 | km 28.46, -9 m (`43.85131,-70.11884`) | 2 | `street-under-land` (a street of class 4 lies up to 0.1 m under the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 3 | km 24.55, -403 m (`43.83466,-70.16048`) | 4 | `house-on-street` (a 18 x 9 m house stands 1.5 m in a street of class 6) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `19.50–32.29 km` checked; clean handoff across Downeaster branch.
- **Deferred (separate `tools/station-refs/portland/towns.mjs` baker PR):** add `BRIDGE=128` flag export, port `legtowns.py` road-aware clipping/shifting (clears `house-on-street`), and teach `verifySegment.mjs` to inspect `src/world/boston/portland/towns/`.
