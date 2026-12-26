# Segment card: cleveland-erie-s01 (whole-leg 20×5 km summary, s01–s08)

Covers `cleveland-erie` (**152.30 km**, 8 segments `s01–s08` × `±2.5 km` lateral) with `s01` owning `cleveland` (`cleveland.hero.glb`) and `s08` checking the arrival approach seam to `erie`.
Values are marked **measured**, **mapped**, or **estimated**. Screenshots were inspected under `/tmp/tol-eri-shots/` and are never committed.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `cleveland-erie-s01` .. `s08` (`P1`) |
| Line & Stations | `cleveland` → `erie` (`cleveland-erie`) |
| Track Range & Width | `0.00–152.30 km` (`±2.5 km` lateral; `±0.5 km` interior overlap) |
| Owned Station(s) / Arrival Seam | Owned: `cleveland` (`s01`) · Arrival seam only: `erie` (`s08`) |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88, **measured**); `scape.ts`: AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `@refine-tol-eri` · `feat/refine-tol-cle-eri` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / PR / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station (`cleveland`)** | `pass` | mapped / measured | `cleveland.hero.glb` `55.2 KB` (`10.2 KB` gz, `4,164` tris, `11` draws, `0` embedded images); photo-backed `amtrak-nec` signage | `check:station-heroes` PASS |
| 2 | **Roads** | `pass` | mapped | **5,776** road slices (`100%` explicit OSM widths across all 8 segments), **114** `BRIDGE=128` grade-separated road bridges, `155` level crossings, `gradeSeparatedRoadsOnly: true` | `roadMetrics.test.ts` (PR #585 outer-curb signal poles) **5/5 PASS** |
| 3 | **Bridges & Tunnels** | `fixed` | mapped / measured | Grand River Viaduct (`46860 m`) had protruding flat transverse spandrel tie beams below the arch soffit; Ashtabula River Arch (`87008 m`) had visible 10-step rectangular `box()` spandrel masonry stair-steps. Pier-arch overlap cleanly envelopes springing (wider in X, zero z-fighting) | Updated `cleveland_erie_landmarks.py`: `segs=20` smooth barrel arches, recessed Grand River tie beams, and smooth trapezoidal `add_spandrel_fill()` walls on Ashtabula; rebuilt via Blender 5.3 + Meshopt (`18.0 KB` & `13.8 KB` raw) |
| 4 | **Environment Detail** | `pass` | mapped | `buildingTags: true`, `farBlocked()` active, `6,830` buildings across leg (`s04` 58% tagged, `s02` 44.9%) | Zero fake filler blocks |
| 5 | **Asset Hygiene** | `pass` | measured | 3 Meshopt leg landmarks (`chagrin` 16.8 KB, `grand-river` 18.0 KB, `ashtabula` 13.8 KB raw; 3 draws each, 0 images), lazy imports only, leg bundle `3.82 MB` (cap `40 MB`), Initial JS `494.7 KB` gz | `check:budgets` & `check:release` PASS |
| 6 | **Terrain Calibration** | `pass` | measured / estimated | `check:heights`: `78` places, median diff **`0.8 m`** (max `12.2 m`), `0` voids, `0` cliff spikes in `scape.ts` | Marked `scape.ts` **estimated** (AWS Terrain Tiles) |

## 3. Per-Segment Slice Summary (`verifySegment.mjs` + `suspects.mjs`)

| Segment | Range (km) | Defects / Warn | Roads (100% width) | `BRIDGE=128` | Level Cross | Buildings (OSM tags) | Suspects | Notes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `s01` | `0–20` | `0 / 3` | 2,060 | 54 | 9 | 1,468 (`14.1%`) | 59 | `cleveland` owned; 1 low underpass warning |
| `s02` | `20–40` | `0 / 2` | 1,583 | 29 | 23 | 2,054 (`44.9%`) | 29 | Chagrin River Bridge (`28.91 km`) |
| `s03` | `40–60` | `0 / 3` | 577 | 9 | 24 | 1,028 (`5.4%`) | 15 | Grand River Viaduct (`46.86 km`, **fixed**) |
| `s04` | `60–80` | `0 / 2` | 316 | 4 | 20 | 826 (`58.0%`) | 13 | Geneva / Madison |
| `s05` | `80–100` | `0 / 2` | 279 | 4 | 22 | 434 (`2.5%`) | 9 | Ashtabula River Arch (`87.01 km`, **fixed**) |
| `s06` | `100–120` | `0 / 2` | 155 | 1 | 23 | 196 (`5.1%`) | 20 | Conneaut Creek gorge |
| `s07` | `120–140` | `0 / 2` | 303 | 1 | 22 | 203 (`13.8%`) | 11 | Girard / Fairview |
| `s08` | `140–152.3` | `0 / 2` | 503 | 12 | 12 | 621 (`41.4%`) | 17 | `erie` arrival seam |
| **Total** | **152.30 km** | **`0` defects** | **5,776** | **114** | **155** | **6,830** | **173** | **`0` `thing-in-train`, `0` `land-over-rail`** |

## 4. Key Suspicious Places & Verdicts

| Place (km & side) | Kind | Verdict | Notes |
| --- | --- | --- | --- |
| `46.80–46.93 km` ±57 m | `land-step` | `right as drawn` | Real 3DEP Grand River gorge walls (~30 m drop) |
| `87.03 km` ±33 m | `land-step` | `right as drawn` | Real 3DEP Ashtabula River gorge walls |
| `108.85–108.94 km` ±33 m | `land-step` | `right as drawn` | Real 3DEP Conneaut Creek gorge walls |
| `46.86 km` (Grand River) | eye (PR #609) | `fixed` | Recessed transverse tie beams & upgraded barrel arches to `segs=20`; piers cleanly envelop arch springing with zero z-fighting |
| `87.01 km` (Ashtabula) | eye (PR #609) | `fixed` | Replaced 10 stepped `box()` spandrels with smooth trapezoidal `add_spandrel_fill()` mesh (`segs=20`) |
| `45.26 km` right 27 m | `street-cut-by-line` | `follow-up` | Single class-6 road split; requires whole-leg rebake with Geofabrik extract |
