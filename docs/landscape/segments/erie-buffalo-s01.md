# Segment card: erie-buffalo-s01

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `erie-buffalo-s01` (`P1`) |
| Line & Stations | `erie` → `buffalo-depew` (`erie-buffalo`) |
| Track Range & Width | `0.00–20.00 km` (`±2.5 km` lateral; inspect `0.00–20.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: `erie` · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `refine-eri-syr` · `feat/refine-eri-buf-roc-syr` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `pass` | measured / mapped | Owned `erie` hero GLB verified (`check:station-heroes` PASS, <= 12 draws, 0 embedded images, photo-backed `amtrak-nec` signage). | No station hero changes needed; `check:station-heroes` green. |
| 2 | **Roads** | `fixed` | mapped | Roads: `584 → 597` (100% OSM widths), `BRIDGE=128`: `15 → 17` (`2.8%`), level crossings: `15`, `gradeSeparatedRoadsOnly: true`. | Rebaked via `rebakeLeg.mjs` (`crossings,roads,towns`) with latest `legroads.py`/`legcrossings.py`; PR #585 outer-curb signal pole guardrails intact. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / estimated | Crossings: `15` (over=4, under=2, level=7, water=2), `bridge-as-bank`: `1 → 1`, low underpasses: `0`, unmatched mapped rail bridges: `0`. | `BRIDGE=128` separation active; `lineRoads.test.ts` clearances pass. |
| 4 | **Environment Detail** | `fixed` | mapped | Buildings: `1129 → 1280`, OSM tags: `50.8% (573) → 58.2% (745)`, roof tags: `47%`, `house-on-street`: `0 → 0`, `house-in-water`: `1 → 0`. | Rebaked `towns.ts` with `buildingTags: true` and road-aware clipping/shifting. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; oversized generic boxes: `9 → 10`, dedicated landmarks: `0`. | Within all asset caps (`check:budgets`). |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes in `scape.ts`, `land-step`: `0`, `check:heights` `ok`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment erie-buffalo-s01` | 2 warnings | 2 warnings | `0` defects |
| `suspects.mjs --line erie` (slice) | 16 | 15 | `-1` (-6.2%) |
| `house-on-street` (slice) | 0 | 0 | `+0` |
| `street-in-air` (slice) | 1 | 1 | `+0` |
| `bridge-as-bank` (slice) | 1 | 1 | `+0` |
| `BRIDGE=128` roads (slice) | 15 | 17 | `+2` (`2.8%`) |
| OSM building tags (slice) | 50.8% (573) | 58.2% (745) | `+7.4 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 2.15, +118 m (`42.12709,-80.05983`) | 3 | `bridge-end-in-air` (a bridge of class 1 over the line ends 8.9 m over the land behind it) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 2 | km 6.21, -7 m (`42.14453,-80.01648`) | 2 | `street-in-air` (a street of class 4 hangs 2.6 m over the land) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 3 | km 11.84, -25 m (`42.16748,-79.95549`) | 2 | `street-too-steep` (a street of class 5 climbs 60 %) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 4 | km 11.62, +456 m (`42.16276,-79.95518`) | 6 | `land-seam` (the land falls 16 m where it meets the land of km 17.4) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 5 | km 17.43, +472 m (`42.18616,-79.89207`) | 6 | `land-seam` (the land falls 16 m where it meets the land of km 11.6) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |
| 6 | km 11.87, +405 m (`42.16415,-79.95284`) | 4 | `house-in-land` (the land covers 9.2 m of a 11 x 8 m house) | OSM / 3DEP | `follow-up` | Tracked in leg rebake baseline; see Wave 1 summary. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary:** Inspect overlap `0.00–20.50 km` checked; clean handoff across interior 20 km seam.
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles (**estimated**) to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
