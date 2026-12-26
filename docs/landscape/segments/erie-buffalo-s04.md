# Segment card: erie-buffalo-s04

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `erie-buffalo-s04` (`P1`) |
| Line & Stations | `erie` → `buffalo-depew` (`erie-buffalo`) |
| Track Range & Width | `60.00–80.00 km` (`±2.5 km` lateral; inspect `59.50–80.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `pass` | mapped | Roads: `445 → 445` (100% OSM widths), `BRIDGE=128`: `1 → 1` (`0.2%`), level crossings: `19`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `20` (over=2, under=9, level=8, water=1), `bridge-as-bank`: `0 → 0`, low underpasses: `6`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `4184 → 4623`, OSM tags: `0.5% (22) → 11.4% (529)`, roof tags: `4.4%`, `house-on-street`: `13 → 0`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `28 → 24`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment erie-buffalo-s04` | 3 warnings | 3 warnings | `0` defects |
| `suspects.mjs --line erie` (slice) | 46 | 33 | `-13` (-28.3%) |
| `house-on-street` (slice) | 13 | 0 | `-13` |
| `street-in-air` (slice) | 0 | 0 | `+0` |
| `bridge-as-bank` (slice) | 0 | 0 | `+0` |
| `BRIDGE=128` roads (slice) | 1 | 1 | `+0` (`0.2%`) |
| OSM building tags (slice) | 0.5% (22) | 11.4% (529) | `+10.9 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 61.48, -30 m (`42.40122,-79.44210`) | 2 | `street-too-steep` (a street of class 6 climbs 70 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 73.78, +23 m (`42.48281,-79.34214`) | 2 | `street-cut-by-line` (a street of class 6 stops at the line and goes on 47 m away on the other side) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 74.34, -267 m (`42.48671,-79.33655`) | 2 | `street-gap` (63 m of a street of class 6 are on the map and not drawn) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 62.98, +328 m (`42.40871,-79.42618`) | 6 | `land-seam` (the land falls 19 m where it meets the land of km 67.7) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 62.72, +376 m (`42.40667,-79.42776`) | 6 | `land-seam` (the land falls 19 m where it meets the land of km 67.9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 67.95, +392 m (`42.44249,-79.38624`) | 6 | `land-seam` (the land falls 19 m where it meets the land of km 62.7) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `59.50–80.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
