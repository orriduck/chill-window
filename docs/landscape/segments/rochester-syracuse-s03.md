# Segment card: rochester-syracuse-s03

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `rochester-syracuse-s03` (`P1`) |
| Line & Stations | `rochester` → `syracuse` (`rochester-syracuse`) |
| Track Range & Width | `40.00–60.00 km` (`±2.5 km` lateral; inspect `39.50–60.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `293 → 268` (100% OSM widths), `BRIDGE=128`: `8 → 8` (`3%`), level crossings: `15`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `16` (over=5, under=0, level=4, water=7), `bridge-as-bank`: `0 → 0`, low underpasses: `0`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `1572 → 1763`, OSM tags: `0% (0) → 14.6% (258)`, roof tags: `7.4%`, `house-on-street`: `4 → 0`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `13 → 18`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment rochester-syracuse-s03` | 3 warnings | 2 warnings | `0` defects |
| `suspects.mjs --line rochester` (slice) | 28 | 24 | `-4` (-14.3%) |
| `house-on-street` (slice) | 4 | 0 | `-4` |
| `street-in-air` (slice) | 0 | 0 | `+0` |
| `bridge-as-bank` (slice) | 0 | 0 | `+0` |
| `BRIDGE=128` roads (slice) | 8 | 8 | `+0` (`3%`) |
| OSM building tags (slice) | 0% (0) | 14.6% (258) | `+14.6 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 56.77, +150 m (`43.05581,-76.99371`) | 2 | `street-gap` (53 m are missing between two ends of a street of class 6) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 54.80, -440 m (`43.06230,-77.01740`) | 6 | `land-seam` (the land falls 29 m where it meets the land of km 59.4) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 59.37, -440 m (`43.06269,-76.96621`) | 6 | `land-seam` (the land falls 30 m where it meets the land of km 54.9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 43.73, -600 m (`43.08927,-77.13536`) | 6 | `land-seam` (the land falls 20 m where it meets the land of km 48.1) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 43.15, -584 m (`43.09049,-77.14225`) | 6 | `land-seam` (the land falls 19 m where it meets the land of km 48.8) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 48.77, -584 m (`43.06380,-77.08285`) | 6 | `land-seam` (the land falls 18 m where it meets the land of km 43.1) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `39.50–60.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
