# Segment card: penn-new-haven-s01 (whole-leg 20×5 km summary, s01–s06)

Covers `penn-new-haven` (**120.77 km**, 6 segments `s01–s06` × `±2.5 km` lateral) with `s01` owning `new-york-penn` and `s06` checking the arrival approach seam to `new-haven-union`.
Values are marked **measured**, **mapped**, or **estimated**. Screenshots are inspected under `/tmp/nec-s-shots/` and are never committed.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `penn-new-haven-s01` .. `s06` (`P2`) |
| Line & Stations | `new-york-penn` → `new-haven-union` (`penn-new-haven`) |
| Track Range & Width | `0.00–120.77 km` (`±2.5 km` lateral; `±0.5 km` interior overlap) |
| Owned Station(s) / Arrival Seam | Owned: `new-york-penn` (`s01`) · Arrival seam only: `new-haven-union` (`s06`) |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88, **measured**); `scape.ts`: AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `@refine-tol-eri` · `feat/refine-penn-nhv-pvd` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / PR / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station (`new-york-penn`)** | `pass` | mapped / measured | Owned hero & signage clean; `check:station-heroes` PASS | Verified |
| 2 | **Roads** | `pass` | mapped | **20,185** road slices (`100%` explicit OSM widths across all 6 segments), **639** `BRIDGE=128` grade-separated road bridges, `4` level crossings, `gradeSeparatedRoadsOnly: true` | `roadMetrics.test.ts` (PR #585 outer-curb signal poles) PASS |
| 3 | **Bridges & Tunnels** | `pass` | mapped / measured | Hell Gate / East River (`11.56 km`), Housatonic River (`101.80 km`); 17 `bridge-as-bank` rows on elevated NYC/CT viaducts | `follow-up` for whole-leg Geofabrik rebake |
| 4 | **Environment Detail** | `pass` | mapped | `buildingTags: true`, `looks: [nec_metro, new_england, nec_metro]`, **61,252** buildings across leg | `s06` 62.8% tagged |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports only, leg bundle `4.09 MB` (cap `40 MB`), Initial JS `494.7 KB` gz | `check:budgets` & `check:release` PASS |
| 6 | **Terrain Calibration** | `fixed` | measured / estimated | Repaired **8** isolated Terrarium coastal void/ringing spike cells in `scape.ts` (`r507` `-119.5 m`, `r552` `-76.5 m`, `r614` `-41.5 m`). `check:heights`: `60` places, median diff **`2.1 m`** (`ok`) | Smooth neighbor interpolation in `src/generated/lines/penn-new-haven/scape.ts` |

## 3. Per-Segment Slice Summary (`verifySegment.mjs` + `suspects.mjs`)

| Segment | Range (km) | Defects / Warn | Roads (100% width) | `BRIDGE=128` | Level Cross | Buildings (OSM tags) | Suspects | Notes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `s01` | `0–20` | `0 / 4` | 3,750 | 209 | 4 | 16,127 (`5.0%`) | 535 | `new-york-penn` owned; Hell Gate / Bronx |
| `s02` | `20–40` | `0 / 4` | 3,917 | 97 | 0 | 11,131 (`26.3%`) | 253 | New Rochelle / Rye |
| `s03` | `40–60` | `0 / 4` | 3,752 | 90 | 0 | 10,066 (`15.5%`) | 373 | Stamford / Darien (`scape.ts` voids repaired) |
| `s04` | `60–80` | `0 / 3` | 2,479 | 33 | 0 | 9,361 (`22.2%`) | 183 | Norwalk / Westport |
| `s05` | `80–100` | `0 / 4` | 3,903 | 169 | 0 | 10,461 (`11.6%`) | 293 | Bridgeport / Stratford |
| `s06` | `100–120.77` | `0 / 4` | 2,384 | 41 | 0 | 4,106 (`62.8%`) | 88 | Housatonic River; `new-haven-union` seam |
| **Total** | **120.77 km** | **`0` defects** | **20,185** | **639** | **4** | **61,252** | **1,725** | **`0` `thing-in-train`, `0` `land-over-rail`** |
