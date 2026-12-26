# Segment card: new-haven-providence-s01 (whole-leg 20×5 km summary, s01–s09)

Covers `new-haven-providence` (**182.02 km**, 9 segments `s01–s09` × `±2.5 km` lateral) with `s01` owning `new-haven-union` and `s09` checking the arrival approach seam to `providence`.
Values are marked **measured**, **mapped**, or **estimated**. Screenshots are inspected under `/tmp/nec-s-shots/` and are never committed.

## 1. Segment Metadata

| Field | Value |
| --- | --- |
| Segment ID & Priority | `new-haven-providence-s01` .. `s09` (`P2`) |
| Line & Stations | `new-haven-union` → `providence` (`new-haven-providence`) |
| Track Range & Width | `0.00–182.02 km` (`±2.5 km` lateral; `±0.5 km` interior overlap) |
| Owned Station(s) / Arrival Seam | Owned: `new-haven-union` (`s01`) · Arrival seam only: `providence` (`s09`) |
| Terrain / Height Source | Crossings: `3dep` (USGS 3DEP 1 m, NAVD88, **measured**); `scape.ts`: AWS Terrain Tiles (**estimated**) |
| Worker / Branch | `@refine-tol-eri` · `feat/refine-penn-nhv-pvd` |

## 2. Six-Lens Audit & Fix Checklist

| # | Lens | Status | Data Basis | Key Findings | Fix / PR / Follow-up |
| --- | --- | --- | --- | --- | --- |
| 1 | **Station (`new-haven-union`)** | `pass` | mapped / measured | `new-haven-union.hero.glb` `172.1 KB` (`30.8 KB` gz, `16,812` tris, `9` draws, `0` embedded images) | `check:station-heroes` PASS |
| 2 | **Roads** | `fixed` | mapped | **10,000** road rows (`9,876 → 10,000`, `100%` explicit OSM widths across all 9 segments), `22` level crossings (identical `levelM`), `gradeSeparatedRoadsOnly: true`. **`BRIDGE=128` count: `0 → 242`** (rebaked via `legroads.py` from CT+RI Geofabrik extracts, preserving `crossings.ts`). `street-gap`: **`45 → 22` (-51%)**, `street-cut-by-line`: `12 → 11`, `bridge-end-in-air`: `6 → 6` (0 new disconnects). `street-in-air`: `9 → 26` (+17 from elevated OSM bridges such as I-95 Gold Star km 83.77–84.09 & Rt 156 Niantic km 71.85–72.10), `street-under-land`: `37 → 45` | `legroads.py` rebake + `roadMetrics.test.ts` / `lineRoads.test.ts` PASS |
| 3 | **Bridges & Tunnels** | `pass` | mapped / measured | Connecticut River (`55.87 km`), Thames River (`83.54 km`); 58 `bridge-as-bank` rows on mapped coastal rail bridges | `follow-up` for whole-leg Geofabrik rebake |
| 4 | **Environment Detail** | `pass` | mapped | `buildingTags: true`, `looks: [nec_metro, new_england, nec_metro]`, **32,165** buildings (`s07` 80.5%, `s08` 73.8%, `s09` 66.1% tagged) | Verified |
| 5 | **Asset Hygiene** | `pass` | measured | Lazy imports only, leg bundle `4.53 MB` (cap `40 MB`), Initial JS `494.7 KB` gz | `check:budgets` & `check:release` PASS |
| 6 | **Terrain Calibration** | `fixed` | measured / estimated | **2 `FAIL` defects cleared**: repaired **35** AWS Terrarium coastal bathymetry void/ringing spike cells in `scape.ts` (incl. `km 72.00` `-181 m` hole and `km 91.84` Mystic entire-row ringing from `-201.5 m` to `+85.5 m`). **`land-step`: `20 → 0`**, `street-too-steep`: `120 → 118`, total suspects **`728 → 707` (-21)**. `check:heights`: `93` places, median **`1.6 m`** (`ok`) | Smooth neighbor interpolation in `src/generated/lines/new-haven-providence/scape.ts` |

## 3. Per-Segment Slice Summary (`verifySegment.mjs` + `suspects.mjs`)

| Segment | Range (km) | Defects (After) / Warn | Roads (100% width) | `BRIDGE=128` | Level Cross | Buildings (OSM tags) | Suspects (Before → After) | Notes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `s01` | `0–20` | `0 / 5` | 1,546 | 63 | 0 | 4,379 (`5.8%`) | 112 → 112 | `new-haven-union` owned; `BRIDGE=128` rebaked |
| `s02` | `20–40` | `0 / 5` | 705 | 16 | 0 | 3,424 (`3.9%`) | 45 → 45 | Guilford / Madison; `BRIDGE=128` rebaked |
| `s03` | `40–60` | `0 / 4` | 816 | 27 | 0 | 3,092 (`3.2%`) | 47 → 47 | Connecticut River (`55.87 km`); `BRIDGE=128` rebaked |
| `s04` | `60–80` | **`1 → 0`** `/ 4` | 654 | 9 | 2 | 4,793 (`1.3%`) | 72 → 71 | **Fixed** `-181 m` hole at `km 72.00` (`land-step: 1 → 0`); `BRIDGE=128` rebaked |
| `s05` | `80–100` | **`1 → 0`** `/ 5` | 1,394 | 39 | 12 | 4,776 (`15.2%`) | 195 → 175 | **Fixed** `-201.5/+85.5 m` Mystic row ringing at `km 91.84` (`land-step: 19 → 0`); `BRIDGE=128` rebaked |
| `s06` | `100–120` | `0 / 4` | 843 | 13 | 8 | 4,528 (`36.7%`) | 92 → 92 | Westerly / Stonington; `BRIDGE=128` rebaked |
| `s07` | `120–140` | `0 / 3` | 306 | 9 | 0 | 1,104 (`80.5%`) | 37 → 37 | Kingston; `BRIDGE=128` rebaked |
| `s08` | `140–160` | `0 / 5` | 845 | 10 | 0 | 2,650 (`73.8%`) | 24 → 24 | East Greenwich / Warwick; `BRIDGE=128` rebaked |
| `s09` | `160–182.02` | `0 / 3` | 2,891 | 56 | 0 | 3,415 (`66.1%`) | 104 → 104 | `providence` arrival seam; `BRIDGE=128` rebaked |
| **Total** | **182.02 km** | **`2 → 0` defects** | **10,000** | **242** | **22** | **32,165** | **707 → 710** *(post-PR #631)* | **`0` `thing-in-train`, `0` `land-over-rail`, `0` `land-step`; `street-gap` `45 → 22`, `BRIDGE=128` `0 → 242`** |
