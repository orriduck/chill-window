# Segment card: erie-buffalo-s03

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `erie-buffalo-s03` (`P1`) |
| Line & Stations | `erie` → `buffalo-depew` (`erie-buffalo`) |
| Track Range & Width | `40.00–60.00 km` (`±2.5 km` lateral; inspect `39.50–60.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `118 → 117` (100% OSM widths), `BRIDGE=128`: `3 → 3` (`2.6%`), level crossings: `31`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `15` (over=2, under=0, level=12, water=1), `bridge-as-bank`: `0 → 0`, low underpasses: `0`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `1255 → 1397`, OSM tags: `0.8% (10) → 12.5% (175)`, roof tags: `5%`, `house-on-street`: `2 → 0`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `10 → 11`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment erie-buffalo-s03` | 2 warnings | 2 warnings | `0` defects |
| `suspects.mjs --line erie` (slice) | 19 | 17 | `-2` (-10.5%) |
| `house-on-street` (slice) | 2 | 0 | `-2` |
| `street-in-air` (slice) | 1 | 1 | `+0` |
| `bridge-as-bank` (slice) | 0 | 0 | `+0` |
| `BRIDGE=128` roads (slice) | 3 | 3 | `+0` (`2.6%`) |
| OSM building tags (slice) | 0.8% (10) | 12.5% (175) | `+11.7 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 41.07, +64 m (`42.29550,-79.64546`) | 3 | `bridge-end-in-air` (a bridge of class 2 over the line ends 6.3 m over the land behind it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 47.68, +150 m (`42.32891,-79.57873`) | 2 | `street-gap` (21 m are missing between two ends of a street of class 6) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 47.27, +40 m (`42.32760,-79.58360`) | 2 | `street-too-steep` (a street of class 6 climbs 48 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 41.07, +68 m (`42.29550,-79.64539`) | 2 | `street-too-steep` (a street of class 2 climbs 101 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 43.28, -424 m (`42.31049,-79.62673`) | 6 | `land-seam` (the land falls 13 m where it meets the land of km 38.7) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 43.04, -17 m (`42.30627,-79.62628`) | 2 | `street-ends-at-line` (a street of class 6 runs at the line and stops 18 m before it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `39.50–60.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
