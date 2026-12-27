# Area card — Denver Union to Fort Morgan (`denver-union-fort-morgan`)

- **Route:** Amtrak *California Zephyr* · BNSF Brush Subdivision (Wave 2, Leg 4)
- **Stations:** Denver Union (`denver-union`, #142, opens in `v2.4.34.0`, `America/Denver` UTC−7) → Fort Morgan (`fort-morgan`, #143, `America/Denver` UTC−7)
- **Length:** `116.5 km` great-circle / `125.56 km` (`125,564 m`) surveyed OSM rail
- **Elevation:** `1,581.6 m` (Denver Union Station) → `1,577 m` (Globeville / I-70) → `1,569 m` (Commerce City / Sand Creek) → `1,553 m` (Barr Lake) → `1,507 m` (Hudson / Box Elder Creek) → `1,479 m` (Keenesburg) → `1,437 m` (Roggen) → `1,388 m` (Wiggins / Kiowa Creek) → `1,378 m` (Bijou Creek) → `1,320.3 m` (Fort Morgan)
- **Corridor geography:** Departs Denver Union Station (`1701 Wynkoop St`, `44.8°` NE) past LoDo and RiNo brick warehouses across the South Platte River and I-25 corridor (`3.4 km`), Globeville / I-70 (`5.0 km`), Commerce City's Suncor refinery and Sand Creek viaduct (`7.8 km`), and the I-76 overpass (`9.1 km`), then crosses the Colorado Front Range plains past Barr Lake (`25.6 km`), Hudson & Box Elder Creek (`51.2 km`), Keenesburg (`59.5 km`), Roggen (`79 km`), Wiggins & Kiowa Creek (`100.5 km`), and the wide Bijou Creek viaduct (`105.6 km`) into Fort Morgan.

## Round 1 — Inputs & Data Sources

| Input | Status | Datum / Source |
| --- | --- | --- |
| OSM corridor extract (`us_colorado.osm.pbf`) | have | © OpenStreetMap contributors, ODbL 1.0 (Geofabrik) |
| Overture Maps buildings (`2026-12-16.0`, ODbL 1.0) | have (day-1 backfill) | `denver-union` station (`8,997` Ring A/B buildings, `27.3% → 71.7%` w/ height, max `218 m` downtown skyline preserved) + full leg `towns.ts` |
| Rail trace & elevations (`openline.py`) | have (estimated) | AWS Terrain Tiles (`terrarium`, z14), max grade `10 ‰`, ground-vs-rail p95 `1.0 m` |
| Station kit & streets (`denver-union`) | have | OSM extract (`5,280` street ways, `4,242` junctions, `281` Ring A / `8,705` Ring B / `193` Ring C / `80` Ring D) |
| Station visual references & palette | have | Wikimedia Commons (`File:Denver_union_station.jpg`, 12 ground photos) |
| Pass-1 config gates | enabled before bake | `roads.widths: "mapped"`, `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`, `skipDeadEndService: true`, `buildingTags: true` |

## Station Hero — 1914 Denver Union Station Beaux-Arts Headhouse + 2014 SOM Train Hall (`public/stations/denver-union.hero.glb`)

Photo-verified against Wikimedia Commons (`File:Denver_union_station.jpg`):
- Exact OSM footprint (`way/25650822`, `156 m × 53 m`, `5,364 m²`) on the southeast (`-X` / `right`) side of the tracks matching `platformSideInGame = -1`, leaving LoDo brick warehouses and downtown Denver skyscrapers (`80–218 m`) intact outside `excludeBoxes[]`.
- Central 24 m Colorado limestone Beaux-Arts Great Hall pavilion with three monumental triple-story arched windows on both Wynkoop St and trackside facades, paired classical pilasters, dentil entablature, projecting cornice, rooftop parapet balustrade, central sculpted arched clock pediment (`27.6 m`), illuminated bronze/iron entry marquees, and flanking 3-story warm buff-brick wings.
- Iconic 2014 SOM swooping white PTFE tensile-fabric open-air Train Hall canopy on 11 curved tubular brushed-steel arch ribs spanning the tracks and concourse with central open-air oculus, concrete Amtrak island & outer platforms with yellow tactile edges, slatted benches, and Amtrak `Denver, CO` platform signs (`126.4 KB raw / 19.6 KB gz`, `10,800 tris`, `12 draw calls`, `0` embedded images).

## Per-Leg Asset Budget (~40% Target of `120 MiB` Leg Cap)

- **16 sculpted Blender 5.3 + Meshopt GLBs** (`src/generated/lines/denver-union-fort-morgan/landmarks/*.glb`):
  - 8 real BNSF Brush Subdivision bridges & viaducts: South Platte / I-25 108 m 3-span viaduct (`3.42 km`), Globeville / I-70 48 m through girder (`5.04 km`), Sand Creek / Commerce City 126 m Pratt truss + girder viaduct (`7.79 km`), I-76 Commerce City 52 m bridge (`9.06 km`), Barr Lake / Burlington Canal 52 m bridge (`25.64 km`), Box Elder Creek Hudson 68 m 2-span bridge (`51.22 km`), Kiowa Creek Wiggins 86 m 3-span bridge (`100.49 km`), and Bijou Creek 134 m Pratt truss viaduct (`105.64 km`).
  - 8 Denver Metro & Colorado Front Range landmarks: Denver LoDo/RiNo 4-story red-brick freight warehouse, Commerce City industrial refinery complex (fractionating columns, Hortonsphere, storage tanks, pipe rack), BNSF yard locomotive shop & coupled hoppers, 8-bin slip-form concrete shuttle grain terminal, 5-bin ribbed galvanized co-op silos, Front Range brick & Lyons-sandstone Main Street block, Weld/Morgan County gambrel-barn cattle ranch, and 38 m elevated ellipsoidal steel water tower.
- **Seamless 2048×2048 UASTC KTX2 PBR texture families** lazy-loaded strictly per-leg (`LegDownload` prefetch + `LegTowns` cached `KTX2Loader` binding; 0 bytes added to Shared boot or Initial JS).

## Verification Gates (`v2.4.34.0`)

- **Asset budget (`npm run check:budgets`):** `denver-union-fort-morgan` = **`40.97 / 120.00 MB` (`34.14%`)**; Shared boot flat **`11.46 / 20.00 MB`**; Initial JS **`1.71 MB raw / 501.9 KB gz`** (`<= 550 KB gz`).
- **Pass-1 strict gate (`verifyPass1.mjs --leg denver-union-fort-morgan --strict`):** **`0` failures** (config flags, hero GLB materials, station bearings `Δ0.1°/0.2°`, urban tunnel cover, terrain voids/grade, lazy line imports).
- **Finder (`runLeg.mjs denver-union-fort-morgan --jobs 1`):** **`P0 = 0`, `P1 = 41`, `P2 = 113`** (`0` arrival faults, `0` `thing-in-train`, `0` `land-over-rail`, `0` `street-in-water`, `0` `house-in-water`).
- **Elevation continuity (`npm run check:heights`):** `29/29 ok` (`denver-union – fort-morgan`: `64` places, rail rises `260.9 m`, ground rises `263.8 m`, middle error `1.0 m`, worst `4.9 m`).
- **WebGPU visual verification (`1280×800`, 6 shots):** depot day / twilight 3/4 / night, aerial yard + downtown Denver skyline, South Platte River / I-25 viaduct bridge, and Commerce City moving window view all verified visually (`consoleErrors = 0`, `pageErrors = 0`, `reveal = 1`).
