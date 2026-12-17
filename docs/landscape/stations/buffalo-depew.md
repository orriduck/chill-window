# 155 · Buffalo-Depew

USA · region `great-lakes` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 77.9° (osm main-line axis within 450 m)

OSM station: [Buffalo-Depew (node/6997477906)](https://www.openstreetmap.org/node/6997477906) at 42.90712, -78.726565; name-match, 425 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.90712/-78.726565)

![2 km OSM map of Buffalo-Depew](maps/buffalo-depew.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -2 m along): about 34 m along the track × 18 m deep, footprint 534 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (1 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 2 buildings, median 8 m (roof, yes); right: 2 buildings, median 8 m (yes).
- **Road pattern**: 11.5 km of road per km² (town streets); main roads near the station: Broadway, Dick Road, Walden Avenue.
- **Water**: Cayuga Creek, Spring Pond, Heron Pond.
- **Far ring (2–5 km)**: 16.4 % of its buildings are seen from the track (235 of 515 tiles); the far skyline rises above the near one in 76 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 1 buildings of 40 m and taller are seen from the track; landmarks Hayes Hall - School of Architecture and Planning (304°, 9.2 km), John F Kennedy High School (229°, 5.2 km), Regal Cinemas Transit 18 (28°, 5.9 km), Buffalo Fire Museum (248°, 6.6 km); flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 890 (71) |
| Building cover | 5.9 % |
| Height or levels tagged | 1.2 % (median 1 levels, median 3.2 m, max 6.4 m) |
| Height spread | 0-6 m: 10, 6-12 m: 1, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 92.2 %, house 2.6 %, retail 2 %, roof 1.2 %, office 0.4 %, church 0.3 %, industrial 0.2 %, train_station 0.1 % |
| Materials / colours | – |
| Roads | 144.4 km, 11.5 km/km² (main roads 1.65 km/km²) |
| Rail | rail 23.91 km, rail:yard 4.91 km, rail:spur 1.02 km, disused:spur 0.13 km, rail:crossover 0.07 km |
| Land use | unmapped 51.1 %, residential 17.7 %, industrial 13.7 %, forest 4.7 %, park 4.2 %, commercial 3.5 %, farmland 1.6 % |
| Platforms / canopies / landmarks | 1 / 2 / 5 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 71 | 0.08 | 1.4 % | 66.2 % | 1,139 | 12 |
| B 0.5–2 km massing | 819 | 0.65 | 1.2 % | 31.3 % | 11,541 | 13 |
| C 2–5 km tiles (seen tiles only) | 4,561 | 2.99 | 2.4 % | 16.4 % | 6,670 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 1 | 0.00 | 100 % | 100 % | 10 | 1 |
| **Total** | | | | | **19,360** (3.2 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 227.9 km of main road and 134.2 km of main line within 10 km; land use unmapped 50.1 %, residential 16.2 %, forest 12.5 %, park 5 %, industrial 3.4 %.

Far landmarks: Walden Galleria (building:retail, 3.0 km); Flix Stadium 10 (worship:?, 4.2 km); tower (tower, 3.7 km); tower (tower, 3.7 km); tower (tower, 2.9 km); tower (tower, 3.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 51.1 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only buffalo-depew`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/buffalo-depew.json](osm/buffalo-depew.json), [ring B massing](osm/buffalo-depew.massing.json.gz).
