# Segment card: buffalo-rochester-s01

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `buffalo-rochester-s01` (`P1`) |
| Line & Stations | `buffalo-depew` → `rochester` (`buffalo-rochester`) |
| Track Range & Width | `0.00–20.00 km` (`±2.5 km` lateral; inspect `0.00–20.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: `buffalo-depew` · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `pass` | measured / mapped | Owned `buffalo-depew` hero GLB verified (`check:station-heroes` PASS, <= 12 draws, 0 embedded images, photo-backed `amtrak-nec` signage). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `555 → 556` (100% OSM widths), `BRIDGE=128`: `5 → 5` (`0.9%`), level crossings: `12`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `12` (over=4, under=2, level=5, water=1), `bridge-as-bank`: `0 → 0`, low underpasses: `0`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `383 → 403`, OSM tags: `0.5% (2) → 9.7% (39)`, roof tags: `8.7%`, `house-on-street`: `6 → 2`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `20 → 20`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment buffalo-rochester-s01` | 2 warnings | 2 warnings | `0` defects |
| `suspects.mjs --line buffalo-depew` (slice) | 27 | 18 | `-9` (-33.3%) |
| `house-on-street` (slice) | 6 | 2 | `-4` |
| `street-in-air` (slice) | 5 | 2 | `-3` |
| `bridge-as-bank` (slice) | 0 | 0 | `+0` |
| `BRIDGE=128` roads (slice) | 5 | 5 | `+0` (`0.9%`) |
| OSM building tags (slice) | 0.5% (2) | 9.7% (39) | `+9.2 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 2.44, -64 m (`42.91053,-78.70292`) | 4 | `house-on-street` (a 92 x 61 m house stands 30.9 m in a street of class 9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 4.59, +86 m (`42.91229,-78.67635`) | 2 | `street-in-air` (a street of class 5 hangs 4.2 m over the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 15.26, +376 m (`42.92935,-78.54658`) | 6 | `land-seam` (the land falls 20 m where it meets the land of km 21.0) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 4.60, +56 m (`42.91257,-78.67629`) | 2 | `street-too-steep` (a street of class 5 climbs 53 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 15.13, +424 m (`42.92867,-78.54798`) | 6 | `land-seam` (the land falls 23 m where it meets the land of km 21.1) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 7.45, +80 m (`42.91645,-78.64150`) | 2 | `street-too-steep` (a street of class 9 climbs 63 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `0.00–20.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
