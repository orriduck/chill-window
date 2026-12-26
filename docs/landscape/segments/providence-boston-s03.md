# Segment card: providence-boston-s03

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `providence-boston-s03` (`P2`) |
| Line & Stations | `providence` → `boston-south` (`providence-boston`) |
| Track Range & Width | `40.00–60.00 km` (`±2.5 km` lateral; inspect `39.50–60.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `pvd-bos` · `feat/pvd-bos-re-refine` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | — | Open-line segment (Canton Junction, Route 128, Readville passed without stop). | — |
| 2 | **Roads** | `fixed` | mapped | Previously `0` `BRIDGE=128` flags on `39` motorway/trunk segments. | Rebaked via `rebakeLeg.mjs` → `BRIDGE=128`: `0 → 19` (`1.0%`), `roads`: `1917 → 1940`, `house-on-street`: `119 → 13`. |
| 3 | **Bridges & Tunnels** | `fixed` | mapped | Both mapped rail bridges at km 47.04 (`9 m`) and km 56.16 (`21 m`) were solid embankments (`bridge-as-bank`). Canton Viaduct (km 45.23–45.46) retains full wide opening (`h=-15.6 m`). | Rebake opened both water crossings (`water`: `2 → 4`, `bridge-as-bank`: `2 → 0`). Zero low clearances. |
| 4 | **Environment Detail** | `fixed` | mapped | OSM building tags were `6.7%` (`555`). | Rebaked `towns.ts` → `10116` buildings, OSM tags `24.7%` (`2494`), roof tags `9.1%`, `house-on-street`: `119 → 13`. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; `91` oversized boxes within 600 m (down from `95`). | Within all caps; dedicated Canton Viaduct masonry arch GLB tracked as follow-up. |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes, max rail grade `8.8 ‰`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment providence-boston-s03` | 3 warnings | 2 warnings | `0` defects (`BRIDGE=128` warning cleared) |
| `suspects.mjs --line providence` (s03 slice) | 176 | 68 | `-108 (-61.4%)` |
| `house-on-street` (s03) | 119 | 13 | `-106 (-89.1%)` |
| `bridge-as-bank` (s03) | 2 | 0 | `-2 (100% cleared)` |
| `BRIDGE=128` roads (s03) | 0 | 19 | `+19` |
| OSM building tags (s03) | 6.7% (555) | 24.7% (2494) | `+18.0 pp` |
| Water crossings (s03) | 2 | 4 | `+2` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 47.04, +0 m (`42.16853,-71.15500`) | 3 | `bridge-as-bank` 9 m | OSM rail bridge / 3DEP | `fixed` | Rebake opened water crossing (`[-5, 4]`, `h=-5.3 m`). |
| 2 | km 56.16, +0 m (`42.24494,-71.12677`) | 3 | `bridge-as-bank` 21 m | OSM rail bridge / 3DEP | `fixed` | Rebake opened water crossing (`[-11, 10]`, `h=-3.5 m`). |
| 3 | km 49.70, -89 m (`42.19218,-71.15604`) | 2 | `street-in-water` 154 m | Neponset River floodplain | `follow-up` | Secondary road near Neponset water plane; verify `rivers.ts` edge. |
| 4 | km 59.28, -8 m (`42.26658,-71.10385`) | 3 | `bridge-end-in-air` 6.3 m | Readville footbridge | `follow-up` | Footbridge approach ramp check in `legRoads.ts`. |

## 5. Follow-Ups & Boundary Handoff

- **Boundary (`59.50–60.50 km`):** Clean handoff to `s04` (Readville → Boston South).
- **Deferred:** Dedicated Canton Viaduct masonry-arch hero GLB (`45.23–45.46 km`).
