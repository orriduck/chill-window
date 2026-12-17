# 072 · Tianjin South (天津南站)

China · region `north-china-plain` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 6.2° (osm main-line axis within 450 m)

OSM station: [天津南 (node/10589687035)](https://www.openstreetmap.org/node/10589687035) at 39.056049, 117.054501; name-match, 647 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.056049/117.054501)

![2 km OSM map of Tianjin South](maps/tianjin-south.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -1 m along): about 446 m along the track × 149 m deep, footprint 37,743 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 8.6 km of road per km² (town streets); main roads near the station: 汇贤道, 新风道, 柳静路, 瑞康路, 枫雅道.
- **Landmarks**: 杨伍庄 (building:yes, 1430 m); 杨伍庄 (building:yes, 1499 m).
- **Far ring (2–5 km)**: 53.1 % of its buildings are seen from the track (203 of 241 tiles); the far skyline rises above the near one in 95 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 2 of 2 buildings of 40 m and taller are seen from the track; landmarks 天津动物园 (73°, 9.6 km), 周恩来邓颖超纪念馆 (65°, 9.9 km), 鞍山西道 (49°, 10.0 km), 天津科技金融大厦 (55°, 7.0 km); highest terrain silhouette 0.56° at bearing 300°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 185 (1) |
| Building cover | 2.6 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (3.2 % tagged) | gabled 83.3 %, hipped 16.7 % |
| Building types | yes 74.6 %, apartments 24.3 %, train_station 0.5 %, commercial 0.5 % |
| Materials / colours | – |
| Roads | 108.2 km, 8.6 km/km² (main roads 7.72 km/km²) |
| Rail | rail 8 km, subway 4.42 km, rail:siding 4.07 km, construction 2.94 km, subway:siding 0.32 km |
| Land use | unmapped 25.5 %, farmland 20.9 %, residential 17.3 %, forest 13.4 %, park 13.2 %, commercial 5 %, water 1.9 % |
| Platforms / canopies / landmarks | 2 / 0 / 2 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 1 | 0.04 | 0 % | 100 % | 46 | 12 |
| B 0.5–2 km massing | 184 | 0.29 | 0 % | 70.1 % | 2,080 | 9 |
| C 2–5 km tiles (seen tiles only) | 833 | 1.67 | 4.2 % | 53.1 % | 5,100 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 2 | 0.00 | 100 % | 100 % | 20 | 1 |
| **Total** | | | | | **7,246** (1.2 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, 0, 1000, 2000 m along the track (no surface track at -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 463.8 km of main road and 136.8 km of main line within 10 km; land use unmapped 41.2 %, farmland 20.6 %, water 9.9 %, residential 9.1 %, park 5.5 %.

Far landmarks: 高银117 (building:construction, 4.3 km); 天津工业大学教师公寓 (building:apartments, 4.2 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 3 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only tianjin-south`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/tianjin-south.json](osm/tianjin-south.json), [ring B massing](osm/tianjin-south.massing.json.gz).
