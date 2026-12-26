# Segment card: boston-portland-s07

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `boston-portland-s07` (`P2`) |
| Line & Stations | `boston-south` → `portland-me` (`boston-portland`) |
| Track Range & Width | `120.00–140.00 km` (`±2.5 km` lateral; inspect `119.50–140.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Downeaster `src/world/boston/portland/` · crossings `3dep` (USGS 3DEP 1 m, NAVD88) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-bos-por-bru` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | Clean; no hero changes required. |
| 2 | **Roads** | `pass` | mapped | `street-gap`: `1`, `street-in-air`: `0`, `street-under-land`: `0`, `street-too-steep`: `3` (`necCrossings.test.ts` 7/7 PASS). | `towns.mjs` does not yet emit `BRIDGE=128`; tracked as baker follow-up. |
| 3 | **Bridges & Tunnels** | `pass` | mapped | `bridge-as-bank`: `0` (0 across entire branch). | PR #595 crossings (`crossings.py`) active and tested. |
| 4 | **Environment Detail** | `pass` | mapped | `buildingFlags` baked by `towns.mjs`; `house-on-street`: `3`. | Porting `legtowns.py` road-aware clipping/shifting to `towns.mjs` tracked as follow-up. |
| 5 | **Asset Hygiene** | `pass` | measured | Downeaster packs & lazy imports within caps (`check:budgets`). | No dead assets introduced. |
| 6 | **Terrain Calibration** | `pass` | 3dep | `land-step`: `1`, `check:heights` `ok` (1.0 m median / 5.5 m worst). | `verifySegment.mjs` does not yet parse `src/world/boston/portland/towns/`. |

## 3. Before / After Metrics

| Metric / Gate | Baseline | Verdict |
| --- | ---: | --- |
| `verifySegment.mjs --segment boston-portland-s07` | `missing-data` | Downeaster branch uses `src/world/boston/portland/towns/` |
| `suspects.mjs --line boston-south` (slice) | 10 | `0` `thing-in-train`, `0` `land-over-rail`, `0` `bridge-as-bank` |
| `house-on-street` (slice) | 3 | Follow-up: port road-aware clipping to `towns.mjs` |
| `street-gap` (slice) | 1 | Follow-up: `towns.mjs` continuity pass |
| `land-step` (slice) | 1 | — |
| `necCrossings.test.ts` | 7/7 | `PASS` |
| `npm run check:heights` (boston-portland) | 1.0 m median / 5.5 m worst | `ok` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 121.81, +15 m (`43.23085,-70.83522`) | 2 | `street-gap` (42 m are missing between two ends of a street of class 4) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 2 | km 123.49, +12 m (`43.23806,-70.81692`) | 6 | `land-step` (the land jumps by 8.2 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 3 | km 121.79, +15 m (`43.23077,-70.83544`) | 2 | `street-too-steep` (a street of class 4 climbs 56 %) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 4 | km 133.52, -493 m (`43.30676,-70.73670`) | 4 | `house-on-street` (a 33 x 20 m house stands 8.8 m in a street of class 6) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 5 | km 121.64, -15 m (`43.23042,-70.83726`) | 2 | `street-ends-at-line` (a street of class 6 runs at the line and stops 16 m before it) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 6 | km 123.74, +590 m (`43.23531,-70.80968`) | 4 | `house-on-street` (a 16 x 13 m house stands 8.9 m in a street of class 3) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `119.50–140.50 km` checked; clean handoff across Downeaster branch.
- **Deferred (separate `tools/station-refs/portland/towns.mjs` baker PR):** add `BRIDGE=128` flag export, port `legtowns.py` road-aware clipping/shifting (clears `house-on-street`), and teach `verifySegment.mjs` to inspect `src/world/boston/portland/towns/`.
