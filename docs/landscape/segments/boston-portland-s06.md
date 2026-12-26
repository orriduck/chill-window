# Segment card: boston-portland-s06

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `boston-portland-s06` (`P2`) |
| Line & Stations | `boston-south` → `portland-me` (`boston-portland`) |
| Track Range & Width | `100.00–120.00 km` (`±2.5 km` lateral; inspect `99.50–120.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Downeaster `src/world/boston/portland/` · crossings `3dep` (USGS 3DEP 1 m, NAVD88) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-bos-por-bru` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | Clean; no hero changes required. |
| 2 | **Roads** | `pass` | mapped | `street-gap`: `0`, `street-in-air`: `1`, `street-under-land`: `2`, `street-too-steep`: `2` (`necCrossings.test.ts` 7/7 PASS). | `towns.mjs` does not yet emit `BRIDGE=128`; tracked as baker follow-up. |
| 3 | **Bridges & Tunnels** | `pass` | mapped | `bridge-as-bank`: `0` (0 across entire branch). | PR #595 crossings (`crossings.py`) active and tested. |
| 4 | **Environment Detail** | `pass` | mapped | `buildingFlags` baked by `towns.mjs`; `house-on-street`: `18`. | Porting `legtowns.py` road-aware clipping/shifting to `towns.mjs` tracked as follow-up. |
| 5 | **Asset Hygiene** | `pass` | measured | Downeaster packs & lazy imports within caps (`check:budgets`). | No dead assets introduced. |
| 6 | **Terrain Calibration** | `pass` | 3dep | `land-step`: `8`, `check:heights` `ok` (1.0 m median / 5.5 m worst). | `verifySegment.mjs` does not yet parse `src/world/boston/portland/towns/`. |

## 3. Before / After Metrics

| Metric / Gate | Baseline | Verdict |
| --- | ---: | --- |
| `verifySegment.mjs --segment boston-portland-s06` | `missing-data` | Downeaster branch uses `src/world/boston/portland/towns/` |
| `suspects.mjs --line boston-south` (slice) | 34 | `0` `thing-in-train`, `0` `land-over-rail`, `0` `bridge-as-bank` |
| `house-on-street` (slice) | 18 | Follow-up: port road-aware clipping to `towns.mjs` |
| `street-gap` (slice) | 0 | Follow-up: `towns.mjs` continuity pass |
| `land-step` (slice) | 8 | — |
| `necCrossings.test.ts` | 7/7 | `PASS` |
| `npm run check:heights` (boston-portland) | 1.0 m median / 5.5 m worst | `ok` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 116.40, -33 m (`43.19755,-70.88064`) | 6 | `land-step` (the land jumps by 10.1 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 2 | km 116.40, +40 m (`43.19700,-70.88015`) | 6 | `land-step` (the land jumps by 10.1 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 3 | km 116.45, +33 m (`43.19731,-70.87965`) | 6 | `land-step` (the land jumps by 7.5 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 4 | km 116.45, -33 m (`43.19782,-70.88007`) | 6 | `land-step` (the land jumps by 7.5 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 5 | km 116.40, -78 m (`43.19789,-70.88095`) | 6 | `land-step` (the land jumps by 10.1 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |
| 6 | km 116.40, +91 m (`43.19662,-70.87981`) | 6 | `land-step` (the land jumps by 9.7 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Downeaster `towns.mjs` baker follow-up. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `99.50–120.50 km` checked; clean handoff across Downeaster branch.
- **Deferred (separate `tools/station-refs/portland/towns.mjs` baker PR):** add `BRIDGE=128` flag export, port `legtowns.py` road-aware clipping/shifting (clears `house-on-street`), and teach `verifySegment.mjs` to inspect `src/world/boston/portland/towns/`.
