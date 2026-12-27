# Area card — Fort Morgan to McCook (`fort-morgan-mccook`)

- **Route:** Amtrak *California Zephyr* · BNSF Brush Subdivision (Wave 2, Leg 3)
- **Stations:** Fort Morgan (`fort-morgan`, #143, opens in `v2.4.30.0`, `America/Denver` UTC−7) → McCook (`mccook`, #144, `America/Chicago` UTC−6)
- **Length:** `269.8 km` great-circle / `284.31 km` (`284,309 m`) surveyed OSM rail
- **Elevation:** `1,320.2 m` (Fort Morgan) → `1,289 m` (Brush) → `1,433 m` (Akron High Plains summit) → `1,074 m` (Wray) → `1,024 m` (CO/NE state border at `155.09 km`) → `991 m` (Haigler) → `912 m` (Benkelman) → `766.0 m` (McCook)
- **Corridor geography:** Leaves Fort Morgan east across the South Platte / Morgan County beet-sugar and grain corridor through Brush, climbs the Eastern Colorado High Plains divide to Akron (`1,433 m`), descends across Otis, Yuma, Eckley, and Wray into the North Fork Republican River valley, crosses the **Colorado / Nebraska state line** (`lon -102.0517`, `s = 155.09 km`, Mountain `UTC−7` ↔ Central `UTC−6` time zone transition) between Laird, CO and Haigler, NE, then follows the Republican River valley through Parks, Benkelman, Max, Stratton, Trenton, and Culbertson into McCook.

## Round 1 — Inputs & Data Sources

| Input | Status | Datum / Source |
| --- | --- | --- |
| OSM corridor extract (`us_colorado.osm.pbf` + `us_nebraska.osm.pbf`) | have | © OpenStreetMap contributors, ODbL 1.0 (Geofabrik) |
| Overture Maps buildings (`2026-12-16.0`, ODbL 1.0) | have (day-1 backfill) | `fort-morgan` station (`3,657 → 5,597` buildings, `0.2% → 78.2%` w/ height) + full leg `towns.ts` (`10,982` houses) |
| Rail trace & elevations (`openline.py`) | have (estimated) | AWS Terrain Tiles (`terrarium`, z14), max grade `10 ‰`, ground-vs-rail p95 `1.2 m` |
| Station kit & yard rails (`fort-morgan`) | have | OSM extract + Overpass yard rails (20 tracks, `line.json` p90 `0.0–0.1 m`) |
| Station visual references & palette | have | Wikimedia Commons (`Category:Fort Morgan (Amtrak station)`), `File:Amtrak_Station_(Fort_Morgan,_Colorado).JPG` |
| Pass-1 config gates | enabled before bake | `roads.widths: "mapped"`, `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`, `skipDeadEndService: true`, `buildingTags: true` |

## Station Hero — 1923 Fort Morgan CB&Q Brick-and-Stucco Depot (`public/stations/fort-morgan.hero.glb`)

Photo-verified against Wikimedia Commons (`File:Amtrak_Station_(Fort_Morgan,_Colorado).JPG`):
- Exact OSM footprint (`way/607175058`, `39 m × 12 m`, `476 m²`) on the north (`+X` / `left`) side of the main line matching `platformSideInGame = +1`.
- Concrete water-table foundation plinth, lower kiln-fired red-brown clay-brick wainscot, continuous sandstone/concrete sill belt course, warm grey-tan pebble-dash roughcast stucco upper walls, projecting trackside operator bay window and north street wing, broad overhanging terracotta clay-tile hipped roof with exposed timber rafter tails/brackets and red-brick chimney, tall multi-pane double-hung windows, trackside corrugated utility/relay shed, wide concrete Amtrak platform with yellow tactile edge strip, cobra-head lampposts, classic `FT. MORGAN` under-eave nameboards, and twin-post brushed-aluminum Amtrak `Fort Morgan, CO` signs.

## Per-Leg Asset Budget (~40% Target of `120 MiB` Leg Cap)

- **15 sculpted Blender 5.3 + Meshopt GLBs** (`src/generated/lines/fort-morgan-mccook/landmarks/*.glb`):
  - 7 real BNSF Brush Subdivision steel bridges & river viaducts (Beaver Creek Fort Morgan 48 m deck girder, Brush Beaver Creek 46 m through girder, Akron Arroyo 82 m viaduct, Haigler Republican River 156 m Pratt truss + approaches, Parks Republican River 180 m 5-span viaduct, Trenton Republican River 108 m Pratt truss + approaches, Culbertson Frenchman Creek 66 m through girder)
  - 8 Eastern Colorado / High Plains → SW Nebraska architectural & industrial compounds (Great Western Sugar Factory brick refinery & twin smokestacks, 8-bin slip-form concrete shuttle grain terminal, 5-bin ribbed galvanized steel co-op silos, Eastern Colorado brick & stucco Main Street commercial block, BNSF Brush Sub yard shop & coupled hoppers, High Plains gambrel-barn cattle ranch & windmill, 38 m elevated ellipsoidal steel water tower, High Plains electrical substation)
- **13 seamless 2048×2048 UASTC KTX2 PBR texture families (39 maps, `43.77 MiB`)** lazy-loaded strictly per-leg (`LegDownload` prefetch + `LegTowns` cached `KTX2Loader` binding; 0 bytes added to Shared boot or Initial JS).
