# Segment card: zurich-sargans-s03

Workflow and pass bars: [`corridor-segment-refine`](../../../.agents/skills/corridor-segment-refine/SKILL.md). Segment before: [`zurich-sargans-s02.md`](zurich-sargans-s02.md).
Every value is **measured**, **mapped** or **estimated**.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `zurich-sargans-s03` (`P3`) |
| Line & Stations | `zurich-hb` → `sargans` (`zurich-sargans`) |
| Track Range & Width | `40–60 km` (`±2.5 km` lateral; inspect `39.5–60.5 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Beside the line to 220 m: swissALTI3D, **measured** (LN02). Beyond: AWS Terrain Tiles, **estimated** |
| Worker / Branch / PR | Scytale · `zurich-sargans-km40-60` · `#614` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / PR / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | | No stop in this segment | |
| 2 | **Roads** | `fixed` | mapped | Streets stopped for 10 to 50 m: short ways of the map were dropped, and a street that touches the clearance of the bed was cut | `LINK_M` and `beside_bed` in `legroads.py` |
| 3 | **Bridges & Tunnels** | `fixed` | measured | A made hill with a V notch stood over the tunnel of Ziegelbrücke | `hillOverBore` in `legScape.ts` |
| 4 | **Environment Detail** | `fixed` | mapped; river widths: Linth mapped, Wägitaler Aa **estimated** | 304 houses of another stretch within 150 m of the line, one in the Linth. No water in the Linth. Houses in streets | `standHouse`; `towns.rivers`; wings and `off_streets` in `legtowns.py` |
| 5 | **Asset Hygiene** | `pass` | | No new asset. 42 large plain halls within 600 m | Follow-up |
| 6 | **Terrain Calibration** | `fixed` | measured to 220 m, else **estimated** | The land was a coarse, estimated grid. A byte of `ground.ts` ended at 12.7 m near the line, which cut slopes flat | `openGround` to 61 km; `curve` |

## 3. Before / After Metrics

Before is `main` at `5514751a` (after PR #612).

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs` | 0 defects, 4 warnings | 0 defects, 4 warnings | `warn`, as before |
| Inspector, 40 to 60 km | 186 | 69 | −117 |
| `house-on-street`, segment | 120 | 17 | −103 |
| `street-gap`, segment | 14 | 3 | −11 |
| `street-too-steep`, segment | 32 | 28 | −4 |
| `street-in-air`, segment | 2 | 3 | +1, a street bridge over the Linth |
| `street-under-land`, segment | 6 | 8 | +2, at most 0.2 m |
| `thing-in-train` / `land-over-rail` | 0 / 0 | 0 / 0 | ok |
| `verify:route-stability` | | not measured | other work loaded the machine |

## 4. Suspicious Places

| No. | Place (km & side) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | 57.85 left, 57.97 left | 4 | A three-storey house beside the bed, another in the Linth | Photo and map of swisstopo: no house | `fixed` | The house belongs to another stretch of the bend |
| 2 | 57.45 to 57.74 | 3 | The hill over the tunnel has a notch, and a street hangs in it | Map: a slope that falls to the right | `fixed` | `hillOverBore` |
| 3 | 57.34 to 57.38 right | 2 | The main street stops for 50 m | Map: it runs on beside the line | `fixed` | `beside_bed` |
| 4 | 56.0 to 58.0 right | 4 | A dry trench beside the line | Photo: the Linth | `fixed` | `towns.rivers` |
| 5 | 47.5 right | 6 | A bank 8 m high beside the line | Map: the knoll "Büel" | `real` | |
| 6 | 56.48 left | 6 | The land jumps by 6.5 m | Map: a rock face | `real` | |
| 7 | 53.31 right | 4 | A hall of 73 x 44 m stands 20 m in a yard street | Photo: the street ends at the hall | `real` | |

## 5. Follow-Ups & Boundary Handoff

- **Boundary note for `s04`:** the measured ground is full to 60.8 km and ends at 61 km. The Linth ends at 60 km (`riversToM`), and Lake Walen starts at 58.6 km.
- **Large halls:** 42 large footprints are plain boxes.
- **Yard of Ziegelbrücke, 56.2 to 57.4 km:** the real yard has up to ten tracks. The game draws two.
