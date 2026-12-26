# Corridor Segment Refinement Card — `chicago-south-bend` (`s01`–`s07`, 135.01 km)

- **Leg:** `chicago-south-bend` (`chicago-union` → `south-bend`, `135,005 m`, `7` segments, terrain: `terrarium`)
- **Owned station:** `chicago-union` (`s01`, index `150`)
- **Arrival seam:** `south-bend` (`s07`)
- **Settings audit (PR #618 baseline):** `widths: "mapped"`, `tracksM: 150`, `skipDriveways: true`, `buildingTags: true`, `looks: [[0, "new_england"]]`, `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`.

## Six-Lens Summary & Fixes
1. **Station (`chicago-union`):**
   - Tucked the thin `chi_amtrak_blue` entrance accent bar flush inside the recessed colonnade wall (`x = 16.40..16.58`, previously standing proud at `13.70..13.95`).
   - Moved `socket_traveler_3` from `(-7.43, 0.96, -4.0)` (ballast/ties across Track 2 on single side-platform station) onto `(4.60, 0.96, 24.0)` squarely on the concrete depot platform.
   - `public/stations/chicago-union.hero.glb`: `80.8 KB meshopt / 11.0 KB gz`, `6,804 tris`, `11 draw calls`, `23 sockets`, `0 images`, `check:station-heroes` PASS.
2. **Roads / Bridges / Tunnels:** `0` `thing-in-train`, `0` `land-over-rail`; `124` crossings, `8,398` roads (`122` level crossings).
   - `s01` (`0–20 km`) accounts for `44/54` `bridge-as-bank` rows due to dense South Side Chicago viaduct streets marked `insufficient clearance` on coarse `terrarium` DEM (tracked for future 1 m USGS 3DEP LiDAR rebake).
3. **Environment Detail / Asset Hygiene / Terrain:** KTX2-only, lazy line modules (`loadProfile`/`loadScape`/`loadCrossings`/`loadRivers`/`towns`/`roads`/`landmarks`), 3 Meshopt bridge GLBs (`south-branch-chicago-river-bridge.glb`, `englewood-corridor-viaduct.glb`, `calumet-river-lift-bridge.glb`), `check:heights -- --fetch` `ok` (68 places, median error `0.9 m`, worst `9.2 m`).

## Per-Segment `suspects.mjs` Scorecard (`--reach 600`)
| Segment | Range (km) | Total | `house-on-street` | `bridge-as-bank` |
| --- | --- | ---: | ---: | ---: |
| `chicago-south-bend-s01` | 0–20 | 128 | 16 | 44 |
| `chicago-south-bend-s02` | 20–40 | 35 | 3 | 6 |
| `chicago-south-bend-s03` | 40–60 | 18 | 0 | 1 |
| `chicago-south-bend-s04` | 60–80 | 14 | 2 | 1 |
| `chicago-south-bend-s05` | 80–100 | 9 | 0 | 1 |
| `chicago-south-bend-s06` | 100–120 | 14 | 0 | 0 |
| `chicago-south-bend-s07` | 120–135.01 | 12 | 0 | 1 |
| **Total** | **135.01** | **230** | **21** | **54** |
