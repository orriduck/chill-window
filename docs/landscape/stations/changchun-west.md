# 079 · Changchun West (长春西站)

China · region `manchuria` · tier hub · style `cn-hsr-canopy` · platform left in game · travel bearing 52.1° (osm main-line axis within 450 m)

OSM station: [长春西 (node/9507383335)](https://www.openstreetmap.org/node/9507383335) at 43.874938, 125.193904; name-match, 1408 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.874938/125.193904)

![2 km OSM map of Changchun West](maps/changchun-west.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -30 m along): about 442 m along the track × 188 m deep, footprint 72,162 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 7.7 km of road per km² (sparse, rural); main roads near the station: 安庆路, 飞跃路.
- **Water**: 红旗水库, 西兴隆水库.
- **Far ring (2–5 km)**: 45.9 % of its buildings are seen from the track (101 of 140 tiles); the far skyline rises above the near one in 72 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 81 of 146 buildings of 40 m and taller are seen from the track; landmarks 吉林省音乐厅 (81°, 9.9 km), 欧亚卖场 (136°, 5.2 km), 前进西 (126°, 8.5 km), 伪满洲国中央银行旧址 (83°, 9.9 km); highest terrain silhouette 0.9° at bearing 320°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 41 (4) |
| Building cover | 2.3 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 48.8 %, industrial 24.4 %, roof 12.2 %, school 7.3 %, train_station 2.4 %, warehouse 2.4 %, retail 2.4 % |
| Materials / colours | – |
| Roads | 96.4 km, 7.7 km/km² (main roads 4.17 km/km²) |
| Rail | subway 16.54 km, rail:yard 13.93 km, rail:siding 13.59 km, rail:spur 11.47 km, rail 9.78 km |
| Land use | unmapped 57 %, commercial 12.1 %, residential 9.8 %, park 5.5 %, industrial 5 %, railway 3.6 %, civic 2.9 % |
| Platforms / canopies / landmarks | 2 / 0 / 1 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 4 | 0.07 | 0 % | 100 % | 76 | 12 |
| B 0.5–2 km massing | 37 | 0.22 | 0 % | 70.3 % | 544 | 9 |
| C 2–5 km tiles (seen tiles only) | 566 | 2.38 | 0 % | 45.9 % | 2,590 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 146 | 0.11 | 100 % | 55.5 % | 810 | 1 |
| **Total** | | | | | **4,020** (0.7 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 1000, 2000, 0 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 412 km of main road and 107.8 km of main line within 10 km; land use unmapped 66.7 %, residential 10.6 %, industrial 9.4 %, park 2.6 %, civic 2.5 %.

Far landmarks: tower (tower, 2.9 km); tower (tower, 4.3 km); tower (tower, 4.5 km); tower (tower, 4.6 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 57 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only changchun-west`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/changchun-west.json](osm/changchun-west.json), [ring B massing](osm/changchun-west.massing.json.gz).
