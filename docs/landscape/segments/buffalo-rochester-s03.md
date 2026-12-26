# Segment card: buffalo-rochester-s03

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `buffalo-rochester-s03` (`P1`) |
| Line & Stations | `buffalo-depew` → `rochester` (`buffalo-rochester`) |
| Track Range & Width | `40.00–60.00 km` (`±2.5 km` lateral; inspect `39.50–60.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `277 → 278` (100% OSM widths), `BRIDGE=128`: `2 → 2` (`0.7%`), level crossings: `11`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `15` (over=2, under=8, level=4, water=1), `bridge-as-bank`: `1 → 1`, low underpasses: `3`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `2050 → 2261`, OSM tags: `1.4% (29) → 12.1% (274)`, roof tags: `5.1%`, `house-on-street`: `5 → 0`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `11 → 15`, dedicated landmarks: `1`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment buffalo-rochester-s03` | 3 warnings | 3 warnings | `0` defects |
| `suspects.mjs --line buffalo-depew` (slice) | 32 | 25 | `-7` (-21.9%) |
| `house-on-street` (slice) | 5 | 0 | `-5` |
| `street-in-air` (slice) | 1 | 0 | `-1` |
| `bridge-as-bank` (slice) | 1 | 1 | `+0` |
| `BRIDGE=128` roads (slice) | 2 | 2 | `+0` (`0.7%`) |
| OSM building tags (slice) | 1.4% (29) | 12.1% (274) | `+10.7 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 44.15, +17 m (`42.98492,-78.20048`) | 2 | `street-cut-by-line` (a street of class 2 stops at the line and goes on 32 m away on the other side) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 49.54, -440 m (`43.00058,-78.14388`) | 6 | `land-seam` (the land falls 55 m where it meets the land of km 53.9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 53.91, -456 m (`43.03139,-78.10991`) | 6 | `land-seam` (the land falls 54 m where it meets the land of km 49.5) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 50.34, -488 m (`43.00647,-78.13810`) | 6 | `land-seam` (the land falls 21 m where it meets the land of km 53.3) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 54.00, -504 m (`43.03228,-78.10968`) | 6 | `land-seam` (the land falls 50 m where it meets the land of km 49.4) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 54.06, -568 m (`43.03309,-78.10979`) | 6 | `land-seam` (the land falls 43 m where it meets the land of km 49.3) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `39.50–60.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
