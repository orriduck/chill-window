# Segment card: rochester-syracuse-s02

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `rochester-syracuse-s02` (`P1`) |
| Line & Stations | `rochester` → `syracuse` (`rochester-syracuse`) |
| Track Range & Width | `20.00–40.00 km` (`±2.5 km` lateral; inspect `19.50–40.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `203 → 190` (100% OSM widths), `BRIDGE=128`: `6 → 7` (`3.7%`), level crossings: `20`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `12` (over=1, under=1, level=8, water=2), `bridge-as-bank`: `1 → 1`, low underpasses: `0`, unmatched mapped rail bridges: `1`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `1372 → 1526`, OSM tags: `0% (0) → 18.9% (289)`, roof tags: `11.7%`, `house-on-street`: `4 → 1`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `13 → 15`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment rochester-syracuse-s02` | 4 warnings | 3 warnings | `0` defects |
| `suspects.mjs --line rochester` (slice) | 24 | 15 | `-9` (-37.5%) |
| `house-on-street` (slice) | 4 | 1 | `-3` |
| `street-in-air` (slice) | 2 | 0 | `-2` |
| `bridge-as-bank` (slice) | 1 | 1 | `+0` |
| `BRIDGE=128` roads (slice) | 6 | 7 | `+1` (`3.7%`) |
| OSM building tags (slice) | 0% (0) | 18.9% (289) | `+18.9 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 39.90, +30 m (`43.07642,-77.17852`) | 2 | `street-in-water` (a street of class 6 lies in the water) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 35.58, +187 m (`43.07009,-77.22513`) | 4 | `house-on-street` (a 121 x 34 m house stands 12.3 m in a street of class 9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 39.90, +26 m (`43.07643,-77.17858`) | 2 | `street-too-steep` (a street of class 6 climbs 102 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 33.22, +504 m (`43.08254,-77.24321`) | 6 | `land-seam` (the land falls 22 m where it meets the land of km 29.1) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 21.96, +520 m (`43.07497,-77.37962`) | 6 | `land-seam` (the land falls 28 m where it meets the land of km 16.9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 29.08, +520 m (`43.08054,-77.28926`) | 6 | `land-seam` (the land falls 22 m where it meets the land of km 33.2) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `19.50–40.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
