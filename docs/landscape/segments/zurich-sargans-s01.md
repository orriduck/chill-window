# Segment card: zurich-sargans-s01

Workflow and pass bars: [`corridor-segment-refine`](../../../.agents/skills/corridor-segment-refine/SKILL.md). Area card: [`zurich-hb.md`](../areas/zurich-hb.md).
Every value is **measured**, **mapped** or **estimated**.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `zurich-sargans-s01` (`P3`) |
| Line & Stations | `zurich-hb` → `sargans` (`zurich-sargans`) |
| Track Range & Width | `0–20 km` (`±2.5 km` lateral; inspect `0–20.5 km`) |
| Owned Station(s) / Arrival Seam | Owned: `zurich-hb` · Arrival seam only: — |
| Terrain / Height Source | Beside the line to 42 m: swissALTI3D, **measured** (LN02). Station disk: swissALTI3D, **measured**. Beyond both: AWS Terrain Tiles, **estimated** |
| Worker / Branch / PR | Scytale · `chen-zurich-segment-s01` · `#610` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / PR / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station** | `pass` | measured, mapped | Hero, kit, arch and signage are there; the station was finished before | None |
| 2 | **Roads** | `fixed` | mapped; width by class where the map has none | All streets had the width of their class, so 238 rows were houses in a street | `roads.widths: mapped`, farm tracks within 160 m, crossings baked again. Left: streets on a slope, section 5 |
| 3 | **Bridges & Tunnels** | `fixed` | mapped, measured | Bridge flags were missing. Low sun lit the walls and rails inside the covers at 2.7 to 4.7 km | Bridge flags baked. The bore casts a shadow since #614 |
| 4 | **Environment Detail** | `fixed` | mapped; colours **estimated** | Roofs had no shape from the map; two fences stood side by side at 14 to 18 km | `buildingTags`, look `zurichsee`; the general fence gives way to the measured edge |
| 5 | **Asset Hygiene** | `pass` | measured | No new asset. 27 large plain halls within 600 m | Follow-up |
| 6 | **Terrain Calibration** | `fixed` | measured to 42 m, else **estimated** | Measured ground ended at 13.8 km. PR #609 hid it from 9.9 km on | Strip goes to 20.6 km, and stands past the station disk again |

## 3. Before / After Metrics

Before is `main` at `5eb4995a` (after PR #609).

| Metric / Gate | Before | After | Delta / Verdict |
| --- | ---: | ---: | --- |
| `verifySegment.mjs` | | 0 defects, 5 warnings | `warn`, section 4 |
| Inspector, 0 to 20.5 km | 365 | 239 | −126 |
| Inspector, whole leg | 2,013 | 1,527 | −486 |
| `house-on-street`, segment | 238 | 134 | −104 |
| `house-in-land`, segment | 8 | 17 | +9: the measured slope is steeper than the old land; section 4 |
| `thing-in-train` / `land-over-rail` | 0 / 0 | 0 / 0 | ok |
| `npm run check:heights` | | rail 84.6 m, ground 94.7 m | `ok` |
| `corridorCheck.mjs --levels` | | | `n/a` |
| `npm run check:budgets` | | pass | within caps |
| `verify:route-stability` (six fixed places, one at Zürich HB; MacBook Pro, display on) | | 44.9 to 45.0 fps, p95 33.4 ms, 0 hitches | 45 fps held |
| Ride sweep, each 1 km, noon and `--hour 17.8` | 0 errors | 0 errors | sheets opened |

## 4. Suspicious Places

The second source is the aerial photo beside each close-up. Past about 15 km its place is off, so there the verdict rests on the map and the measured ground.

| No. | Place (km & side) | Lens | Rule or Eye Finding | Second Source | Verdict | Fix or Follow-up |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | 14 to 18, both | 4 | Two fences side by side | Pictures of the ride | `fixed` | `isThroughTrackside` |
| 2 | 9.9 to 20.6, both | 6 | Measured ground not drawn after PR #609 | Land height at 28 m, up to 6 m off | `fixed` | `applyStationKitFlatten`, test in `cityCutting.test.ts` |
| 3 | 4.75 right | 2 | Seestrasse breaks at the portal and climbs 85 % | Photo: the street runs on beside the portal | `fixed` (#614) | `levelStreet` goes level over a notch, and over a short hole beside a cover |
| 4 | 13.50 right | 2 | Tischenloostrasse tilts above the wall | Photo: level beside the line | `fixed` (#612) | `levelStreet` |
| 5 | 19.24 right | 2 | 14 m of a street are missing close to the line | Map: the street goes on | `fixed` (#614) | `beside_bed` |
| 6 | 15.98 right | 2 | A service road climbs the bank | Map and measured ground | `follow-up` | Streets on a slope |
| 7 | 13.06 and 13.16 left | 4, 5 | Large halls stand 9 to 10 m in the slope | Photo: a sewage plant with open basins, and a car park | `wrong map data` | The map tags the plant as one building |
| 8 | 12.75 right | 4 | A house corner hangs 2.6 m behind the wall | Close-up: the base wall ends above the land at one corner, low behind the wall | `follow-up` | Base walls of `LegTowns.ts` on a steep slope |
| 9 | 11.71, 11.76, 13.45, 17.66 and 20.15 | 4 | The land covers 7 to 14 m of a house | Measured slope | `right as drawn` | The houses stand in the slope; no roof is covered |
| 10 | 11.39 left | 2 | A street stops at the line and goes on behind it | A subway joins the two ends in the picture | `right as drawn` | None |
| 11 | 12.61 left | 2 | A street hangs 1.6 m over the land | The gap does not show from the window | `right as drawn` | None |
| 12 | 11.11 left | 3 | The footbridge Kronenbachweg ends 3.6 m over the land | Close-up: a steep earth ramp | `follow-up` | Bridge ends, shared |
| 13 | 12.22 right | 2 | 45 m of a street are missing | Close-up and photo: the street is whole | `right as drawn` | None |

Not looked at one by one: the other rows, most of them houses 1 to 5 m in a street more than 100 m from the line.

## 5. Follow-Ups & Boundary Handoff

- **Boundary note for `s02`:** the measured strip ends at 20.6 km, 0.6 km into `s02`. Raise `trackside.toM` there and bake with `rebakeLeg.mjs --steps trackside`.
- **Streets on a slope (shared code, one change for all):** `buildTownRoad` puts both edges of a street on the land. Beside a wall or a portal the street then tilts, breaks or climbs too much. Close to the line, the rule for the track bed cuts it (19.24 km). It needs a level cross-section with its own height along the street, and a wall or bank to the land.
- **Roofs of the kit, 0 to 10.5 km (shared code):** the pink tiles are red-brown since #614. A kit cannot take a regional look yet.
- **Leftover pass (#614):** the inspector shows 222 before and 115 after for 0 to 20 km; houses in a street went from 130 to 28.
- **Large halls:** the sewage plant of Thalwil and 26 other large footprints are plain boxes.
- **Land beyond 42 m:** AWS Terrain Tiles. A 2 m source for `scape.ts` does not exist yet.
