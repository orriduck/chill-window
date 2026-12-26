# Segment card: buffalo-rochester-s04

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `buffalo-rochester-s04` (`P1`) |
| Line & Stations | `buffalo-depew` → `rochester` (`buffalo-rochester`) |
| Track Range & Width | `60.00–80.00 km` (`±2.5 km` lateral; inspect `59.50–80.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `216 → 217` (100% OSM widths), `BRIDGE=128`: `1 → 1` (`0.5%`), level crossings: `24`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `14` (over=1, under=0, level=12, water=1), `bridge-as-bank`: `0 → 0`, low underpasses: `0`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `815 → 990`, OSM tags: `58.8% (479) → 66.9% (662)`, roof tags: `63.1%`, `house-on-street`: `1 → 0`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `3 → 4`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment buffalo-rochester-s04` | 2 warnings | 2 warnings | `0` defects |
| `suspects.mjs --line buffalo-depew` (slice) | 20 | 7 | `-13` (-65.0%) |
| `house-on-street` (slice) | 1 | 0 | `-1` |
| `street-in-air` (slice) | 10 | 0 | `-10` |
| `bridge-as-bank` (slice) | 0 | 0 | `+0` |
| `BRIDGE=128` roads (slice) | 1 | 1 | `+0` (`0.5%`) |
| OSM building tags (slice) | 58.8% (479) | 66.9% (662) | `+8.1 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 75.58, -12 m (`43.10130,-77.86128`) | 2 | `street-ends-at-line` (a street of class 6 runs at the line and stops 12 m before it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 61.66, +408 m (`43.05917,-78.02167`) | 6 | `land-seam` (the land falls 12 m where it meets the land of km 66.8) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 66.83, +408 m (`43.07632,-77.96245`) | 6 | `land-seam` (the land falls 11 m where it meets the land of km 61.6) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 61.89, +376 m (`43.06024,-78.01928`) | 6 | `land-seam` (the land falls 10 m where it meets the land of km 66.6) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 66.93, +456 m (`43.07622,-77.96113`) | 6 | `land-seam` (the land falls 9 m where it meets the land of km 61.6) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 62.11, +424 m (`43.06065,-78.01650`) | 6 | `land-seam` (the land falls 7 m where it meets the land of km 66.3) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `59.50–80.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
