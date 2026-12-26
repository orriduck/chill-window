# Segment card: erie-buffalo-s07

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `erie-buffalo-s07` (`P1`) |
| Line & Stations | `erie` → `buffalo-depew` (`erie-buffalo`) |
| Track Range & Width | `120.00–140.00 km` (`±2.5 km` lateral; inspect `119.50–140.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `987 → 1005` (100% OSM widths), `BRIDGE=128`: `21 → 25` (`2.5%`), level crossings: `8`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `21` (over=9, under=6, level=4, water=2), `bridge-as-bank`: `0 → 0`, low underpasses: `5`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `1803 → 2011`, OSM tags: `2.7% (49) → 15.4% (310)`, roof tags: `9.3%`, `house-on-street`: `8 → 2`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `40 → 45`, dedicated landmarks: `1`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment erie-buffalo-s07` | 3 warnings | 3 warnings | `0` defects |
| `suspects.mjs --line erie` (slice) | 25 | 19 | `-6` (-24.0%) |
| `house-on-street` (slice) | 8 | 2 | `-6` |
| `street-in-air` (slice) | 0 | 0 | `+0` |
| `bridge-as-bank` (slice) | 0 | 0 | `+0` |
| `BRIDGE=128` roads (slice) | 21 | 25 | `+4` (`2.5%`) |
| OSM building tags (slice) | 2.7% (49) | 15.4% (310) | `+12.7 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 131.37, -16 m (`42.81608,-78.83433`) | 2 | `street-under-land` (a street of class 5 lies up to 0.5 m under the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 137.72, -118 m (`42.87063,-78.84326`) | 3 | `bridge-end-in-air` (a bridge of class 4 over the line ends 6.2 m over the land behind it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 128.69, +134 m (`42.79138,-78.83358`) | 3 | `bridge-end-in-air` (a bridge of class 1 over the line ends 5.8 m over the land behind it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 137.99, -126 m (`42.87290,-78.84198`) | 3 | `bridge-end-in-air` (a bridge of class 0 over the line ends 4.7 m over the land behind it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 134.80, -111 m (`42.84541,-78.84642`) | 3 | `bridge-end-in-air` (a bridge of class 4 over the line ends 4.1 m over the land behind it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 138.31, +279 m (`42.87486,-78.83558`) | 4 | `house-on-street` (a 57 x 54 m house stands 19.5 m in a street of class 6) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `119.50–140.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
