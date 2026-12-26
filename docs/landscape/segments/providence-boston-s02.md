# Segment card: providence-boston-s02

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `providence-boston-s02` (`P2`) |
| Line & Stations | `providence` → `boston-south` (`providence-boston`) |
| Track Range & Width | `20.00–40.00 km` (`±2.5 km` lateral; inspect `19.50–40.50 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `pvd-bos` · `feat/pvd-bos-re-refine` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | — | Open-line segment (Mansfield / Sharon passed without stop). | — |
| 2 | **Roads** | `fixed` | mapped | Previously `0` `BRIDGE=128` flags on `52` motorway/trunk segments. | Rebaked via `rebakeLeg.mjs` → `BRIDGE=128`: `0 → 9` (`0.8%`), `roads`: `1056 → 1073`, `house-on-street`: `33 → 2`. |
| 3 | **Bridges & Tunnels** | `fixed` | mapped | Both mapped rail bridges at km 24.32 (`18 m`) and km 26.45 (`7 m`) were solid embankments (`bridge-as-bank`). | Rebake opened both water crossings (`water`: `0 → 2`, `bridge-as-bank`: `2 → 0`). Zero low clearances. |
| 4 | **Environment Detail** | `fixed` | mapped | OSM building tags were `0.6%` (`20`). | Rebaked `towns.ts` → `4645` buildings, OSM tags `30.6%` (`1423`), roof tags `4.2%`, `house-on-street`: `33 → 2`. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; `41` oversized boxes within 600 m (largest `127.5×121.5×9 m` at km 28.33). | Within all caps. |
| 6 | **Terrain Calibration** | `pass` | 3dep / estimated | `0` voids, `0` cliff spikes, max rail grade `9 ‰`. | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment providence-boston-s02` | 3 warnings | 2 warnings | `0` defects (`BRIDGE=128` warning cleared) |
| `suspects.mjs --line providence` (s02 slice) | 54 | 23 | `-31 (-57.4%)` |
| `house-on-street` (s02) | 33 | 2 | `-31 (-93.9%)` |
| `bridge-as-bank` (s02) | 2 | 0 | `-2 (100% cleared)` |
| `BRIDGE=128` roads (s02) | 0 | 9 | `+9` |
| OSM building tags (s02) | 0.6% (20) | 30.6% (1423) | `+30.0 pp` |
| Water crossings (s02) | 0 | 2 | `+2` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 24.32, +0 m (`41.98526,-71.25353`) | 3 | `bridge-as-bank` 18 m | OSM rail bridge / 3DEP | `fixed` | Rebake opened water crossing (`[-10, 8]`, `h=-7.5 m`). |
| 2 | km 26.45, +0 m (`42.00198,-71.24174`) | 3 | `bridge-as-bank` 7 m | OSM rail bridge / 3DEP | `fixed` | Rebake opened water crossing (`[-3.5, 3.5]`, `h=-3.5 m`). |

## 5. Follow-Ups & Boundary Handoff

- **Boundary (`39.50–40.50 km`):** Clean handoff to `s03` (Sharon → Canton Viaduct).
