# Segment card: erie-buffalo-s06

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `erie-buffalo-s06` (`P1`) |
| Line & Stations | `erie` → `buffalo-depew` (`erie-buffalo`) |
| Track Range & Width | `100.00–120.00 km` (`±2.5 km` lateral; inspect `99.50–120.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `pass` | mapped | Roads: `228 → 228` (100% OSM widths), `BRIDGE=128`: `1 → 1` (`0.4%`), level crossings: `16`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `13` (over=1, under=4, level=6, water=2), `bridge-as-bank`: `1 → 1`, low underpasses: `3`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `1515 → 1716`, OSM tags: `0.8% (12) → 13.3% (229)`, roof tags: `3.7%`, `house-on-street`: `2 → 0`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `7 → 4`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `4`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment erie-buffalo-s06` | 3 warnings | 3 warnings | `0` defects |
| `suspects.mjs --line erie` (slice) | 23 | 21 | `-2` (-8.7%) |
| `house-on-street` (slice) | 2 | 0 | `-2` |
| `street-in-air` (slice) | 0 | 0 | `+0` |
| `bridge-as-bank` (slice) | 1 | 1 | `+0` |
| `BRIDGE=128` roads (slice) | 1 | 1 | `+0` (`0.4%`) |
| OSM building tags (slice) | 0.8% (12) | 13.3% (229) | `+12.5 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 115.47, +40 m (`42.70618,-78.94611`) | 6 | `land-step` (the land jumps by 18.4 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 115.40, +40 m (`42.70574,-78.94665`) | 6 | `land-step` (the land jumps by 17.8 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 115.40, -27 m (`42.70614,-78.94726`) | 6 | `land-step` (the land jumps by 8.7 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 115.47, -33 m (`42.70666,-78.94673`) | 6 | `land-step` (the land jumps by 9.0 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 109.98, -10 m (`42.66971,-78.99148`) | 2 | `street-cut-by-line` (a street of class 6 stops at the line and goes on 26 m away on the other side) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 110.69, +360 m (`42.67223,-78.98232`) | 6 | `land-seam` (the land falls 14 m where it meets the land of km 116.3) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `99.50–120.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
