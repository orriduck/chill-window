# 058 · Wuhan (武汉站)

China · region `central-china` · tier hub · style `cn-hsr-canopy` · platform right in game · travel bearing 163.5° (osm main-line axis within 450 m)

OSM station: [武汉 (node/579971406)](https://www.openstreetmap.org/node/579971406) at 30.60985, 114.418943; name-match, 103 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/30.60985/114.418943)

![2 km OSM map of Wuhan](maps/wuhan.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 31 m along): about 477 m along the track × 308 m deep, footprint 132,528 m², 59.3 m high, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 11 platform features within 800 m (0 tagged covered or sheltered), 4 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 11.2 km of road per km² (town streets); main roads near the station: 白云路, 三环线, 和谐路, 黄鹤路, 团结大道.
- **Water**: 杨春湖, 楠栂河, 东湖港.
- **Far ring (2–5 km)**: 30.5 % of its buildings are seen from the track (199 of 366 tiles); the far skyline rises above the near one in 77 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 25 of 25 buildings of 40 m and taller are seen from the track; landmarks 万林艺术博物馆 (217°, 9.8 km), 武汉大学图书馆 (216°, 9.9 km), 磨山 (186°, 6.4 km), 二七长江大桥 (282°, 6.8 km); highest terrain silhouette 1.14° at bearing 92°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 367 (38) |
| Building cover | 5.2 % |
| Height or levels tagged | 68.9 % (median 1 levels, median 3.2 m, max 86.4 m) |
| Height spread | 0-6 m: 198, 6-12 m: 22, 12-20 m: 7, 20-40 m: 5, 40-80 m: 19, 80+ m: 2 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 44.7 %, industrial 27.2 %, apartments 22.1 %, residential 3 %, roof 1.6 %, commercial 1.1 %, train_station 0.3 % |
| Materials / colours | – |
| Roads | 140.2 km, 11.2 km/km² (main roads 6.4 km/km²) |
| Rail | rail 23.84 km, rail:siding 20.72 km, subway 16.28 km, rail:yard 13.03 km, subway:yard 12.67 km |
| Land use | unmapped 60.5 %, water 12.4 %, construction 6.5 %, forest 5.9 %, industrial 5.3 %, park 4.2 %, residential 2.6 % |
| Platforms / canopies / landmarks | 11 / 4 / 23 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 38 | 0.17 | 47.4 % | 71.1 % | 845 | 12 |
| B 0.5–2 km massing | 329 | 0.52 | 71.4 % | 69.6 % | 4,127 | 14 |
| C 2–5 km tiles (seen tiles only) | 2,116 | 4.75 | 65.9 % | 30.5 % | 6,440 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 25 | 0.04 | 100 % | 100 % | 250 | 1 |
| **Total** | | | | | **11,662** (1.9 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 382.8 km of main road and 166.7 km of main line within 10 km; land use unmapped 35.7 %, water 34.9 %, forest 6.7 %, farmland 5.8 %, residential 4.9 %.

Far landmarks: chimney (chimney, 2.5 km); chimney (chimney, 2.9 km); 楠栂山 (peak, 3.2 km); chimney (chimney, 3.4 km); 东湖塔 (tower, 3.6 km); chimney (chimney, 4.1 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 0 % of buildings.
- 60.5 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only wuhan`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/wuhan.json](osm/wuhan.json), [ring B massing](osm/wuhan.massing.json.gz).
