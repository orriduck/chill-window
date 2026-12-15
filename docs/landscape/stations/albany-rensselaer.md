# 158 · Albany-Rensselaer

USA · region `great-lakes` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 188.8° (osm main-line axis within 450 m)

OSM station: [Albany-Rensselaer (node/7015066748)](https://www.openstreetmap.org/node/7015066748) at 42.641253, -73.741293; name-match, 175 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.641253/-73.741293)

![2 km OSM map of Albany-Rensselaer](maps/albany-rensselaer.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -13 m along): about 81 m along the track × 61 m deep, footprint 2,395 m², 3 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (2 tagged covered or sheltered), 7 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 7 buildings, median 8 m (yes, school); right: 6 buildings, median 5 m (roof, yes).
- **Road pattern**: 16 km of road per km² (town streets); main roads near the station: Herrick Street, East Street, Adams Street, South Street, Third Avenue.
- **Landmarks**: Albany-Rensselaer (building:train_station, 20 m); Albany-Rensselaer (building:train_station, 49 m); USS Slater (attraction, 705 m); USS Slater (attraction, 714 m).
- **Water**: Empire State Plaza Ice Rink (seasonal), Hudson River, Mill Creek.
- **Far ring (2–5 km)**: 13.4 % of its buildings are seen from the track (234 of 528 tiles); the far skyline rises above the near one in 82 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 5 buildings of 40 m and taller are seen from the track; landmarks Colonie Center (321°, 9.8 km), WMHT Educational Telecommunications (36°, 5.7 km), Menands Public Library (10°, 5.9 km), Lustron Houses of Jermain Street Historic District (310°, 6.5 km); highest terrain silhouette 77.41° at bearing 40°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 2,439 (110) |
| Building cover | 7.2 % |
| Height or levels tagged | 9.4 % (median 4 levels, median 12.8 m, max 140.8 m) |
| Height spread | 0-6 m: 4, 6-12 m: 69, 12-20 m: 106, 20-40 m: 26, 40-80 m: 22, 80+ m: 3 |
| Roof shapes (0.2 % tagged) | flat 80 %, dome 20 % |
| Building types | yes 92.4 %, house 1.6 %, commercial 0.9 %, roof 0.7 %, industrial 0.7 %, apartments 0.6 %, garage 0.4 %, shed 0.3 % |
| Materials / colours | marble (1), brick (1) |
| Roads | 201.2 km, 16 km/km² (main roads 4.99 km/km²) |
| Rail | rail:yard 15.69 km, rail 14.02 km, rail:spur 8.62 km, construction 2.1 km, rail:siding 1.65 km |
| Land use | unmapped 47.6 %, forest 14.9 %, water 9.5 %, industrial 8 %, park 4.9 %, parking 3.9 %, railway 2.6 % |
| Platforms / canopies / landmarks | 2 / 7 / 182 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 110 | 0.05 | 3.6 % | 70.9 % | 1,611 | 12 |
| B 0.5–2 km massing | 2,329 | 0.86 | 9.7 % | 65.6 % | 26,974 | 13 |
| C 2–5 km tiles (seen tiles only) | 20,080 | 3.99 | 1.2 % | 13.4 % | 8,110 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 5 | 0.00 | 100 % | 20 % | 10 | 1 |
| **Total** | | | | | **36,705** (6 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 295.8 km of main road and 81.7 km of main line within 10 km; land use unmapped 66.1 %, forest 14.1 %, park 4.9 %, water 3.6 %, residential 2.5 %.

Far landmarks: Alfred E. Smith Building (building:yes, 2.1 km); One Commerce Plaza (building:commercial, 2.1 km); New York State Education Department Building (building, 2.0 km); Albany Institute of History and Art (museum, 2.2 km); The University Club of Albany Building (building, 2.3 km); The Cathedral Of All Saints (worship:christian, 2.0 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 9 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 47.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only albany-rensselaer`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/albany-rensselaer.json](osm/albany-rensselaer.json), [ring B massing](osm/albany-rensselaer.massing.json.gz).
