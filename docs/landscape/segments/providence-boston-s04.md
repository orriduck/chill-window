# Segment card: providence-boston-s04

Workflow & pass bars: [`.agents/skills/corridor-segment-refine/SKILL.md`](../../../.agents/skills/corridor-segment-refine/SKILL.md).
Values marked **measured**, **mapped**, or **estimated**. No screenshots or `.verify/` outputs committed to git.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `providence-boston-s04` (`P2`) |
| Line & Stations | `providence` → `boston-south` (`providence-boston`) |
| Track Range & Width | `60.00–69.94 km` (`±2.5 km` lateral; inspect `59.50–69.94 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: `boston-south` |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88) · LiDAR interchange: `boston-south.out.json.gz` · Land (`scape.ts`): AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `pvd-bos` · `feat/pvd-bos-re-refine` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** (`boston-south`) | `pass` | mapped | Arrival seam only (not modified): hero GLB `377 KB`, kit/terrain/arch present, photo-backed signage (`boston-south-hub`). | `corridorCheck.mjs providence-boston --levels boston-south`: `0` raw sharp steps, `0` below `4.6 m` (`min 4.75 m`). |
| 2 | **Roads** | `fixed` | mapped | `46` motorway/trunk segments in slice (I-93 / South Bay cut handled by `boston-south` kit LiDAR levels). `house-on-street` dropped dramatically. | Rebaked `roads.ts`: `1930 → 1957` rows, `house-on-street`: `328 → 29`. |
| 3 | **Bridges & Tunnels** | `pass` | mapped / LiDAR | `13` profile tunnels (South Bay / Back Bay covers, city roof not mountain bore). Zero low clearances in `boston-south` LiDAR check (`min 4.75 m`). | Verified clean via `corridorCheck.mjs`. |
| 4 | **Environment Detail** | `fixed` | mapped | OSM building tags were `10.8%` (`817`). | Rebaked `towns.ts` → `8571` buildings, OSM tags `23.3%` (`1995`), roof tags `14.1%`, `house-on-street`: `328 → 29`, `house-in-land`: `10 → 7`. |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports clean; `99` oversized boxes within 600 m (down from `110`). | Within all caps. |
| 6 | **Terrain Calibration** | `pass` | 3dep / LiDAR / estimated | `0` voids, `0` cliff spikes. `1` `land-step` at km 69.75 (`-57 m` left, inside Boston South station frame edge). | `scape.ts` remains AWS Terrain Tiles (**estimated**). |

## 3. Before / After Metrics

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs --segment providence-boston-s04` | 3 warnings | 3 warnings | `0` defects |
| `suspects.mjs --line providence` (s04 slice) | 413 | 111 | `-302 (-73.1%)` |
| `house-on-street` (s04) | 328 | 29 | `-299 (-91.2%)` |
| `house-in-land` (s04) | 10 | 7 | `-3 (-30.0%)` |
| `corridorCheck.mjs --levels boston-south` | 0 steps / 0 < 4.6 m | 0 steps / 0 < 4.6 m | `min 4.75 m` (`ok`) |
| OSM building tags (s04) | 10.8% (817) | 23.3% (1995) | `+12.5 pp` |

## 4. Suspicious Places

| No. | Place (km & side; lat/lon) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | km 69.75, -57 m (`42.34868,-71.05771`) | 6 | `land-step` 7.3 m | Boston South seawall / Fort Point edge | `follow-up` | At arrival seam edge inside `boston-south` kit ownership. |
| 2 | km 67.16, -39 m (`42.32748,-71.06528`) | 4 | `house-on-street` 11.3 m | South End / Ink Block service street | `follow-up` | Residual after automated `legtowns.py` wing-cut & trim. |

## 5. Follow-Ups & Boundary Handoff

- **Arrival seam (`boston-south`):** Verified clean via `corridorCheck.mjs`; no edits to `boston-south` hero/signage.
