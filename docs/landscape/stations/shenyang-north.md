# 077 · Shenyang North (沈阳北站)

China · region `manchuria` · tier hub · style `cn-hsr-canopy` · platform left in game · travel bearing 65.4° (osm main-line axis within 450 m)

OSM station: [沈阳北 (node/676578837)](https://www.openstreetmap.org/node/676578837) at 41.817335, 123.429435; name-match, 300 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.817335/123.429435)

![2 km OSM map of Shenyang North](maps/shenyang-north.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -7 m along): about 543 m along the track × 373 m deep, footprint 115,743 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 13 km of road per km² (town streets); main roads near the station: 友好街, 惠工东一街, 北站路, 北陵大街, 北站二路.
- **Landmarks**: 沈阳北站 (building:yes, 34 m); 沈阳北站 (building:yes, 128 m); 辽宁总站旧址 (building, 1215 m); 辽宁总站旧址 (building, 1224 m).
- **Water**: 新开河.
- **Far ring (2–5 km)**: 10.6 % of its buildings are seen from the track (107 of 301 tiles); the far skyline rises above the near one in 86 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 19 of 22 buildings of 40 m and taller are seen from the track; landmarks 沈阳市图书馆 (178°, 6.6 km), 中国工业博物馆 (272°, 6.7 km), building:yes (180°, 6.9 km), building:yes (180°, 6.9 km); highest terrain silhouette 4.12° at bearing 114°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 184 (1) |
| Building cover | 3.5 % |
| Height or levels tagged | 12.5 % (median 6 levels, median 19.2 m, max 128 m) |
| Height spread | 0-6 m: 0, 6-12 m: 4, 12-20 m: 11, 20-40 m: 3, 40-80 m: 4, 80+ m: 1 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 84.2 %, commercial 3.3 %, school 3.3 %, residential 3.3 %, apartments 2.7 %, mosque 2.2 %, roof 0.5 %, train_station 0.5 % |
| Materials / colours | – |
| Roads | 163.8 km, 13 km/km² (main roads 9.3 km/km²) |
| Rail | rail 29.28 km, subway 22.83 km, rail:siding 13.48 km, rail:yard 9.91 km, rail:crossover 3 km |
| Land use | unmapped 80.7 %, commercial 5.9 %, park 3.9 %, civic 3.6 %, railway 3.2 %, water 1.3 %, industrial 0.5 % |
| Platforms / canopies / landmarks | 0 / 0 / 31 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 1 | 0.12 | 100 % | 100 % | 100 | 12 |
| B 0.5–2 km massing | 183 | 0.33 | 12 % | 40.4 % | 2,784 | 11 |
| C 2–5 km tiles (seen tiles only) | 1,934 | 2.85 | 3.8 % | 10.6 % | 2,710 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 22 | 0.04 | 100 % | 86.4 % | 190 | 1 |
| **Total** | | | | | **5,784** (0.9 % of the 610,000 headroom) | **32** (14.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 537.1 km of main road and 288.5 km of main line within 10 km; land use unmapped 51.3 %, residential 20.3 %, industrial 8 %, civic 5.8 %, water 5.4 %.

Far landmarks: 沈阳中心大厦 (building:construction, 4.5 km); 辽宁广播电视塔 (tower, 4.1 km); 辽宁宾馆 (building, 3.4 km); 沈阳故宫 (attraction, 2.9 km); 三井洋行大楼旧址 (building, 3.2 km); 奉天警察署旧址 (building, 3.2 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- No platforms mapped within 800 m.
- Only 13 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 80.7 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only shenyang-north`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/shenyang-north.json](osm/shenyang-north.json), [ring B massing](osm/shenyang-north.massing.json.gz).
