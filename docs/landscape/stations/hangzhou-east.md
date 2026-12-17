# 062 · Hangzhou East (杭州东站)

China · region `jiangnan` · tier hub · style `cn-hsr-canopy` · platform right in game · travel bearing 144.2° (osm main-line axis within 450 m)

OSM station: [杭州东 (node/7160108921)](https://www.openstreetmap.org/node/7160108921) at 30.293549, 120.208203; name-match, 431 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/30.293549/120.208203)

![2 km OSM map of Hangzhou East](maps/hangzhou-east.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 9 m along): about 292 m along the track × 499 m deep, footprint 142,516 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 35 platform features within 800 m (28 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 1 buildings, median 9 m (transportation); right: 0 buildings, median – m (none).
- **Road pattern**: 18.7 km of road per km² (dense urban grid); main roads near the station: 新塘路, 天城路, 铁路出发落客平台, 鸿泰路, 全福桥路.
- **Landmarks**: 火车东站 (building:transportation, 16 m); 杭州东 (building:train_station, 68 m); 火车东站 (building:transportation, 124 m); 杭州东 (building:train_station, 259 m).
- **Water**: 官河, 弄口港, 京杭运河三堡段（南）.
- **Far ring (2–5 km)**: 9.8 % of its buildings are seen from the track (172 of 574 tiles); the far skyline rises above the near one in 81 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 201 of 990 buildings of 40 m and taller are seen from the track; landmarks 雷峰塔 (223°, 9.0 km), 杭州城中香格里拉酒店 (234°, 6.0 km), 杭州大剧院 (177°, 5.2 km), 杭州奥林匹克体育博览中心体育场 (167°, 7.1 km); highest terrain silhouette 1.79° at bearing 340°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 846 (24) |
| Building cover | 8.9 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | apartments 55.9 %, yes 23.3 %, residential 7.4 %, school 5.3 %, commercial 2.6 %, transportation 2.5 %, train_station 1.2 %, no 0.4 % |
| Materials / colours | – |
| Roads | 235.1 km, 18.7 km/km² (main roads 12.42 km/km²) |
| Rail | subway 34.12 km, rail:siding 27.58 km, rail 25.73 km, construction 6.68 km, rail:yard 3.93 km |
| Land use | unmapped 44.3 %, residential 28.6 %, park 6.7 %, construction 6.4 %, commercial 4.1 %, railway 3.4 %, water 2.7 % |
| Platforms / canopies / landmarks | 35 / 2 / 16 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 24 | 0.30 | 0 % | 79.2 % | 474 | 12 |
| B 0.5–2 km massing | 822 | 0.84 | 0 % | 37.1 % | 10,698 | 16 |
| C 2–5 km tiles (seen tiles only) | 4,853 | 5.01 | 2.6 % | 9.8 % | 5,500 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 990 | 0.96 | 100 % | 20.3 % | 2,010 | 1 |
| **Total** | | | | | **18,682** (3.1 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 844.8 km of main road and 198 km of main line within 10 km; land use unmapped 34.5 %, residential 17.2 %, water 14.2 %, park 8.4 %, forest 6.6 %.

Far landmarks: 闸弄口 (building:train_station, 2.0 km); 艮山门 (building:yes, 2.9 km); 御道 (building:train_station, 2.9 km); 三堡 (building:train_station, 3.1 km); 杭氧 (building:train_station, 3.3 km); 打铁关 (building:train_station, 3.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 44.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only hangzhou-east`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/hangzhou-east.json](osm/hangzhou-east.json), [ring B massing](osm/hangzhou-east.massing.json.gz).
