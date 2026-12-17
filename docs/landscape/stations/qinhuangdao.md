# 075 · Qinhuangdao (秦皇岛站)

China · region `north-china-plain` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 89.5° (osm main-line axis within 450 m)

OSM station: [秦皇岛 (node/3523553900)](https://www.openstreetmap.org/node/3523553900) at 39.964861, 119.586319; name-match, 625 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.964861/119.586319)

![2 km OSM map of Qinhuangdao](maps/qinhuangdao.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -18 m along): about 191 m along the track × 52 m deep, footprint 9,310 m², 1 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 6 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 4.9 km of road per km² (sparse, rural); main roads near the station: 迎宾路, 北环路, 华耀路.
- **Far ring (2–5 km)**: 20 % of its buildings are seen from the track (120 of 253 tiles); the far skyline rises above the near one in 65 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 1 buildings of 40 m and taller are seen from the track; landmarks 世纪楼 (215°, 8.2 km), 烟台山 (251°, 9.4 km); highest terrain silhouette 1.36° at bearing 42°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 32 (3) |
| Building cover | 0.4 % |
| Height or levels tagged | 3.1 % (median 1 levels, median 4.8 m, max 4.8 m) |
| Height spread | 0-6 m: 1, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | apartments 43.8 %, yes 34.4 %, school 9.4 %, commercial 6.3 %, train_station 3.1 %, kindergarten 3.1 % |
| Materials / colours | – |
| Roads | 61.5 km, 4.9 km/km² (main roads 3.89 km/km²) |
| Rail | rail 44.34 km, rail:siding 13.36 km, rail:yard 7.12 km, rail:crossover 1.22 km, disused:siding 0.71 km |
| Land use | unmapped 64.6 %, residential 26.1 %, construction 2.8 %, civic 2.6 %, industrial 1.6 %, commercial 1.3 %, park 0.8 % |
| Platforms / canopies / landmarks | 6 / 0 / 8 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 3 | 0.01 | 33.3 % | 100 % | 51 | 12 |
| B 0.5–2 km massing | 29 | 0.04 | 0 % | 79.3 % | 317 | 5 |
| C 2–5 km tiles (seen tiles only) | 2,101 | 2.38 | 0.4 % | 20 % | 4,010 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 1 | 0.00 | 100 % | 100 % | 10 | 1 |
| **Total** | | | | | **4,388** (0.7 % of the 610,000 headroom) | **26** (11.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 332.5 km of main road and 269.3 km of main line within 10 km; land use unmapped 83.3 %, residential 7 %, industrial 5 %, civic 1.9 %, park 1 %.

Far landmarks: tower (tower, 2.9 km); tower (tower, 2.9 km); chimney (chimney, 2.9 km); chimney (chimney, 3.1 km); tower (tower, 3.6 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 64.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only qinhuangdao`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/qinhuangdao.json](osm/qinhuangdao.json), [ring B massing](osm/qinhuangdao.massing.json.gz).
