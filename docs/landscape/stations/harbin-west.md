# 081 · Harbin West (哈尔滨西站)

China · region `manchuria` · tier hub · style `cn-hsr-canopy` · platform left in game · travel bearing 32.6° (osm main-line axis within 450 m)

OSM station: [哈尔滨西 (node/2155516551)](https://www.openstreetmap.org/node/2155516551) at 45.705144, 126.572324; name-match, 569 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/45.705144/126.572324)

![2 km OSM map of Harbin West](maps/harbin-west.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -47 m along): about 449 m along the track × 309 m deep, footprint 118,929 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 10 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 11.8 km of road per km² (town streets); main roads near the station: 中兴右街, 西站大街, 哈尔滨大街, 铁晶街, 和谐大桥.
- **Landmarks**: 哈尔滨西站 (building:train_station, 48 m); 哈尔滨西站 (building:train_station, 147 m).
- **Water**: 何家沟河, 西河沟.
- **Far ring (2–5 km)**: 12.7 % of its buildings are seen from the track (193 of 696 tiles); the far skyline rises above the near one in 75 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 26 of 50 buildings of 40 m and taller are seen from the track; landmarks 龙塔 (60°, 9.1 km), 圣·伊维尔教堂 (33°, 7.4 km), 哈尔滨犹太历史文化博物馆 (24°, 7.5 km), 哈尔滨冰雪大世界 (355°, 7.5 km); highest terrain silhouette 2.1° at bearing 142°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 772 (21) |
| Building cover | 8.9 % |
| Height or levels tagged | 0.3 % (median 6 levels, median 19.2 m, max 19.2 m) |
| Height spread | 0-6 m: 0, 6-12 m: 1, 12-20 m: 1, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 82.1 %, apartments 14 %, residential 2.2 %, commercial 1 %, roof 0.3 %, train_station 0.1 %, school 0.1 %, retail 0.1 % |
| Materials / colours | – |
| Roads | 148.3 km, 11.8 km/km² (main roads 8.78 km/km²) |
| Rail | rail:siding 23.92 km, rail 22.56 km, subway 8.19 km, rail:crossover 1.49 km, rail:yard 1.21 km |
| Land use | unmapped 42.5 %, residential 33.6 %, park 8.6 %, industrial 3.6 %, railway 3.4 %, commercial 3.4 %, construction 3 % |
| Platforms / canopies / landmarks | 10 / 0 / 20 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 21 | 0.16 | 4.8 % | 71.4 % | 306 | 12 |
| B 0.5–2 km massing | 751 | 0.96 | 0.1 % | 51.1 % | 9,577 | 15 |
| C 2–5 km tiles (seen tiles only) | 4,804 | 6.59 | 1.2 % | 12.7 % | 6,520 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 50 | 0.09 | 100 % | 52 % | 260 | 1 |
| **Total** | | | | | **16,663** (2.7 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 709.6 km of main road and 208.9 km of main line within 10 km; land use unmapped 45.1 %, residential 14.3 %, park 7.7 %, water 7.2 %, industrial 6.6 %.

Far landmarks: 10栋 (building:apartments, 3.6 km); 银泰城F座写字楼 (building:yes, 4.7 km); building:yes (building:yes, 4.2 km); building:yes (building:yes, 4.2 km); building:yes (building:yes, 4.2 km); building:yes (building:yes, 4.2 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 42.5 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only harbin-west`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/harbin-west.json](osm/harbin-west.json), [ring B massing](osm/harbin-west.massing.json.gz).
