# 156 · Rochester

USA · region `great-lakes` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 54.2° (osm main-line axis within 450 m)

OSM station: [Rochester (node/7015002912)](https://www.openstreetmap.org/node/7015002912) at 43.163418, -77.608461; name-match, 400 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.163418/-77.608461)

![2 km OSM map of Rochester](maps/rochester.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 17 m along): about 109 m along the track × 30 m deep, footprint 1,989 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (1 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 4 buildings, median 8 m (yes); right: 10 buildings, median 8 m (yes).
- **Road pattern**: 25.7 km of road per km² (dense urban grid); main roads near the station: Cumberland Street, North Street, Inner Loop, Saint Paul Street, North Clinton Avenue.
- **Landmarks**: Louise M. Slaughter Rochester Station (building:train_station, 17 m);  (building:yes, 249 m);  (building:yes, 255 m);  (building:yes, 268 m).
- **Water**: Genesee River, Brown's Race, Lake Ontario.
- **Far ring (2–5 km)**: 3.1 % of its buildings are seen from the track (97 of 678 tiles); the far skyline rises above the near one in 17 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Locust Hill Country Club (156°, 9.1 km), Spring House (140°, 7.9 km), Lyndon Baines Johnson Hall (210°, 9.7 km), Brighton High School (142°, 5.6 km); highest terrain silhouette 1.06° at bearing 148°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 2,811 (177) |
| Building cover | 13.2 % |
| Height or levels tagged | 9.9 % (median 2 levels, median 6.4 m, max 135 m) |
| Height spread | 0-6 m: 45, 6-12 m: 139, 12-20 m: 56, 20-40 m: 26, 40-80 m: 10, 80+ m: 3 |
| Roof shapes (0.2 % tagged) | gabled 83.3 %, flat 16.7 % |
| Building types | yes 81.7 %, house 5.2 %, residential 4.8 %, commercial 3 %, apartments 1.2 %, retail 0.6 %, terrace 0.6 %, roof 0.5 % |
| Materials / colours | brick (25), stone (3), sandstone (1), cement_block (1), wood (1), lightblue (4), beige (3), white (3), grey (2), black (2) |
| Roads | 323.1 km, 25.7 km/km² (main roads 7.65 km/km²) |
| Rail | rail 13.91 km, rail:siding 1.49 km, disused 1.41 km, rail:yard 1.15 km, rail:spur 0.56 km |
| Land use | unmapped 78.6 %, parking 6.4 %, park 3.3 %, water 2.7 %, residential 2.3 %, commercial 2.1 %, civic 2 % |
| Platforms / canopies / landmarks | 1 / 0 / 193 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 177 | 0.14 | 12.4 % | 44.1 % | 3,399 | 12 |
| B 0.5–2 km massing | 2,634 | 1.51 | 9.8 % | 11.3 % | 37,149 | 16 |
| C 2–5 km tiles (seen tiles only) | 7,243 | 4.06 | 14 % | 3.1 % | 2,610 | 8 |
| **Total** | | | | | **43,158** (7.1 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 345.2 km of main road and 116.8 km of main line within 10 km; land use unmapped 60.3 %, forest 8 %, park 7.2 %, water 6.8 %, residential 6.1 %.

Far landmarks: Rush Rhees Library (worship:?, 4.2 km); Edward E. Boynton House (house, 3.7 km); Chabad House (building:yes, 4.2 km); First Unitarian Church of Rochester (worship:unitarian_universalist, 4.9 km); The Cinema Theater (worship:?, 2.9 km); Rochester Museum and Science Center (museum, 2.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 10 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 78.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only rochester`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/rochester.json](osm/rochester.json), [ring B massing](osm/rochester.massing.json.gz).
