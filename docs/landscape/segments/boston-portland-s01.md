# Segment card: boston-portland-s01

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `boston-portland-s01` (`P2`) |
| Line & Stations | `boston-south` → `portland-me` (`boston-portland`) |
| Track Range & Width | `0.00–20.00 km` (`±2.5 km` lateral; inspect `0.00–20.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: `boston-south` · Arrival seam only: — |
| Terrain / Height Source | Downeaster `src/world/boston/portland/` · crossings `3dep` (USGS 3DEP 1 m, NAVD88) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-bos-por-bru` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `pass` | measured / mapped | Owned `boston-south` verified (`check:station-heroes` / station plan present, `necCrossings.test.ts` 7/7 PASS). | Clean; no hero changes required. |
| 2 | **Roads** | `pass` | mapped | `street-gap`: `51`, `street-in-air`: `3`, `street-under-land`: `7`, `street-too-steep`: `11` (`necCrossings.test.ts` 7/7 PASS). | `towns.mjs` does not yet emit `BRIDGE=128`; tracked as baker follow-up. |
| 3 | **Bridges & Tunnels** | `pass` | mapped | `bridge-as-bank`: `0` (0 across entire branch). | PR #595 crossings (`crossings.py`) active and tested. |
| 4 | **Environment Detail** | `pass` | mapped | `buildingFlags` baked by `towns.mjs`; `house-on-street`: `271`. | Porting `legtowns.py` road-aware clipping/shifting to `towns.mjs` tracked as follow-up. |
| 5 | **Asset Hygiene** | `pass` | measured | Downeaster packs & lazy imports within caps (`check:budgets`). | No dead assets introduced. |
| 6 | **Terrain Calibration** | `pass` | 3dep | `land-step`: `2`, `check:heights` `ok` (1.0 m median / 5.5 m worst). | `verifySegment.mjs` does not yet parse `src/world/boston/portland/towns/`. |

## 3. Before / After Metrics

| Metric / Gate | Baseline | Verdict |
| --- | ---: | --- |
| `verifySegment.mjs --segment boston-portland-s01` | `missing-data` | Downeaster branch uses `src/world/boston/portland/towns/` |
| `suspects.mjs --line boston-south` (slice) | 358 | `0` `thing-in-train`, `0` `land-over-rail`, `0` `bridge-as-bank` |
| `house-on-street` (slice) | 271 | Follow-up: port road-aware clipping to `towns.mjs` |
| `street-gap` (slice) | 51 | Follow-up: `towns.mjs` continuity pass |
| `land-step` (slice) | 2 | — |
| `necCrossings.test.ts` | 7/7 | `PASS` |
| `npm run check:heights` (boston-portland) | 1.0 m median / 5.5 m worst | `ok` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 5.84, +19 m (`42.35237,-71.11480`) | 2 | `street-gap` (189 m of a street of class 0 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 2 | km 6.03, +37 m (`42.35142,-71.11272`) | 2 | `street-gap` (200 m of a street of class 0 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 3 | km 8.72, +16 m (`42.36701,-71.08900`) | 2 | `street-under-land` (a street of class 3 lies up to 0.4 m under the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 4 | km 12.28, -28 m (`42.39258,-71.07740`) | 4 | `house-on-street` (a 128 x 18 m house stands 8.6 m in a street of class 6) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 5 | km 16.16, -18 m (`42.42727,-71.07422`) | 2 | `street-under-land` (a street of class 3 lies up to 0.3 m under the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 6 | km 11.23, +28 m (`42.38318,-71.07639`) | 2 | `street-under-land` (a street of class 2 lies up to 0.1 m under the land) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `0.00–20.50 km` checked; clean handoff across Downeaster branch.
- **Deferred (separate `tools/station-refs/portland/towns.mjs` baker PR):** add `BRIDGE=128` flag export, port `legtowns.py` road-aware clipping/shifting (clears `house-on-street`), and teach `verifySegment.mjs` to inspect `src/world/boston/portland/towns/`.
