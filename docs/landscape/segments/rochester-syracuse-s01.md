# Segment card: rochester-syracuse-s01

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `rochester-syracuse-s01` (`P1`) |
| Line & Stations | `rochester` → `syracuse` (`rochester-syracuse`) |
| Track Range & Width | `0.00–20.00 km` (`±2.5 km` lateral; inspect `0.00–20.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: `rochester` · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `pass` | measured / mapped | Owned `rochester` hero GLB verified (`check:station-heroes` PASS, <= 12 draws, 0 embedded images, photo-backed `amtrak-nec` signage). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `2131 → 2014` (100% OSM widths), `BRIDGE=128`: `31 → 31` (`1.5%`), level crossings: `4`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `22` (over=7, under=12, level=2, water=1), `bridge-as-bank`: `5 → 5`, low underpasses: `1`, unmatched mapped rail bridges: `3`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `3601 → 4136`, OSM tags: `0% (0) → 80.8% (3340)`, roof tags: `76.7%`, `house-on-street`: `36 → 1`, `house-in-water`: `1 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `56 → 40`, dedicated landmarks: `1`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment rochester-syracuse-s01` | 5 warnings | 4 warnings | `0` defects |
| `suspects.mjs --line rochester` (slice) | 81 | 41 | `-40` (-49.4%) |
| `house-on-street` (slice) | 36 | 1 | `-35` |
| `street-in-air` (slice) | 11 | 8 | `-3` |
| `bridge-as-bank` (slice) | 5 | 5 | `+0` |
| `BRIDGE=128` roads (slice) | 31 | 31 | `+0` (`1.5%`) |
| OSM building tags (slice) | 0% (0) | 80.8% (3340) | `+80.8 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 6.02, +47 m (`43.14475,-77.54865`) | 2 | `street-under-land` (a street of class 5 lies up to 0.9 m under the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 5.91, +76 m (`43.14493,-77.55005`) | 2 | `street-under-land` (a street of class 5 lies up to 0.2 m under the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 6.11, -124 m (`43.14583,-77.54678`) | 3 | `bridge-end-in-air` (a bridge of class 5 over the line ends 6.5 m over the land behind it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 8.54, -15 m (`43.13229,-77.52336`) | 2 | `street-under-land` (a street of class 6 lies up to 0.2 m under the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 15.94, -11 m (`43.10384,-77.44260`) | 2 | `street-cut-by-line` (a street of class 6 stops at the line and goes on 32 m away on the other side) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 16.07, -44 m (`43.10356,-77.44095`) | 4 | `house-on-street` (a 35 x 10 m house stands 3.8 m in a street of class 9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `0.00–20.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
