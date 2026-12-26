# Segment card: erie-buffalo-s08

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `erie-buffalo-s08` (`P1`) |
| Line & Stations | `erie` → `buffalo-depew` (`erie-buffalo`) |
| Track Range & Width | `140.00–149.11 km` (`±2.5 km` lateral; inspect `139.50–149.11 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: `buffalo-depew` |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). Arrival seam checked for `buffalo-depew` (hero/signage owned by next leg's `s01`). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `596 → 634` (100% OSM widths), `BRIDGE=128`: `1 → 2` (`0.3%`), level crossings: `0`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `7` (over=2, under=5, level=0, water=0), `bridge-as-bank`: `1 → 1`, low underpasses: `0`, unmatched mapped rail bridges: `1`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `209 → 207`, OSM tags: `3.8% (8) → 4.8% (10)`, roof tags: `4.8%`, `house-on-street`: `2 → 0`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `4 → 2`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment erie-buffalo-s08` | 3 warnings | 3 warnings | `0` defects |
| `suspects.mjs --line erie` (slice) | 10 | 11 | `+1` (+10.0%) |
| `house-on-street` (slice) | 2 | 0 | `-2` |
| `street-in-air` (slice) | 1 | 1 | `+0` |
| `bridge-as-bank` (slice) | 1 | 1 | `+0` |
| `BRIDGE=128` roads (slice) | 1 | 2 | `+1` (`0.3%`) |
| OSM building tags (slice) | 3.8% (8) | 4.8% (10) | `+1.0 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 143.74, +19 m (`42.89965,-78.78868`) | 2 | `street-under-land` (a street of class 2 lies up to 0.1 m under the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 146.92, +35 m (`42.90407,-78.75002`) | 2 | `street-in-air` (a street of class 1 hangs 4.0 m over the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 142.95, +28 m (`42.89843,-78.79827`) | 2 | `street-under-land` (a street of class 2 lies up to 0.1 m under the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 142.67, +16 m (`42.89813,-78.80167`) | 2 | `street-too-steep` (a street of class 2 climbs 55 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 149.05, +0 m (`42.90951,-78.72967`) | 3 | `bridge-as-bank` (a mapped bridge of the line, 28 m long, stands on solid land: no street or water is drawn under it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 144.45, +20 m (`42.90065,-78.78006`) | 2 | `street-too-steep` (a street of class 2 climbs 74 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `139.50–149.11 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
