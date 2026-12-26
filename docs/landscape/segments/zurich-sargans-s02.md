# Segment card: zurich-sargans-s02

Workflow and pass bars: [`corridor-segment-refine`](../../../.agents/skills/corridor-segment-refine/SKILL.md). Segment before: [`zurich-sargans-s01.md`](zurich-sargans-s01.md).
Every value is **measured**, **mapped** or **estimated**.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `zurich-sargans-s02` (`P3`) |
| Line & Stations | `zurich-hb` → `sargans` (`zurich-sargans`) |
| Track Range & Width | `20–40 km` (`±2.5 km` lateral; inspect `19.5–40.5 km`) |
| Owned Station(s) / Arrival Seam | Owned: — · Arrival seam only: — |
| Terrain / Height Source | Beside the line to 220 m: swissALTI3D, **measured** (LN02). Beyond: AWS Terrain Tiles, **estimated** |
| Worker / Branch / PR | Scytale · `zurich-sargans-km20-40` · `#612` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / PR / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `n/a` | | No stop in this segment | |
| 2 | **Roads** | `fixed` | mapped | Streets on a slope tilted or broke | `levelStreet`: nearly level, on a stone wall |
| 3 | **Bridges & Tunnels** | `fixed` | mapped, measured | Four paths under the line lay below the lake and showed as ponds with a street in them | `keepDry` in `crossings.ts` |
| 4 | **Environment Detail** | `pass` | mapped; colours **estimated** | Houses 1 to 10 m in a street, most of them more than 60 m from the line | Follow-up |
| 5 | **Asset Hygiene** | `pass` | measured | No new asset. 66 large plain halls within 600 m | Follow-up |
| 6 | **Terrain Calibration** | `fixed` | measured to 220 m, else **estimated** | The land beside the line was a coarse, estimated grid | `openGround`, 19.9 to 41 km |

## 3. Before / After Metrics

Before is `main` at `35a7601b` (after PR #610).

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs` | | 0 defects, 4 warnings | `warn`, as before |
| Inspector, 20 to 40 km | 512 | 474 | −38 |
| Inspector, whole leg | 1,527 | 1,390 | −137 |
| `street-too-steep`, segment | 82 | 68 | −14 |
| `street-in-air`, segment | 14 | 4 | −10; a street on a wall that reaches the land no longer counts |
| `street-gap`, segment | 43 | 31 | −12 |
| `street-under-land`, segment | 16 | 20 | +4, at most 0.9 m |
| `thing-in-train` / `land-over-rail` | 0 / 0 | 0 / 0 | ok |
| `ground.ts`, gzip, on demand | 0 | 27 KB | no change of the station packs |
| `verify:route-stability` | | not measured | other work loaded the machine |
| Ride sweep, noon and `--hour 17.8` | | 0 errors | sheets opened |

## 4. Suspicious Places

| No. | Place (km & side) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | 23.72, 27.11, 27.87 and 31.36 | 3 | A path under the line lies 0.8 to 3 m below the lake | Close-up of 23.75 and 27.11: a pond with a street in it | `fixed` | `keepDry`. Three of these tunnels were then lower than a person. Since #614 they are closed subways with stair houses (`closedSubways`) |
| 2 | 25.5 right | 2 | The lake street tilts with the slope | Close-up | `fixed` | `levelStreet` |
| 3 | 31.11 and 29.8 right | 2 | A street breaks above the line | Close-up | `fixed` | `levelStreet` |
| 4 | 31.14 right | 2 | A service street lies on a cliff of 250 % | Measured ground | `fixed` (#614) | The street ends at the foot of the cliff (`CLIFF_M`) |
| 5 | 22.20 and 36.05 right | 4 | A large house stands 8 to 11 m in a service street | Close-up: a service street runs into the box of the house | `follow-up` | A house is drawn as the box around its outline |

Not looked at one by one: the other rows, most of them houses 1 to 5 m in a street more than 60 m from the line.

## 5. Follow-Ups & Boundary Handoff

- **Boundary note for `s03`:** the measured ground is full to 40.6 km and ends at 41 km. Raise `openGround.toM` and bake with `rebakeLeg.mjs --steps ground`.
- **Houses in a street:** #614 cuts L shapes into boxes and moves houses off the asphalt. Of 294 rows, 42 are left, 18 of them within 150 m of the line, where the map stays as it is.
- **Large halls:** 66 large footprints are plain boxes.
- **Land beyond 220 m:** AWS Terrain Tiles.
