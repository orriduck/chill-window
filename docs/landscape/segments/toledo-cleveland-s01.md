# Segment card: toledo-cleveland-s01 (whole-leg 20×5 km summary, s01–s09)

Covers `toledo-cleveland` (**172.02 km**, 9 segments `s01–s09` × `±2.5 km` lateral) with `s01` owning `toledo` (`toledo.hero.glb`) and `s09` checking the arrival approach seam to `cleveland`.
Values are marked **measured**, **mapped**, or **estimated**. Screenshots were inspected under `/tmp/tol-eri-shots/` and are never committed.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `toledo-cleveland-s01` .. `s09` (`P1`) |
| Line & Stations | `toledo` → `cleveland` (`toledo-cleveland`) |
| Track Range & Width | `0.00–172.02 km` (`±2.5 km` lateral; `±0.5 km` interior overlap) |
| Owned Station(s) / Arrival Seam | Owned: `toledo` (`s01`) · Arrival seam only: `cleveland` (`s09`) |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88, **measured**); `scape.ts`: AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `@refine-tol-eri` · `feat/refine-tol-cle-eri` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / PR / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station (`toledo`)** | `pass` | mapped / measured | `toledo.hero.glb` `92.8 KB` (`13.1 KB` gz, `7,824` tris, `11` draws, `0` embedded images); photo-backed `amtrak-nec` signage | `check:station-heroes` PASS |
| 2 | **Roads** | `pass` | mapped | **6,995** roads (`100%` explicit OSM widths across all 9 segments), **137** `BRIDGE=128` grade-separated road bridges, `200` level crossings, `gradeSeparatedRoadsOnly: true` | `roadMetrics.test.ts` (PR #585 outer-curb signal poles) **5/5 PASS** |
| 3 | **Bridges & Tunnels** | `fixed` | mapped / measured | Maumee River Swing (`1070 m`), Sandusky Bay Bascule (`65764 m`), Cuyahoga Iron Curtain (`170784 m`) landmarks cleanly seated; riparian shrub near Cuyahoga left truss edge confirmed in `cuyahoga-front.png` & `cuyahoga-side.png` | Added `9.5 m` rail-clearance guard in `src/world/water/ShoreDressing.ts` and widened `cuyahoga-river-iron-curtain` exclusion (`64×18 m`) in `toledo-cleveland/landmarks.ts` |
| 4 | **Environment Detail** | `pass` | mapped | `buildingTags: true`, `farBlocked()` active, `13,926` buildings across leg (`s08` 80.6% tagged; `s04` 8.9% rural/industrial) | Zero fake filler blocks; riparian clearance verified in AFTER WebGPU close-ups |
| 5 | **Asset Hygiene** | `pass` | measured | 3 Meshopt leg landmarks, lazy imports only in `src/generated/lines/index.ts`, leg bundle `3.27 MB` (cap `40 MB`), Initial JS `494.7 KB` gz | `check:budgets` & `check:release` PASS |
| 6 | **Terrain Calibration** | `pass` | measured / estimated | `check:heights`: `88` places, median diff **`0.5 m`** (max `13.3 m`), `0` voids, `0` cliff spikes in `scape.ts` | Marked `scape.ts` **estimated** (AWS Terrain Tiles) |

## 3. Per-Segment Slice Summary (`verifySegment.mjs` + `suspects.mjs`)

| Segment | Range (km) | Defects / Warn | Roads (100% width) | `BRIDGE=128` | Level Cross | Buildings (OSM tags) | Suspects | Notes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `s01` | `0–20` | `0 / 3` | 368 | 3 | 28 | 789 (`16.3%`) | 10 | `toledo` owned; Maumee Swing Bridge (`1.07 km`) |
| `s02` | `20–40` | `0 / 2` | 191 | 2 | 39 | 406 (`26.4%`) | 3 | Rural flatlands |
| `s03` | `40–60` | `0 / 3` | 521 | 8 | 26 | 435 (`17.2%`) | 12 | Fremont / Sandusky approach |
| `s04` | `60–80` | `0 / 3` | 804 | 15 | 18 | 3,036 (`8.9%`) | 45 | Sandusky Bay Bascule (`65.77 km`) |
| `s05` | `80–100` | `0 / 2` | 525 | 17 | 23 | 281 (`28.5%`) | 13 | Huron / Vermilion |
| `s06` | `100–120` | `0 / 4` | 577 | 7 | 26 | 2,544 (`37.1%`) | 37 | Lorain / Amherst |
| `s07` | `120–140` | `0 / 2` | 1,237 | 16 | 23 | 2,911 (`9.2%`) | 81 | Elyria (`house-on-street: 27`, `street-too-steep: 24`) |
| `s08` | `140–160` | `0 / 2` | 1,538 | 54 | 23 | 2,809 (`80.6%`) | 73 | Berea / Lakewood (`bridge-end-in-air: 3`) |
| `s09` | `160–172.02` | `0 / 3` | 1,268 | 15 | 0 | 715 (`22.8%`) | 41 | Cuyahoga Iron Curtain (`170.78 km`), `cleveland` seam |
| **Total** | **172.02 km** | **`0` defects** | **7,029** | **137** | **206** | **13,926** | **315** | **`0` `thing-in-train`, `0` `land-over-rail`** |

## 4. Key Suspicious Places & Verdicts

| Place (km & side) | Kind | Verdict | Notes |
| --- | --- | --- | --- |
| `1.07 km`, `65.77 km`, `170.78 km` on line | `bridge-as-bank` | `right as drawn` | Dedicated Blender 5.3 landmark spans over Maumee, Sandusky Bay, and Cuyahoga River |
| `170.75 km` left truss edge | eye (PR #620) | `fixed` | `ShoreDressing.ts` placed `ShoreBushes` inside Cuyahoga truss lip via Cleveland `stationKitBanks()`; cleared by `9.5 m` rail-clearance guard + widened `64×18 m` landmark exclusion |
| `151.24–151.28 km`, `130.96 km` | `street-in-water` | `follow-up` | Rocky River / Black River shoreline streets near measured water planes (requires whole-leg rebake with Geofabrik Ohio extract) |
| `152.54 km`, `77.41 km` | `bridge-end-in-air` | `follow-up` | Elevated highway bridge approaches past rail corridor |
