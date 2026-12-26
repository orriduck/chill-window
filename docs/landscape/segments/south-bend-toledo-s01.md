# Corridor Segment Refinement Card — `south-bend-toledo` (`s01`–`s12`, 241.15 km)

- **Leg:** `south-bend-toledo` (`south-bend` → `toledo`, `241,145 m`, `12` segments, terrain: `terrarium`)
- **Owned station:** `south-bend` (`s01`, index `151`)
- **Arrival seam:** `toledo` (`s12`)
- **Settings audit (PR #618 baseline):** `widths: "mapped"`, `tracksM: 150`, `skipDriveways: true`, `buildingTags: true`, `looks: [[0, "new_england"]]`, `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`.

## Six-Lens Summary & Fixes
1. **Station (`south-bend`):**
   - Moved `socket_traveler_3` from `(-7.43, 0.96, -4.0)` (far-side ballast/ties across Track 2 on single side-platform station) onto `(4.60, 0.96, 24.0)` squarely on the concrete depot platform.
   - `public/stations/south-bend.hero.glb`: `38.2 KB meshopt / 8.5 KB gz`, `2,176 tris`, `12 draw calls`, `23 sockets`, `0 images`, `check:station-heroes` PASS.
2. **Roads / Bridges / Tunnels:** `0` `thing-in-train`, `0` `land-over-rail`; `223` crossings, `8,864` roads (`316` level crossings). Only `15` `house-on-street` rows across `241.15 km`!
3. **Environment Detail / Asset Hygiene / Terrain:** KTX2-only, lazy line modules, 3 Meshopt bridge GLBs (`st-joseph-river-bridge-south-bend.glb`, `elkhart-river-bridge-elkhart.glb`, `tiffin-river-bridge-stryker.glb`), `check:heights -- --fetch` `ok` (122 places, median error `0.7 m`, worst `5.2 m`).

## Per-Segment `suspects.mjs` Scorecard (`--reach 600`)
| Segment | Range (km) | Total | `house-on-street` | `bridge-as-bank` |
| --- | --- | ---: | ---: | ---: |
| `south-bend-toledo-s01` | 0–20 | 87 | 4 | 4 |
| `south-bend-toledo-s02` | 20–40 | 40 | 8 | 0 |
| `south-bend-toledo-s03` | 40–60 | 14 | 2 | 2 |
| `south-bend-toledo-s04` | 60–80 | 18 | 0 | 0 |
| `south-bend-toledo-s05` | 80–100 | 19 | 0 | 0 |
| `south-bend-toledo-s06` | 100–120 | 11 | 0 | 0 |
| `south-bend-toledo-s07` | 120–140 | 5 | 0 | 1 |
| `south-bend-toledo-s08` | 140–160 | 16 | 1 | 2 |
| `south-bend-toledo-s09` | 160–180 | 3 | 0 | 0 |
| `south-bend-toledo-s10` | 180–200 | 7 | 0 | 0 |
| `south-bend-toledo-s11` | 200–220 | 9 | 0 | 2 |
| `south-bend-toledo-s12` | 220–241.15 | 9 | 0 | 2 |
| **Total** | **241.15** | **238** | **15** | **13** |
