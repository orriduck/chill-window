# Segment card: rochester-syracuse-s04

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `rochester-syracuse-s04` (`P1`) |
| Line & Stations | `rochester` → `syracuse` (`rochester-syracuse`) |
| Track Range & Width | `60.00–80.00 km` (`±2.5 km` lateral; inspect `59.50–80.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `285 → 283` (100% OSM widths), `BRIDGE=128`: `0 → 0` (`0%`), level crossings: `7`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `7` (over=3, under=1, level=3, water=0), `bridge-as-bank`: `0 → 0`, low underpasses: `0`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `1372 → 1541`, OSM tags: `0% (0) → 13.1% (202)`, roof tags: `4.4%`, `house-on-street`: `5 → 1`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `8 → 8`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment rochester-syracuse-s04` | 3 warnings | 2 warnings | `0` defects |
| `suspects.mjs --line rochester` (slice) | 16 | 10 | `-6` (-37.5%) |
| `house-on-street` (slice) | 5 | 1 | `-4` |
| `street-in-air` (slice) | 0 | 0 | `+0` |
| `bridge-as-bank` (slice) | 0 | 0 | `+0` |
| `BRIDGE=128` roads (slice) | 0 | 0 | `+0` (`0%`) |
| OSM building tags (slice) | 0% (0) | 13.1% (202) | `+13.1 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 68.33, +129 m (`43.08047,-76.87097`) | 3 | `bridge-end-in-air` (a bridge of class 2 over the line ends 6.9 m over the land behind it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 68.77, +268 m (`43.07787,-76.86811`) | 2 | `street-gap` (60 m are missing between two ends of a street of class 6) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 68.25, -17 m (`43.08196,-76.87146`) | 2 | `street-ends-at-line` (a street of class 6 runs at the line and stops 17 m before it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 78.10, -22 m (`43.06490,-76.75822`) | 2 | `street-ends-at-line` (a street of class 6 runs at the line and stops 22 m before it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 68.59, -113 m (`43.08153,-76.86672`) | 4 | `house-on-street` (a 14 x 11 m house stands 1.9 m in a street of class 6) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 78.24, +25 m (`43.06403,-76.75683`) | 2 | `street-too-steep` (a street of class 2 climbs 44 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `59.50–80.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
