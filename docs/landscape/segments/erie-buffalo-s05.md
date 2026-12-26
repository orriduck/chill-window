# Segment card: erie-buffalo-s05

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `erie-buffalo-s05` (`P1`) |
| Line & Stations | `erie` → `buffalo-depew` (`erie-buffalo`) |
| Track Range & Width | `80.00–100.00 km` (`±2.5 km` lateral; inspect `79.50–100.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `315 → 316` (100% OSM widths), `BRIDGE=128`: `3 → 3` (`0.9%`), level crossings: `8`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `12` (over=1, under=6, level=2, water=3), `bridge-as-bank`: `0 → 0`, low underpasses: `3`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `2315 → 2626`, OSM tags: `0.2% (4) → 13.4% (351)`, roof tags: `3.6%`, `house-on-street`: `3 → 0`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `5 → 4`, dedicated landmarks: `1`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment erie-buffalo-s05` | 3 warnings | 3 warnings | `0` defects |
| `suspects.mjs --line erie` (slice) | 24 | 20 | `-4` (-16.7%) |
| `house-on-street` (slice) | 3 | 0 | `-3` |
| `street-in-air` (slice) | 1 | 1 | `+0` |
| `bridge-as-bank` (slice) | 0 | 0 | `+0` |
| `BRIDGE=128` roads (slice) | 3 | 3 | `+0` (`0.9%`) |
| OSM building tags (slice) | 0.2% (4) | 13.4% (351) | `+13.2 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 89.67, -34 m (`42.54850,-79.17151`) | 2 | `street-too-steep` (a street of class 6 climbs 86 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 83.18, +18 m (`42.52484,-79.24372`) | 2 | `street-cut-by-line` (a street of class 6 stops at the line and goes on 44 m away on the other side) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 91.31, -328 m (`42.55531,-79.15289`) | 6 | `land-seam` (the land falls 19 m where it meets the land of km 86.2) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 86.18, -344 m (`42.53933,-79.21248`) | 6 | `land-seam` (the land falls 19 m where it meets the land of km 91.3) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 86.12, -364 m (`42.53930,-79.21323`) | 2 | `street-gap` (522 m of a street of class 2 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 92.66, -399 m (`42.55925,-79.14057`) | 2 | `street-gap` (74 m of a street of class 6 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `79.50–100.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
