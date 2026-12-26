# Segment card: providence-boston-s01

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `providence-boston-s01` (`P2`) |
| Line & Stations | `providence` → `boston-south` (`providence-boston`) |
| Track Range & Width | `0.00–20.00 km` (`±2.5 km` lateral; inspect `0.00–20.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: `providence` · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `pvd-bos` · `feat/pvd-bos-re-refine` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** (`providence`) | `pass` | mapped | Hero GLB `114 KB`, kit/terrain/arch present, photo-backed signage (`providence-joint`). | Owned station healthy; outer-curb PR #585 signal pole guardrails intact in `StationKitGeometry.ts`. |
| 2 | **Roads** | `fixed` | mapped | Previously `0` `BRIDGE=128` flags on `162` motorway/trunk segments; stale `roads.ts` lacked PR #598/`#614` `beside_bed()` and `link` fixes. | Rebaked via `rebakeLeg.mjs` → `BRIDGE=128`: `0 → 42` (`1.3%`), `roads`: `3124 → 3162`, `house-on-street`: `73 → 5`. |
| 3 | **Bridges & Tunnels** | `fixed` | mapped / estimated | Blackstone (km 8.00–8.12) and Ten Mile River spans; 1 mapped rail bridge at km 11.57 (`11 m`) was drawn as solid embankment (`bridge-as-bank`). 1 low underpass at km 19.44 (`4.3 m`). | Rebake opened km 11.57 water crossing (`water`: `5 → 6`, `bridge-as-bank`: `2 → 1`). Verified km 19.44 is Attleboro Peck St (OSM `maxheight=11'0"` / `3.35 m`, real low bridge). |
| 4 | **Environment Detail** | `fixed` | mapped | OSM building tags were `0.7%` (27 buildings); stale `towns.ts` lacked wing splitting and road-aware clipping/shifting. | Rebaked `towns.ts` → `4725` buildings, OSM tags `21.9%` (`1037`), roof tags `5.7%`, `house-on-street`: `73 → 5`. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; `32` oversized boxes within 600 m (largest `127.5×103×11.5 m` at km 4.18). | Within all caps; dedicated landmarks tracked as follow-up. |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes, `check:heights` `ok` (`1.4 m` median / `10.8 m` worst across leg). | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment providence-boston-s01` | 4 warnings | 3 warnings | `0` defects (`BRIDGE=128` warning cleared) |
| `suspects.mjs --line providence` (s01 slice) | 131 | 62 | `-69 (-52.7%)` |
| `house-on-street` (s01) | 73 | 5 | `-68 (-93.2%)` |
| `bridge-as-bank` (s01) | 2 | 1 | `-1` (km 11.57 opened) |
| `BRIDGE=128` roads (s01) | 0 | 42 | `+42` |
| OSM building tags (s01) | 0.7% (27) | 21.9% (1037) | `+21.2 pp` |
| Water crossings (s01) | 5 | 6 | `+1` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 11.57, +0 m (`41.90070,-71.34062`) | 3 | `bridge-as-bank` 11 m | OSM rail bridge / 3DEP | `fixed` | Rebake opened water crossing (`[-5.5, 5.5]`, `h=-6.2 m`). |
| 2 | km 19.44 (Attleboro) | 3 | `lowUnderpasses` `4.3 m` (`cls 6`) | OSM `Peck Street` `maxheight=11'0"` | `right as drawn` | Historic low residential underpass; **estimated** clearance retained. |
| 3 | km 1.78, +0 m (`41.84470,-71.41453`) | 3 | `bridge-as-bank` 12 m | Providence throat kit edge | `follow-up` | Inside station kit transition zone. |
| 4 | km 8.10, +11 m (`41.89178,-71.38003`) | 2 | `street-in-air` 5.3 m | Blackstone River valley | `follow-up` | Bank ramp beside Blackstone viaduct. |
| 5 | km 6.78, -15 m (`41.88274,-71.38668`) | 3 | `bridge-end-in-air` 5.9 m | Pawtucket overpass | `follow-up` | Needs approach embankment check in `legRoads.ts`. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary (`20.00–20.50 km`):** Clean handoff to `s02` (Attleboro → Mansfield).
- **Deferred:** `scape.ts` upgrade from AWS Terrain Tiles to 3DEP full-corridor grid; dedicated landmark GLBs for oversized industrial halls.
