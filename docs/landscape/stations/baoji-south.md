# 054 · Baoji South (宝鸡南站)

China · region `central-china` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 96.9° (osm main-line axis within 450 m)

OSM station: [宝鸡 (node/7728028162)](https://www.openstreetmap.org/node/7728028162) at 34.374243, 107.148171; name-match, 4303 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/34.374243/107.148171)

![2 km OSM map of Baoji South](maps/baoji-south.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -27 m along): about 132 m along the track × 47 m deep, footprint 5,099 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 4 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 1 buildings, median 8 m (yes); right: 0 buildings, median – m (none).
- **Road pattern**: 8.7 km of road per km² (town streets); main roads near the station: 文化路, 汉中路, 群众路, 曙光路, 摩天院路.
- **Landmarks**: 北首岭遗址 (archaeological_site, 1404 m).
- **Water**: 金陵河, 渭河, 水鸟湖.
- **Far ring (2–5 km)**: 31.9 % of its buildings are seen from the track (120 of 233 tiles); the far skyline rises above the near one in 73 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 1 buildings of 40 m and taller are seen from the track; landmarks 宝鸡南站 (121°, 8.5 km); highest terrain silhouette 10.37° at bearing 336°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 416 (36) |
| Building cover | 4.5 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 89.2 %, industrial 7.7 %, school 1.4 %, apartments 0.7 %, train_station 0.2 %, commercial 0.2 %, transportation 0.2 %, temple 0.2 % |
| Materials / colours | – |
| Roads | 109 km, 8.7 km/km² (main roads 5.09 km/km²) |
| Rail | rail:yard 19.31 km, rail 10.56 km, rail:siding 6.76 km, rail:spur 1.54 km, rail:crossover 0.37 km |
| Land use | unmapped 42.7 %, residential 24.1 %, water 10.3 %, forest 9.8 %, park 6.7 %, industrial 2.6 %, commercial 1.6 % |
| Platforms / canopies / landmarks | 4 / 0 / 14 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 36 | 0.07 | 0 % | 80.6 % | 531 | 12 |
| B 0.5–2 km massing | 380 | 0.49 | 0 % | 57.4 % | 4,991 | 12 |
| C 2–5 km tiles (seen tiles only) | 1,220 | 1.49 | 0 % | 31.9 % | 3,530 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 1 | 0.00 | 100 % | 100 % | 10 | 1 |
| **Total** | | | | | **9,062** (1.5 % of the 610,000 headroom) | **33** (15 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 278.2 km of main road and 93.4 km of main line within 10 km; land use unmapped 50.8 %, forest 23.5 %, farmland 13.6 %, residential 6.3 %, industrial 2.7 %.

Far landmarks: 宝鸡市体育场 (building:stadium, 2.4 km); 宝鸡青铜器博物院 (museum, 4.8 km); water_tower (water_tower, 2.1 km); water_tower (water_tower, 2.6 km); water_tower (water_tower, 2.7 km); water_tower (water_tower, 2.9 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 42.7 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only baoji-south`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/baoji-south.json](osm/baoji-south.json), [ring B massing](osm/baoji-south.massing.json.gz).
