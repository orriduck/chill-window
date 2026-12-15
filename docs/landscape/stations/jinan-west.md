# 070 · Jinan West (济南西站)

China · region `north-china-plain` · tier hub · style `cn-hsr-canopy` · platform right in game · travel bearing 359.6° (osm main-line axis within 450 m)

OSM station: [济南西 (node/7733885005)](https://www.openstreetmap.org/node/7733885005) at 36.668804, 116.886005; name-match, 380 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/36.668804/116.886005)

![2 km OSM map of Jinan West](maps/jinan-west.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 33 m along): about 471 m along the track × 308 m deep, footprint 125,679 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 9 platform features within 800 m (7 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 13.7 km of road per km² (town streets); main roads near the station: 威海路, 复兴路, 开创路, 顺安路, 齐州路.
- **Water**: 腊山河, 小清河.
- **Far ring (2–5 km)**: 54.5 % of its buildings are seen from the track (125 of 168 tiles); the far skyline rises above the near one in 77 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 37 of 57 buildings of 40 m and taller are seen from the track; landmarks 泉城欧乐堡梦幻世界 (333°, 9.3 km), 明珠国际商务港 (91°, 9.0 km), 银河大厦 (99°, 9.5 km), 济南银工大厦 (96°, 9.0 km); highest terrain silhouette 1.8° at bearing 158°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 170 (15) |
| Building cover | 4.8 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 85.3 %, apartments 5.3 %, train_station 2.9 %, commercial 2.9 %, transportation 2.4 %, roof 1.2 % |
| Materials / colours | – |
| Roads | 172.8 km, 13.7 km/km² (main roads 10.39 km/km²) |
| Rail | rail:yard 32.22 km, rail 27.94 km, subway 17.09 km, rail:siding 14.36 km, construction 8.16 km |
| Land use | unmapped 50.2 %, residential 15.4 %, construction 12 %, commercial 6.2 %, civic 4.7 %, railway 2.8 %, park 2.8 % |
| Platforms / canopies / landmarks | 9 / 1 / 14 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 15 | 0.21 | 0 % | 100 % | 483 | 12 |
| B 0.5–2 km massing | 155 | 0.40 | 0 % | 92.3 % | 2,210 | 14 |
| C 2–5 km tiles (seen tiles only) | 470 | 1.00 | 0.6 % | 54.5 % | 2,810 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 57 | 0.07 | 100 % | 64.9 % | 370 | 1 |
| **Total** | | | | | **5,873** (1 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 550.2 km of main road and 312.5 km of main line within 10 km; land use unmapped 59.4 %, water 8.3 %, park 8.1 %, residential 7.5 %, farmland 3.7 %.

Far landmarks: 腊山 (peak, 3.5 km); tower (tower, 4.0 km); 任家山口 (peak, 4.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 50.2 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only jinan-west`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/jinan-west.json](osm/jinan-west.json), [ring B massing](osm/jinan-west.massing.json.gz).
