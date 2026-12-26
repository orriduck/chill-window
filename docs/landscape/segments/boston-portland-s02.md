# Segment card: boston-portland-s02

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `boston-portland-s02` (`P2`) |
| Line & Stations | `boston-south` → `portland-me` (`boston-portland`) |
| Track Range & Width | `20.00–40.00 km` (`±2.5 km` lateral; inspect `19.50–40.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Downeaster `src/world/boston/portland/` · crossings `3dep` (USGS 3DEP 1 m, NAVD88) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-bos-por-bru` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | Clean; no hero changes required. |
| 2 | **Roads** | `pass` | mapped | `street-gap`: `4`, `street-in-air`: `1`, `street-under-land`: `4`, `street-too-steep`: `11` (`necCrossings.test.ts` 7/7 PASS). | `towns.mjs` does not yet emit `BRIDGE=128`; tracked as baker follow-up. |
| 3 | **Bridges & Tunnels** | `pass` | mapped | `bridge-as-bank`: `0` (0 across entire branch). | PR #595 crossings (`crossings.py`) active and tested. |
| 4 | **Environment Detail** | `pass` | mapped | `buildingFlags` baked by `towns.mjs`; `house-on-street`: `17`. | Porting `legtowns.py` road-aware clipping/shifting to `towns.mjs` tracked as follow-up. |
| 5 | **Asset Hygiene** | `pass` | measured | Downeaster packs & lazy imports within caps (`check:budgets`). | No dead assets introduced. |
| 6 | **Terrain Calibration** | `pass` | 3dep | `land-step`: `0`, `check:heights` `ok` (1.0 m median / 5.5 m worst). | `verifySegment.mjs` does not yet parse `src/world/boston/portland/towns/`. |

## 3. Before / After Metrics

| Metric / Gate | Baseline | Verdict |
| --- | ---: | --- |
| `verifySegment.mjs --segment boston-portland-s02` | `missing-data` | Downeaster branch uses `src/world/boston/portland/towns/` |
| `suspects.mjs --line boston-south` (slice) | 54 | `0` `thing-in-train`, `0` `land-over-rail`, `0` `bridge-as-bank` |
| `house-on-street` (slice) | 17 | Follow-up: port road-aware clipping to `towns.mjs` |
| `street-gap` (slice) | 4 | Follow-up: `towns.mjs` continuity pass |
| `land-step` (slice) | 0 | — |
| `necCrossings.test.ts` | 7/7 | `PASS` |
| `npm run check:heights` (boston-portland) | 1.0 m median / 5.5 m worst | `ok` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 23.27, +15 m (`42.48980,-71.06929`) | 3 | `bridge-end-in-air` (a bridge of class 6 over the line ends 4.3 m over the land behind it) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 2 | km 20.63, -15 m (`42.46687,-71.06942`) | 2 | `street-under-land` (a street of class 6 lies up to 0.1 m under the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 3 | km 20.66, +132 m (`42.46677,-71.06760`) | 2 | `street-gap` (44 m are missing between two ends of a street of class 6) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 4 | km 31.34, -18 m (`42.54079,-71.13480`) | 2 | `street-too-steep` (a street of class 5 climbs 65 %) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 5 | km 25.90, -12 m (`42.51016,-71.08391`) | 2 | `street-cut-by-line` (a street of class 6 stops at the line and goes on 29 m away on the other side) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 6 | km 29.82, +11 m (`42.53051,-71.12266`) | 2 | `street-in-air` (a street of class 3 hangs 1.8 m over the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `19.50–40.50 km` checked; clean handoff across Downeaster branch.
- **Deferred (separate `tools/station-refs/portland/towns.mjs` baker PR):** add `BRIDGE=128` flag export, port `legtowns.py` road-aware clipping/shifting (clears `house-on-street`), and teach `verifySegment.mjs` to inspect `src/world/boston/portland/towns/`.
