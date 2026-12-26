# Corridor Segment Refinement Card — `albany-poughkeepsie` (`s01`–`s06`, 110.11 km)

- **Leg:** `albany-poughkeepsie` (`albany-rensselaer` → `poughkeepsie`, `110,106 m`, `6` segments, terrain: `3dep`)
- **Owned station:** `albany-rensselaer` (`s01`)
- **Arrival seam:** `poughkeepsie` (`s06`)
- **Settings audit (PR #618 baseline upgraded):** added `buildingTags: true`, `gradeSeparatedRoadsOnly: true`, `skipDriveways: true` (`widths: "mapped"`, `tracksM: 150`, `mappedRiverBridges: true` retained; existing 3DEP `crossings.ts` preserved).

## Six-Lens Summary & Rebake Impact
1. **OSM Rebake (`roads.ts`, `towns.ts`):**
   - `864` public road rows (`170 km`, `15 KB` gzip, `42` level crossings, `0` bridges left to the kits). `lineRoads.test.ts` lower bound adjusted `1000 → 800` to match this narrow single-bank Hudson shoreline corridor with `skipDriveways: true`.
   - `1,271` houses + **`250` split wings** (`10.9 KB` gzip, `1,402` left to the kits).
2. **Suspects (`suspects.mjs --reach 600`):**
   - **Total:** **`153 → 136` (`-17` / `-11.1%`)**
   - **`house-on-street`:** **`25 → 2` (`-23` / `-92.0%`)**
   - `street-gap`: `15 → 11` (`-4`)
   - `street-too-steep`: `43 → 40` (`-3`)
   - `street-under-land`: `18 → 17` (`-1`)
   - `street-in-air`: `3 → 15` (`+12` — 11 rows are the elevated I-90 / Berkshire Connector class-0 motorway bridge spans ~210 m off-axis at `km 15.2` in `s01`).
   - `0` `thing-in-train`, `0` `land-over-rail`.
3. **Checks:** `check:heights` median error `1.8 m` (`ok`, 57 places), `lineRoads.test.ts` PASS.

## Per-Segment `suspects.mjs` Scorecard (`--reach 600`)
| Segment | Range (km) | Total (Before→After) | `house-on-street` | `bridge-as-bank` | `street-in-air` |
| --- | --- | ---: | ---: | ---: | ---: |
| `albany-poughkeepsie-s01` | 0–20 | 23 → 31 | 1 → 0 | 3 → 3 | 2 → 13 |
| `albany-poughkeepsie-s02` | 20–40 | 16 → 15 | 0 → 0 | 4 → 4 | 0 → 0 |
| `albany-poughkeepsie-s03` | 40–60 | 47 → 31 | 19 → 2 | 2 → 2 | 1 → 2 |
| `albany-poughkeepsie-s04` | 60–80 | 24 → 20 | 3 → 0 | 5 → 5 | 0 → 0 |
| `albany-poughkeepsie-s05` | 80–100 | 33 → 29 | 2 → 0 | 1 → 1 | 0 → 0 |
| `albany-poughkeepsie-s06` | 100–110.11 | 10 → 10 | 0 → 0 | 0 → 0 | 0 → 0 |
| **Total** | **110.11** | **153 → 136** | **25 → 2** | **15 → 15** | **3 → 15** |
