# Corridor Segment Refinement Card — `syracuse-albany` (`s01`–`s12`, 240.20 km)

- **Leg:** `syracuse-albany` (`syracuse` → `albany-rensselaer`, `240,204 m`, `12` segments, terrain: `3dep`)
- **Owned station:** `syracuse` (`s01`)
- **Arrival seam:** `albany-rensselaer` (`s12`)
- **Settings audit (PR #618 baseline upgraded):** added `buildingTags: true`, `gradeSeparatedRoadsOnly: true`, `skipDriveways: true` (`widths: "mapped"`, `tracksM: 150`, `mappedRiverBridges: true` retained; existing 3DEP `crossings.ts` preserved).

## Six-Lens Summary & Rebake Impact
1. **OSM Rebake (`roads.ts`, `towns.ts`, `rivers.ts`):**
   - `8,335` road rows (`1,127 km`, `105 KB` gzip, `155` level crossings, `0` bridges left to the kits).
   - `16,499` houses + **`2,250` split wings** (`109.6 KB` gzip, `12,980` left to the kits).
2. **Suspects (`suspects.mjs --reach 600`):**
   - **Total:** **`566 → 422` (`-144` / `-25.4%`)**
   - **`house-on-street`:** **`195 → 25` (`-170` / `-87.2%`)**
   - `street-gap`: `30 → 18` (`-12`)
   - `street-in-water`: `8 → 4` (`-4`)
   - `street-too-steep`: `106 → 103` (`-3`)
   - `house-in-land`: `18 → 16` (`-2`)
   - `street-in-air`: `21 → 54` (`+33` — elevated motorway/bridge approaches exposed by full `roads.ts` rebake while keeping existing 3DEP `crossings.ts`).
   - `0` `thing-in-train`, `0` `land-over-rail`.
3. **Checks:** `check:heights` median error `1.2 m` (`ok`, 122 places), `lineRoads.test.ts` PASS.

## Per-Segment `suspects.mjs` Scorecard (`--reach 600`)
| Segment | Range (km) | Total (Before→After) | `house-on-street` | `bridge-as-bank` | `street-in-air` |
| --- | --- | ---: | ---: | ---: | ---: |
| `syracuse-albany-s01` | 0–20 | 23 → 19 | 5 → 1 | 3 → 3 | 1 → 1 |
| `syracuse-albany-s02` | 20–40 | 18 → 12 | 1 → 1 | 3 → 3 | 2 → 2 |
| `syracuse-albany-s03` | 40–60 | 25 → 22 | 3 → 0 | 0 → 0 | 2 → 2 |
| `syracuse-albany-s04` | 60–80 | 43 → 43 | 2 → 0 | 4 → 4 | 1 → 1 |
| `syracuse-albany-s05` | 80–100 | 60 → 40 | 22 → 5 | 3 → 3 | 0 → 0 |
| `syracuse-albany-s06` | 100–120 | 46 → 38 | 17 → 1 | 0 → 0 | 1 → 14 |
| `syracuse-albany-s07` | 120–140 | 87 → 69 | 30 → 4 | 5 → 5 | 2 → 5 |
| `syracuse-albany-s08` | 140–160 | 13 → 10 | 4 → 0 | 2 → 2 | 1 → 1 |
| `syracuse-albany-s09` | 160–180 | 30 → 21 | 6 → 0 | 0 → 0 | 2 → 4 |
| `syracuse-albany-s10` | 180–200 | 33 → 32 | 8 → 3 | 0 → 0 | 3 → 3 |
| `syracuse-albany-s11` | 200–220 | 134 → 58 | 88 → 9 | 3 → 3 | 2 → 10 |
| `syracuse-albany-s12` | 220–240.20 | 54 → 58 | 9 → 1 | 5 → 5 | 4 → 11 |
| **Total** | **240.20** | **566 → 422** | **195 → 25** | **28 → 28** | **21 → 54** |
