# Oreway to Emeril Junction

Part of [#611](https://github.com/orriduck/chill-window/issues/611). The open section continues from Oreway to the Emeril switch. The next leg toward Menihek shares the switch and height below.

## Exact anchors and evidence

| Endpoint | Mapped position | Height | Basis |
| --- | --- | --- | --- |
| Oreway | **52.5695570, −65.8803277** | **535.0 m estimated** | Connected QNS&L main-line node [1869232493](https://www.openstreetmap.org/node/1869232493), way 868466977; shared with Segment 1. Northbound bearing about 320.6°. |
| Emeril Junction | **53.0498673, −66.2026769** | **546.5 m estimated** | Actual switch [3728572187](https://www.openstreetmap.org/node/3728572187), joining Wacouna way 400997431, Tshiuetin way 181949554 and Northern Land way 369021447. Junction label node 8095225316 is 6 m away. Shared with Segment 3. Station tangent 327.8°. |

The issue's provisional Oreway coordinate, 52.08, −65.70, is roughly 56 km south of the mapped site. The first candidate stop_position 1869231458 is on the dead-end yard way 176396969; it was rejected in favor of the connected main-line node above. The provisional Emeril coordinate, 53.03, −66.23, lies about 2.9 km southwest of the switch. These are substantive anchor corrections, not measured survey errors.

Geofabrik Newfoundland and Labrador, timestamp **2026-12-31T21:24:20Z**, provides the geometry: © OpenStreetMap contributors, [ODbL 1.0](https://www.openstreetmap.org/copyright). Checked 2027-01-01. The [operator](https://www.tshiuetin.net/a-propos/) independently confirms the Emeril–Schefferville operating corridor. The [Transportation Safety Board report R11Q0056](https://www.tsb.gc.ca/sites/default/files/rapports-reports/rail/R11Q0056/eng/r11q0056.pdf) establishes the Oreway–Emeril order on Wacouna. Neither supplies an engineering survey for this implementation.

## Line and station

The connected OSM path is **61,738.910 m**, through **204 mapped nodes**, stored as a 61,739 m lazy measured line. The game rounds to its existing 120 m grid. Rail estimates range from **529.0 to 552.61 m**, limited to **18‰**. Four mapped bridge spans are at **20,065–20,135**, **31,863–31,975**, **39,586–39,595**, and **53,886–54,049 m**; there are no mapped tunnels on this segment. Two crossings follow mapped stream centrelines. The spans at 31.9 and 54.0 km use the bridge abutments for the water openings. The OSM extract has five building rows and no roads in the open corridor.

[AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) zoom 14 supplies estimated rail elevations and zoom 12 supplies relative surrounding relief. No lidar or rail-top survey was available. Limit the open-line lake surface to Nowell Lake and the unnamed [river polygon at 31.9 km](https://www.openstreetmap.org/relation/2377868). Both use an estimated 530 m plane below the rail. Distant lakes at different heights cannot share one plane along the whole route. Near Emeril the station kit supplies the shore at the 54 km bridge. Pond levels use the lowest sampled interior terrain height. These estimates leave coarse shore edges.

The actual Emeril passenger halt is approximately **2.3 km north** of the junction, at node 1922866802. QuincyMorgan's [July 2023 cabin photograph](https://commons.wikimedia.org/wiki/File:Emeril_station,_Labrador.jpg), **CC0**, was visually inspected. It shows a small galvanized cabin in a gravel lot, not a large terminal. The new Blender hero adapts that vocabulary to a **proposed junction boarding island**: the cabin location, dimensions, raised platform, furniture and Canadian board layout are design choices. No existing passenger building or platform at the switch is claimed. The island is on the east/right side, clear of the western freight branches. All rails remain track-tool geometry.

The loading portrait is a painted adaptation of QuincyMorgan’s CC0 cabin photograph. The freight yard, eastern access and water openings were checked against Esri World Imagery through the scene toolkit. The imagery stays out of the project. The gravel lane follows the approximate approach from the east. The two equipment huts, shoulder posts and clusters of spruce and pine are illustrative. The Wabush branch follows OSM way 369021447. Its first 88 m share the main ballast and connect at the switch.

## Reproduction

1. Download [Geofabrik Newfoundland and Labrador](https://download.geofabrik.de/north-america/canada/newfoundland-and-labrador.html) to the station-ref cache. Crop with `osmium extract -s complete_ways -b -66.8,52.4,-65.4,53.3 REGION.osm.pbf -o north.osm.pbf`. Filter `w/railway=rail`, then export GeoJSON sequence with `-a id,type --geometry-types=linestring`.
2. Run `uv run tools/station-refs/emeril.py rail.geojsonl profile.json.gz`, `node tools/station-refs/lib/railProfile.mjs oreway-emeril-junction profile.json.gz`, and `uv run tools/station-refs/rideways.py oreway-emeril-junction profile.json.gz`.
3. The retained OSM cards and `.line.json` files are the offline station references. To recollect, run the station CLI `manifest` (via `npx tsx`), then `osm --only oreway,emeril-junction --rederive --keep-extracts`. Seed `osm-track` from the cropped OSM rail ways for offline tracing; run `track --only oreway,emeril-junction`, then `streets`, `rails`, `corridor`, and `kit` for **emeril-junction only**. Do not regenerate every station.
4. Run `node tools/station-refs/rebakeLeg.mjs oreway-emeril-junction --profile profile.json.gz --extract north.osm.pbf --steps crossings,roads,towns,scape`. The road and building bakers now handle a genuinely empty street set. Run `node tools/world-map/insert-leg.mjs oreway-emeril-junction` to rebuild the Itinerary line from `rideWays.json` when inserting the stop.
5. Build `node tools/asset-studio/build-station-hero.mjs --only emeril-junction`. Run `node tools/station-refs/emerilGrove.mjs` after regenerating the kit to restore the boreal fringe.
6. Bake only this pack using the exported API in `tools/station-packs/bake.mjs`: `loadNetworkFacts(root, {withBakeModules:true})`, then `buildPacks({stationsDir:'public/stations', stations, tracks, only:['emeril-junction'], bakeScene:args => bakeStationGlb({...args, mods})})`. Leave clearance and track checks enabled. Use `writePacks` and `sizeReport` on the returned files. Generated packs stay outside Git.

## Pack and handoff

The near-station traces extend 10 km each way. The cabin hero has 3,042 triangles, 10 draws, 19 sockets and no embedded images. The station pack uses meshopt compression and instanced roadside posts under the standard budget checks. The open-line data remain lazy-loaded.

The next segment should keep the junction tangent and the mapped Wabush branch to the west. Its passenger line continues north on way 181949554 toward the actual halt.
