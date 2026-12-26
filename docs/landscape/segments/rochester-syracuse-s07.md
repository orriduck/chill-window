# Segment card: rochester-syracuse-s07

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `rochester-syracuse-s07` (`P1`) |
| Line & Stations | `rochester` → `syracuse` (`rochester-syracuse`) |
| Track Range & Width | `120.00–128.41 km` (`±2.5 km` lateral; inspect `119.50–128.41 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: `syracuse` |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). Arrival seam checked for `syracuse` (hero/signage owned by next leg's `s01`). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `236 → 236` (100% OSM widths), `BRIDGE=128`: `6 → 6` (`2.5%`), level crossings: `0`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `7` (over=6, under=0, level=0, water=1), `bridge-as-bank`: `2 → 2`, low underpasses: `0`, unmatched mapped rail bridges: `1`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `352 → 351`, OSM tags: `0% (0) → 2% (7)`, roof tags: `1.7%`, `house-on-street`: `3 → 2`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `4 → 2`, dedicated landmarks: `1`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment rochester-syracuse-s07` | 4 warnings | 3 warnings | `0` defects |
| `suspects.mjs --line rochester` (slice) | 11 | 8 | `-3` (-27.3%) |
| `house-on-street` (slice) | 3 | 2 | `-1` |
| `street-in-air` (slice) | 0 | 0 | `+0` |
| `bridge-as-bank` (slice) | 2 | 2 | `+0` |
| `BRIDGE=128` roads (slice) | 6 | 6 | `+0` (`2.5%`) |
| OSM building tags (slice) | 0% (0) | 2% (7) | `+2.0 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 122.66, -61 m (`43.07017,-76.22398`) | 4 | `house-on-street` (a 128 x 21 m house stands 5.2 m in a street of class 9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 122.53, -162 m (`43.07139,-76.22500`) | 4 | `house-on-street` (a 128 x 22 m house stands 7.8 m in a street of class 9) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 125.86, -68 m (`43.06251,-76.18747`) | 2 | `street-under-land` (a street of class 0 lies up to 0.1 m under the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 127.17, +0 m (`43.07018,-76.17675`) | 3 | `bridge-as-bank` (a mapped bridge of the line, 40 m long, stands on solid land: no street or water is drawn under it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 125.86, -72 m (`43.06255,-76.18749`) | 2 | `street-too-steep` (a street of class 0 climbs 53 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 126.06, +85 m (`43.06200,-76.18447`) | 2 | `street-too-steep` (a street of class 0 climbs 45 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `119.50–128.41 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
