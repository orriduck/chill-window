# Segment card: buffalo-rochester-s02

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `buffalo-rochester-s02` (`P1`) |
| Line & Stations | `buffalo-depew` → `rochester` (`buffalo-rochester`) |
| Track Range & Width | `20.00–40.00 km` (`±2.5 km` lateral; inspect `19.50–40.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `154 → 157` (100% OSM widths), `BRIDGE=128`: `1 → 4` (`2.5%`), level crossings: `18`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `12` (over=1, under=1, level=9, water=1), `bridge-as-bank`: `0 → 0`, low underpasses: `0`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `886 → 1041`, OSM tags: `1.5% (13) → 17.4% (181)`, roof tags: `4.3%`, `house-on-street`: `0 → 0`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `3 → 4`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment buffalo-rochester-s02` | 2 warnings | 2 warnings | `0` defects |
| `suspects.mjs --line buffalo-depew` (slice) | 16 | 6 | `-10` (-62.5%) |
| `house-on-street` (slice) | 0 | 0 | `+0` |
| `street-in-air` (slice) | 6 | 0 | `-6` |
| `bridge-as-bank` (slice) | 0 | 0 | `+0` |
| `BRIDGE=128` roads (slice) | 1 | 4 | `+3` (`2.5%`) |
| OSM building tags (slice) | 1.5% (13) | 17.4% (181) | `+15.9 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 21.13, +408 m (`42.94136,-78.47593`) | 6 | `land-seam` (the land falls 23 m where it meets the land of km 15.1) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 21.19, +456 m (`42.94107,-78.47502`) | 6 | `land-seam` (the land falls 22 m where it meets the land of km 15.1) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 21.26, +504 m (`42.94079,-78.47412`) | 6 | `land-seam` (the land falls 18 m where it meets the land of km 15.0) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 21.35, +584 m (`42.94029,-78.47274`) | 6 | `land-seam` (the land falls 14 m where it meets the land of km 14.9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 39.96, -472 m (`42.98846,-78.25215`) | 6 | `land-seam` (the land falls 7 m where it meets the land of km 45.1) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 39.93, -520 m (`42.98881,-78.25267`) | 6 | `land-seam` (the land falls 6 m where it meets the land of km 45.1) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `19.50–40.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
