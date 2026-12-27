# Area card — McCook to Hastings (`mccook-hastings-ne`)

- **Route:** Amtrak *California Zephyr* · BNSF Hastings Subdivision (Wave 2, Leg 2)
- **Stations:** McCook (`mccook`, #144, opens in `v2.4.27.0`) → Hastings (`hastings-ne`, #145)
- **Length:** `193.53 km` great-circle / `212.53 km` (`212,528 m`) surveyed OSM rail
- **Elevation:** `765.7 m` (McCook) → `628 m` (Oxford, Republican River valley) → `724 m` (Phelps County divide) → `587.7 m` (Hastings)
- **Corridor geography:** Follows the Republican River valley east from McCook through Red Willow, Indianola, Bartley, Cambridge, Holbrook, Arapahoe, Edison, and Oxford (parallel to US-6 / US-34), then climbs northeast across the Phelps/Kearney/Adams County high plains through Atlanta, Holdrege, Funk, Axtell, Minden, Heartwell, Kenesaw, and Juniata into Hastings. I-80 and the Platte River lie farther north and are intentionally absent.

## Round 1 — Inputs & Data Sources

| Input | Status | Datum / Source |
| --- | --- | --- |
| OSM corridor extract (`us_nebraska.osm.pbf`) | have | © OpenStreetMap contributors, ODbL 1.0 (Geofabrik) |
| Rail trace & elevations (`openline.py`) | have (estimated) | AWS Terrain Tiles (`terrarium`, z14), max grade 10 ‰, ground-vs-rail p95 `0.4 m` |
| Station kit & yard rails (`mccook`) | have | OSM extract + Overpass yard rails (56 tracks, `line.json` p90 `0.5 m`) |
| Station visual references & palette | have | Wikimedia Commons (`Category:McCook station`), 5 ground photos |
| Pass-1 config gates | enabled before bake | `roads.widths: "mapped"`, `gradeSeparatedRoadsOnly: true`, `mappedRiverBridges: true`, `skipDeadEndService: true`, `buildingTags: true` |

## Station Hero — 1926 McCook CB&Q Depot (`public/stations/mccook.hero.glb`)

Photo-verified against Wikimedia Commons:
- `File:McCook_station,_June_2022.jpg` (platform, Amtrak `McCook, NE` sign, heritage acorn lampposts, concrete grain elevator east)
- `File:McCook_station_building,_June_2022.jpg` (Tudor Revival west waiting room, pointed-arch bays, stepped buttresses, peaked stone finials, checkerboard diamond parapet frieze, ADA ramp, tie-rod canopies)
- `File:McCook,_Nebraska_RR_station_from_SE.JPG` (two-story east BNSF division-office wing, fire escape balcony, rusticated stone plinth)
- `File:McCook,_Nebraska_RR_station_from_NW.JPG` (NW corner & west street elevation)

## Per-Leg Asset Budget (~40% Target of `120 MiB` Leg Cap)

- **13 sculpted Blender 5.3 + Meshopt GLBs** (`src/generated/lines/mccook-hastings-ne/landmarks/*.glb`):
  - 6 real BNSF Hastings Sub creek/valley steel bridges (Red Willow Creek 84 m deck girder, Coon Creek 78 m through girder, Medicine Creek 82 m Pratt truss + girder approaches, Muddy Creek 84 m deck girder, Turkey Creek 56 m through girder, Sand Creek 64 m deck girder)
  - 7 regional Southern Nebraska / Republican River valley architectural compounds (concrete shuttle grain elevator complex, farm co-op steel silo battery, historic red & buff brick Main St commercial block, BNSF yard shop & coupled hopper/tank cars, plains gambrel-barn ranch/farmstead with windmill, 38 m municipal elevated water tower, NPPD/BNSF high-voltage electrical substation)
- **12 seamless 2048×2048 UASTC KTX2 PBR texture families (36 maps)** lazy-loaded strictly per-leg (`LegDownload` prefetch + `LegTowns` cached `KTX2Loader` binding; 0 bytes added to Shared boot or Initial JS).
