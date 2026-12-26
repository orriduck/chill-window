# Segment card: buffalo-rochester-s05

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `buffalo-rochester-s05` (`P1`) |
| Line & Stations | `buffalo-depew` → `rochester` (`buffalo-rochester`) |
| Track Range & Width | `80.00–97.91 km` (`±2.5 km` lateral; inspect `79.50–97.91 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: `rochester` |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | measured / mapped | Open-line segment (no station stop inside slice). Arrival seam checked for `rochester` (hero/signage owned by next leg's `s01`). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `994 → 999` (100% OSM widths), `BRIDGE=128`: `11 → 11` (`1.1%`), level crossings: `13`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `18` (over=5, under=6, level=6, water=1), `bridge-as-bank`: `9 → 9`, low underpasses: `1`, unmatched mapped rail bridges: `9`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `224 → 233`, OSM tags: `61.2% (137) → 65.7% (153)`, roof tags: `16.7%`, `house-on-street`: `1 → 0`, `house-in-water`: `0 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `6 → 8`, dedicated landmarks: `2`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment buffalo-rochester-s05` | 4 warnings | 4 warnings | `0` defects |
| `suspects.mjs --line buffalo-depew` (slice) | 22 | 19 | `-3` (-13.6%) |
| `house-on-street` (slice) | 1 | 0 | `-1` |
| `street-in-air` (slice) | 2 | 0 | `-2` |
| `bridge-as-bank` (slice) | 9 | 9 | `+0` |
| `BRIDGE=128` roads (slice) | 11 | 11 | `+0` (`1.1%`) |
| OSM building tags (slice) | 61.2% (137) | 65.7% (153) | `+4.5 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 95.66, +25 m (`43.15485,-77.62643`) | 2 | `street-gap` (50 m are missing between two ends of a street of class 6) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 97.45, +0 m (`43.16379,-77.60834`) | 3 | `bridge-as-bank` (a mapped bridge of the line, 136 m long, stands on solid land: no street or water is drawn under it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 96.63, +0 m (`43.15897,-77.61618`) | 3 | `bridge-as-bank` (a mapped bridge of the line, 129 m long, stands on solid land: no street or water is drawn under it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 95.26, +23 m (`43.15404,-77.63134`) | 2 | `street-cut-by-line` (a street of class 6 stops at the line and goes on 39 m away on the other side) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 94.95, +27 m (`43.15339,-77.63500`) | 2 | `street-cut-by-line` (a street of class 6 stops at the line and goes on 52 m away on the other side) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 95.72, -29 m (`43.15544,-77.62595`) | 2 | `street-too-steep` (a street of class 4 climbs 49 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `79.50–97.91 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
