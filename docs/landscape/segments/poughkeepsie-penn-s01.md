# Corridor Segment Refinement Card — `poughkeepsie-penn` (`s01`–`s06`, 116.96 km)

- **Leg:** `poughkeepsie-penn` (`poughkeepsie` → `new-york-penn`, `116,959 m`, `6` segments, terrain: `3dep`)
- **Owned station:** `poughkeepsie` (`s01`)
- **Arrival seam:** `new-york-penn` (`s06`)
- **Settings audit (PR #618 baseline upgraded):** added `buildingTags: true`, `skipDriveways: true` (`gradeSeparatedRoadsOnly: true`, `widths: "mapped"`, `tracksM: 150`, `mappedRiverBridges: true` retained; existing 3DEP `crossings.ts` preserved).

## Six-Lens Summary & Rebake Impact
1. **OSM Rebake (`roads.ts`, `towns.ts`):**
   - `3,569` road rows (`360 km`, `44 KB` gzip, `13` level crossings, `0` bridges left to the kits).
   - `19,666` houses + **`5,269` split wings** (`151.1 KB` gzip, `1,350` left to the kits).
2. **Suspects (`suspects.mjs --reach 600`):**
   - **Total:** **`526 → 367` (`-159` / `-30.2%`)**
   - **`house-on-street`:** **`189 → 18` (`-171` / `-90.5%`)**
   - `street-too-steep`: `127 → 117` (`-10`)
   - `house-in-land`: `62 → 57` (`-5`)
   - `street-ends-at-line`: `15 → 13` (`-2`)
   - `street-gap`: `36 → 34` (`-2`)
   - `street-cut-by-line`: `3 → 2` (`-1`)
   - `street-in-air`: `15 → 26` (`+11` — elevated highway/ramp segments exposed by full `roads.ts` rebake while keeping existing 3DEP `crossings.ts`).
   - `0` `thing-in-train`, `0` `land-over-rail`.
3. **Checks:** `check:heights` median error `3.9 m` (`ok`, 55 places), `lineRoads.test.ts` PASS.

## Per-Segment `suspects.mjs` Scorecard (`--reach 600`)
| Segment | Range (km) | Total (Before→After) | `house-on-street` | `bridge-as-bank` | `street-in-air` |
| --- | --- | ---: | ---: | ---: | ---: |
| `poughkeepsie-penn-s01` | 0–20 | 23 → 20 | 2 → 0 | 3 → 3 | 0 → 0 |
| `poughkeepsie-penn-s02` | 20–40 | 48 → 39 | 8 → 1 | 3 → 3 | 0 → 0 |
| `poughkeepsie-penn-s03` | 40–60 | 83 → 71 | 21 → 5 | 0 → 0 | 1 → 8 |
| `poughkeepsie-penn-s04` | 60–80 | 91 → 54 | 40 → 3 | 2 → 2 | 0 → 2 |
| `poughkeepsie-penn-s05` | 80–100 | 124 → 70 | 62 → 6 | 1 → 1 | 0 → 1 |
| `poughkeepsie-penn-s06` | 100–116.96 | 157 → 113 | 56 → 3 | 1 → 1 | 14 → 15 |
| **Total** | **116.96** | **526 → 367** | **189 → 18** | **10 → 10** | **15 → 26** |
