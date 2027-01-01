# Baie-Comeau to Port-Cartier

[Issue 611](https://github.com/orriduck/chill-window/issues/611) places the stop at corridor km 939. The game follows a proposed coastal passenger line through the boreal hills, then the mapped iron-ore railway into Port-Cartier. The surveyed path measures 146.015 km in UTM 19N (EPSG 32619), 5.015 km longer than the planning allowance. The rail grid rounds it to 146.001 km.

## Route and sources

| Metres from Baie-Comeau | Alignment and evidence |
| --- | --- |
| 0 | Baie-Comeau at 49.2249801, −68.1492016, 21.4 m, bearing 88.7° true. Follow the SOPOR departure and its proposed continuation. |
| 1,965–5,596 | Cross Baie des Anglais on a rising viaduct. Both shores follow the mapped tidal polygon. |
| 5,596–133,056 | Proposed inland alignment with crossings at Franquelin (32,592 m), Godbout (49,834 m) and Pentecôte (93,700, 94,343 and 94,798 m). |
| 133,056–145,903 | From 50.0741946, −66.9728797 east of Rivière aux Rochers, follow OSM ways 73584688, 73905737, 73905763, 73905728 and [73905790](https://www.openstreetmap.org/way/73905790). Cross the Dominique around 142,557 m. |
| 145,903 | Port-Cartier at 50.0332647, −66.8274365, 18 m, platform bearing 118.5° true. The town-side railway tangent is about 3.06 km east of the planning pin. |

Checked 2027-01-01 using the [Québec extract](https://download.geofabrik.de/north-america/canada/quebec.html), © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright), and [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/). Zoom 14 samples give relative relief along the line. Cross-sections use zoom 12 land heights and mapped forest, settlements and coast. Islands remain holes in the St Lawrence. The profile limits grade to 18‰ and holds level landings. Proposed deck heights across the Pentecôte and Riverin valleys let the descent begin inside the plateau. Tunnel portals, bridge ends and stream widths are estimates.

The 145,903 m survey occupies 145,867 m between game stops. The 18‰ limit and the plateau relief lead to 16 proposed tunnels covering 76.47 km. The longest runs from km 74.39 to 92.00. The survey also includes 23 bridge runs covering 19.36 km. The largest difference in the 2 km ground check is over tidal water, where the deck rises towards the eastern bluff. The proposed line includes no passenger service claim.

The departure stays on the station terrain through the SOPOR yard. Start the 520 m blend to the coastal survey at km 1.80. An earlier blend at km 0.85 displaced the bed of the parallel freight sidings on the curve toward the bay.

## Passenger stop

The passenger hall, island platform and bilingual signs are original proposals on the freight alignment. The red-trimmed zinc hall faces [service way 1523586528](https://www.openstreetmap.org/way/1523586528) near [Boulevard du Portage-des-Mousses](https://www.openstreetmap.org/way/32969072). The entry walk meets the service road at the near edge. Stairs from the hall apron lead over the second track on an enclosed bridge with its underside at 6.35 m. Separate shelters flank the platform stairs.

The first 100 samples of the outbound ore spur are surveyed. The remaining points continue the last tangent for the spline transition beyond the playable stop. Replace them with the next route survey when the line opens eastwards. Wall heights and tree spacing are estimates. The loading art adapts [Harfang’s Port Cartier 2](https://commons.wikimedia.org/wiki/File:Port_Cartier_2.jpg) under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

The station kit owns the coastline to 500 m beyond the projected end of the mapped ore yard. The continuation toward Sept-Îles must extend the estuary with its own alignment and include [water relation 1140853](https://www.openstreetmap.org/relation/1140853) beyond the yard. Verify that handoff, the approach bridges and the Baie-Comeau tie-in when the neighbouring sections arrive. The loading portrait, framing and credit await a clean, licensed source.

## Rebuild from local inputs

Cut the Québec PBF with complete ways. Export the area polygons described in the header of `legscape.py` as `cover.jsonl`. Retain the OSM way IDs in the line export. From the repository root, with both endpoint frames present, use these inputs.

```sh
R=tools/station-refs
L=baie-comeau-port-cartier
osmium extract -b -68.28,49.1,-66.68,50.16 -s complete_ways quebec.osm.pbf -o leg.osm.pbf
osmium tags-filter leg.osm.pbf w/railway=rail w/highway=trunk,primary w/waterway=river w/natural=coastline -o ways.osm.pbf
osmium export ways.osm.pbf -a type,id -f geojsonseq --geometry-types=linestring >ways.jsonl
uv run "$R/cartier.py" ways.jsonl pc.json.gz cover.jsonl merged.jsonl
node "$R/lib/railProfile.mjs" "$L" pc.json.gz
uv run --with numpy --with pyproj --with pillow python "$R/legscape.py" "$L" pc.json.gz merged.jsonl
node "$R/rebakeLeg.mjs" "$L" --profile pc.json.gz --extract leg.osm.pbf --steps crossings,roads,towns --keep
uv run "$R/rideways.py" "$L" pc.json.gz
uv run --with pillow "$R/trackside.py" "$L" pc.json.gz open
node "$R/cartierFit.mjs"
uv run "$R/cartier.py" --arrival pc.json.gz
node tools/station-packs/trackCuts.mjs port-cartier
```

For Port-Cartier, retain the surveyed track and the station corridor. After refreshing the corridor, run `uv run tools/station-refs/cartier.py --station` before `npm run refs:stations -- kit --only port-cartier`. Build the Blender hero from `tools/asset-studio/blender/stations/port_cartier.py`. Station packs are local build products.
