# Segment card: erie-buffalo-s02

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `erie-buffalo-s02` (`P1`) |
| Line & Stations | `erie` → `buffalo-depew` (`erie-buffalo`) |
| Track Range & Width | `20.00–40.00 km` (`±2.5 km` lateral; inspect `19.50–40.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `421 → 425` (100% OSM widths), `BRIDGE=128`: `13 → 14` (`3.3%`), level crossings: `62`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `33` (over=4, under=3, level=25, water=1), `bridge-as-bank`: `0 → 0`, low underpasses: `0`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `1538 → 1952`, OSM tags: `1.3% (20) → 25.5% (497)`, roof tags: `10.3%`, `house-on-street`: `7 → 1`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `16 → 25`, dedicated landmarks: `1`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `2`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment erie-buffalo-s02` | 2 warnings | 2 warnings | `0` defects |
| `suspects.mjs --line erie` (slice) | 29 | 23 | `-6` (-20.7%) |
| `house-on-street` (slice) | 7 | 1 | `-6` |
| `street-in-air` (slice) | 3 | 3 | `+0` |
| `bridge-as-bank` (slice) | 0 | 0 | `+0` |
| `BRIDGE=128` roads (slice) | 13 | 14 | `+1` (`3.3%`) |
| OSM building tags (slice) | 1.3% (20) | 25.5% (497) | `+24.2 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 27.86, -21 m (`42.23238,-79.78158`) | 3 | `bridge-end-in-air` (a bridge of class 5 over the line ends 5.2 m over the land behind it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 21.99, +40 m (`42.20811,-79.84494`) | 6 | `land-step` (the land jumps by 10.5 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 22.02, +67 m (`42.20799,-79.84453`) | 6 | `land-step` (the land jumps by 9.7 m in 6 m along the line) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 22.52, +71 m (`42.20999,-79.83907`) | 2 | `street-under-land` (a street of class 2 lies up to 0.3 m under the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 39.84, +186 m (`42.28827,-79.65691`) | 4 | `house-on-street` (a 18 x 11 m house stands 6.8 m in a street of class 9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 27.88, -30 m (`42.23250,-79.78149`) | 2 | `street-too-steep` (a street of class 5 climbs 65 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `19.50–40.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
