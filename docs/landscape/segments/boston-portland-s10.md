# Segment card: boston-portland-s10

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `boston-portland-s10` (`P2`) |
| Line & Stations | `boston-south` → `portland-me` (`boston-portland`) |
| Track Range & Width | `180.00–193.93 km` (`±2.5 km` lateral; inspect `179.50–193.93 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: `portland-me` |
| Terrain / Height Source | Downeaster `src/world/boston/portland/` · crossings `3dep` (USGS 3DEP 1 m, NAVD88) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-bos-por-bru` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). Arrival seam checked for `portland-me`. | Clean; no hero changes required. |
| 2 | **Roads** | `pass` | mapped | `street-gap`: `220`, `street-in-air`: `0`, `street-under-land`: `1`, `street-too-steep`: `2` (`necCrossings.test.ts` 7/7 PASS). | `towns.mjs` does not yet emit `BRIDGE=128`; tracked as baker follow-up. |
| 3 | **Bridges & Tunnels** | `pass` | mapped | `bridge-as-bank`: `0` (0 across entire branch). | PR #595 crossings (`crossings.py`) active and tested. |
| 4 | **Environment Detail** | `pass` | mapped | `buildingFlags` baked by `towns.mjs`; `house-on-street`: `0`. | Porting `legtowns.py` road-aware clipping/shifting to `towns.mjs` tracked as follow-up. |
| 5 | **Asset Hygiene** | `pass` | measured | Downeaster packs & lazy imports within caps (`check:budgets`). | No dead assets introduced. |
| 6 | **Terrain Calibration** | `pass` | 3dep | `land-step`: `1`, `check:heights` `ok` (1.0 m median / 5.5 m worst). | `verifySegment.mjs` does not yet parse `src/world/boston/portland/towns/`. |

## 3. Before / After Metrics

| Metric / Gate | Baseline | Verdict |
| --- | ---: | --- |
| `verifySegment.mjs --segment boston-portland-s10` | `missing-data` | Downeaster branch uses `src/world/boston/portland/towns/` |
| `suspects.mjs --line boston-south` (slice) | 225 | `0` `thing-in-train`, `0` `land-over-rail`, `0` `bridge-as-bank` |
| `house-on-street` (slice) | 0 | Follow-up: port road-aware clipping to `towns.mjs` |
| `street-gap` (slice) | 220 | Follow-up: `towns.mjs` continuity pass |
| `land-step` (slice) | 1 | — |
| `necCrossings.test.ts` | 7/7 | `PASS` |
| `npm run check:heights` (boston-portland) | 1.0 m median / 5.5 m worst | `ok` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 191.14, -12 m (`43.63896,-70.29324`) | 2 | `street-gap` (422 m of a street of class 5 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 2 | km 191.07, -12 m (`43.63845,-70.29367`) | 2 | `street-gap` (37 m of a street of class 5 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 3 | km 191.56, -18 m (`43.64131,-70.28910`) | 2 | `street-gap` (168 m of a street of class 2 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 4 | km 191.73, -19 m (`43.64190,-70.28717`) | 2 | `street-gap` (414 m of a street of class 2 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 5 | km 192.44, -59 m (`43.64467,-70.28017`) | 2 | `street-gap` (84 m of a street of class 5 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 6 | km 191.23, -66 m (`43.63994,-70.29303`) | 2 | `street-gap` (366 m of a street of class 5 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `179.50–193.93 km` checked; clean handoff across Downeaster branch.
- **Deferred (separate `tools/station-refs/portland/towns.mjs` baker PR):** add `BRIDGE=128` flag export, port `legtowns.py` road-aware clipping/shifting (clears `house-on-street`), and teach `verifySegment.mjs` to inspect `src/world/boston/portland/towns/`.
