# 168 · Halifax

Canada · region `maritimes` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 102.9° (route-bearing (no main rail line within 450 m))

OSM station: [Halifax (node/7002747046)](https://www.openstreetmap.org/node/7002747046) at 44.639587, -63.56788; name-match, 174 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.639587/-63.56788)

![2 km OSM map of Halifax](maps/halifax.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -15 m along): about 60 m along the track × 52 m deep, footprint 2,144 m², 3 levels, roof shape not in OSM (take it from photos) plaster.
- **Platforms and canopies**: 4 platform features within 800 m (0 tagged covered or sheltered), 8 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 3 buildings, median 8 m (yes, roof); right: 8 buildings, median 5 m (roof, transportation).
- **Road pattern**: 11.9 km of road per km² (town streets); main roads near the station: Terminal Road, Lower Water Street, Inglis Street, Barrington Street, Hollis Street.
- **Landmarks**: Via Rail Halifax Station (building:train_station, 15 m); Via Rail Halifax Station (building:train_station, 43 m); Westin Nova Scotian (hotel, 85 m); Westin Nova Scotian (hotel, 128 m).
- **Water**: Griffin's Pond, Williams Lake.
- **Far ring (2–5 km)**: 3.8 % of its buildings are seen from the track (96 of 715 tiles); the far skyline rises above the near one in 67 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 2 of 7 buildings of 40 m and taller are seen from the track; landmarks Holiday Inn Express & Suites Halifax – Dartmouth (355°, 7.3 km), Ellenvale Junior High School (41°, 5.8 km), Mic Mac Mall (8°, 5.2 km), A. Murray MacKay Bridge (319°, 5.4 km); highest terrain silhouette 2.78° at bearing 312°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,599 (305) |
| Building cover | 9.9 % |
| Height or levels tagged | 25.3 % (median 2 levels, median 8 m, max 87.8 m) |
| Height spread | 0-6 m: 92, 6-12 m: 628, 12-20 m: 100, 20-40 m: 57, 40-80 m: 30, 80+ m: 2 |
| Roof shapes (10 % tagged) | flat 33.1 %, gabled 31.5 %, quadruple_saltbox 10.3 %, double_saltbox 10 %, gambrel 4.7 %, hipped 3.9 % |
| Building types | yes 63.8 %, apartments 16.3 %, house 4.5 %, detached 2.3 %, retail 2.2 %, university 1.7 %, residential 1.5 %, industrial 1 % |
| Materials / colours | wood (6), concrete (3), plaster (2), brick (1), #dddddd (1), #E5D8C0 (1), #478782 (1), #AFE0DD (1), #B53A34 (1) |
| Roads | 150.1 km, 11.9 km/km² (main roads 2.35 km/km²) |
| Rail | rail:yard 28.29 km, rail 3.49 km, disused:yard 1.59 km, rail:spur 0.33 km |
| Land use | unmapped 58.3 %, residential 15.9 %, park 6.2 %, civic 5.8 %, industrial 4.4 %, forest 3.7 %, parking 2.2 % |
| Platforms / canopies / landmarks | 4 / 8 / 250 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 305 | 0.15 | 66.9 % | 14.1 % | 5,851 | 12 |
| B 0.5–2 km massing | 3,294 | 1.12 | 21.4 % | 1.7 % | 42,924 | 13 |
| C 2–5 km tiles (seen tiles only) | 27,360 | 4.72 | 1.6 % | 3.8 % | 3,280 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 7 | 0.01 | 100 % | 28.6 % | 20 | 1 |
| **Total** | | | | | **52,075** (8.5 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 141.8 km of main road and 33 km of main line within 10 km; land use unmapped 30.1 %, forest 25.8 %, residential 14.7 %, park 9.3 %, water 7.6 %.

Far landmarks: J. L. Ilsley High School (building:school, 4.8 km); Prince of Wales Tower (tower, 2.0 km); Hostel backpackers (hostel, 2.0 km); St. Patrick's Church (worship:christian, 2.0 km); Halifax Armoury (building, 2.1 km); Point Pleasant Battery (ruins, 2.2 km).

## Gaps in OSM

- Station building has no roof:shape.
- Only 25 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 10 % of buildings.
- 58.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only halifax`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/halifax.json](osm/halifax.json), [ring B massing](osm/halifax.massing.json.gz).
