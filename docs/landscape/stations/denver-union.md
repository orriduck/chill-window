# 142 · Denver Union

USA · region `great-basin-rockies` · tier hub · style `na-brick-hub` · platform right in game · travel bearing 43.4° (osm main-line axis within 450 m)

OSM station: [Union Station (node/7327224311)](https://www.openstreetmap.org/node/7327224311) at 39.75363, -105.000748; name-match, 409 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.75363/-105.000748)

![2 km OSM map of Denver Union](maps/denver-union.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -2 m along): about 156 m along the track × 53 m deep, footprint 5,364 m², 24 m high, roof shape not in OSM (take it from photos), roof colour #808080, walls #F5DEB3 brick.
- **Platforms and canopies**: 7 platform features within 800 m (7 tagged covered or sheltered), 32 roof or canopy outlines within 600 m (roof shapes: round, many). In game the platform is on the right.
- **First row (within 150 m)**: left: 18 buildings, median 19.5 m (roof, shed); right: 9 buildings, median 6 m (roof, commercial).
- **Road pattern**: 31.8 km of road per km² (dense urban grid); main roads near the station: Chestnut Place, Wazee Street, Elitch Circle, 14th Street, Wewatta Street.
- **Landmarks**: Union Station (attraction, 67 m); Union Station (attraction, 92 m); Barth Hotel (building:hotel, 313 m); Museum of Contemporary Art Denver (museum, 320 m).
- **Water**: South Platte River, Cherry Creek, Disaster Canyon.
- **Far ring (2–5 km)**: 0.9 % of its buildings are seen from the track (134 of 1095 tiles); the far skyline rises above the near one in 18 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 21 buildings of 40 m and taller are seen from the track; landmarks Daniels College of Business (158°, 9.2 km), Cherry Creek Shopping Center (135°, 5.8 km), Nagel Hall (160°, 9.1 km), University of Denver Graduate School of Social Work (160°, 9.0 km); highest terrain silhouette 1.78° at bearing 300°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 8,965 (307) |
| Building cover | 25.2 % |
| Height or levels tagged | 27.3 % (median 3 levels, median 9.6 m, max 218 m) |
| Height spread | 0-6 m: 652, 6-12 m: 1163, 12-20 m: 342, 20-40 m: 167, 40-80 m: 72, 80+ m: 54 |
| Roof shapes (1.8 % tagged) | pyramidal 28.2 %, gabled 27 %, dome 14.7 %, hipped 12.3 %, round 9.8 %, flat 5.5 % |
| Building types | house 49.6 %, garage 18 %, commercial 10.1 %, shed 6.6 %, apartments 5.9 %, retail 3.1 %, roof 1.6 %, yes 1.2 % |
| Materials / colours | glass (76), metal (23), brick (4), mirror (1), #A0522D (317), #F5DEB3 (135), #DEB887 (134), #D2B48C (78), #f5deb3 (65) |
| Roads | 399.5 km, 31.8 km/km² (main roads 10.55 km/km²) |
| Rail | rail 34.51 km, rail:yard 14.75 km, light_rail 13.91 km, rail:siding 6.91 km, rail:crossover 1.43 km |
| Land use | unmapped 58.7 %, park 13.6 %, parking 9.9 %, residential 5.2 %, scrub 3.8 %, civic 3.3 %, commercial 2.2 % |
| Platforms / canopies / landmarks | 7 / 32 / 439 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 307 | 0.31 | 81.8 % | 25.7 % | 6,988 | 12 |
| B 0.5–2 km massing | 8,658 | 2.91 | 25.4 % | 13.9 % | 103,062 | 16 |
| C 2–5 km tiles (seen tiles only) | 80,526 | 13.04 | 30.9 % | 0.9 % | 5,190 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 21 | 0.03 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **115,240** (18.9 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 526.7 km of main road and 216.6 km of main line within 10 km; land use unmapped 42 %, residential 31.2 %, industrial 7.5 %, park 5.9 %, commercial 3.8 %.

Far landmarks: building:apartments (building:apartments, 2.0 km); Denver Central Library (worship:?, 2.1 km); Colorado Photographic Arts Center (worship:?, 2.4 km); the Art Hotel (hotel, 2.3 km); Saint Ignatius Loyola Catholic Church (worship:christian, 3.5 km); State Capitol Building (building:public, 2.1 km).

## Gaps in OSM

- Station building has no roof:shape.
- Only 27 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 2 % of buildings.
- 58.7 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only denver-union`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/denver-union.json](osm/denver-union.json), [ring B massing](osm/denver-union.massing.json.gz).
