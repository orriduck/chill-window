# Port-Cartier to Sept-Îles

[Issue 611](https://github.com/orriduck/chill-window/issues/611) places this hub at approximate corridor km 982. The reference railway at the east end is the Tshiuetin passenger branch of the QNS&L network. The western connection across the bay is a game proposal. No through service or existing bay bridge is implied.

## Survey and limits

| Chainage | Basis |
| --- | --- |
| 0–2,400 m | The Port-Cartier survey anchors the platform on Cartier way 73905790 at 50.0332647, −66.8274365, 118.5°, 18 m. Controls follow the yard departure. |
| 2,400–20,700 m | Proposed alignment inland of the gulf shore across the Brochu drainage. Check Route 138 near the river. |
| 20,700–22,800 m | Proposed Sainte-Marguerite crossing. The tidal mask spans 20,842–22,602 m along the centreline. |
| 22,800–27,700 m | Dry approach through Pointe-Noire. Check the industrial railway crossings and street approaches. |
| 27,700–38,700 m | Proposed bay viaduct across the mapped water at 27,897–38,627 m. Check the landing, piers and island edges. |
| 38,700–39,555 m | Proposed approach through the port yard. Check buildings 72654729 and 72655218, the service road and yard switches. |
| 39,555–39,666 m | Way 768000539 beside platform 768000540. [Mile zero](https://www.openstreetmap.org/node/862578429) snaps to 50.2007416, −66.3657056, 51.3°, 12 m. The departure trace continues toward Arnaud Junction. |

The projected trace is 39,665.7 m in WGS84 / UTM zone 19N (EPSG 32619). The game grid uses 39,676 m. The station elevations are design values. [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) supply relative relief at zoom 12. The 10 m rail samples interpolate that DEM with a median filter, a grade limit of 18‰ and smoothing. Proposed bridge midpoints of 14 and 36 m and a constant tide of 0.01 m are design assumptions. No lidar or navigation clearance survey was used.

## Station

The [operator](https://www.tshiuetin.net/wp-content/uploads/2025/05/tshiuetin-rail-transportation-multi-year-accessibility-plan-progress-report-3-2025-05-15.pdf) describes the leased QNS&L station and drop-off at the central doors. OSM way 72655232 gives a 38 × 36 m hall. The left platform joins the hall at grade under a canopy. A stepped landing meets the curb at the Rue Retty loop (way 1086457624). [The description of the orange shed](https://www.goexploria.com/company/147217/transport-ferroviaire-tshiuetin) informs the metal cladding. Roof, windows, signs and platform height are adaptations.

The loading portrait paints [William Davies’ CC0 departure view](https://commons.wikimedia.org/wiki/File:Tshiuetin_at_Sept_Iles.jpg) in evening rain. The locomotive and coaches obscure the hall. The station board, shelter and landing details are estimates.

The two proposed tidal spans use paired concrete columns and slatted wind screens. These are visual design choices. There is no wind or structural analysis for this fictional crossing. The mapped shore roads use local approach grades where coarse terrain otherwise submerges the pavement or cuts through the bank. The Port-Cartier and Sept-Îles platforms retain their surveyed plan coordinates and design heights.

## Reproduction

Use [Geofabrik Québec](https://download.geofabrik.de/north-america/canada/quebec.html), 2026-12-26 21:21:21 UTC, © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Keep the Port-Cartier draft OSM card in place for the street bake. Use a scratch directory for intermediate data. Run Blender and bake commands under the shared bake lock.

1. Cut the Québec PBF using `osmium extract -s complete_ways -b -67.06,49.93,-66.17,50.4` and export with `osmium export north.osm.pbf -a id,type -f geojsonseq -o north.jsonl`.
2. Run `uv run tools/station-refs/septIles.py north.jsonl .`, then `node tools/station-refs/lib/railProfile.mjs port-cartier-sept-iles profile.json.gz` and `uv run tools/station-refs/rideways.py port-cartier-sept-iles profile.json.gz`.
3. Run the station CLI for `osm` and `streets` with `--only sept-iles --keep-extracts`, then `node tools/station-refs/septIlesTrack.mjs north.jsonl approach.json`. Follow with `corridor` and `kit` for this station. The track tool uses a temporary local input for the proposed approach and the mapped eastern branch.
4. Run `node tools/station-refs/rebakeLeg.mjs port-cartier-sept-iles --profile profile.json.gz --extract north.osm.pbf`. Export the standard legscape polygons from the full crop, append the generated `bay.geojsonl` once to retain island holes, then run `legscape.py port-cartier-sept-iles profile.json.gz cover.geojsonl` and `node tools/station-refs/lib/lines.mjs`. Keep only this line's index change.
5. Build `node tools/asset-studio/build-station-hero.mjs --only sept-iles` and bake the station pack. The content-hashed pack is generated locally and excluded from Git.
