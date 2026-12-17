# 068 · Xuzhou East (徐州东站)

China · region `north-china-plain` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 345.1° (osm main-line axis within 450 m)

OSM station: [徐州东 (node/7733885004)](https://www.openstreetmap.org/node/7733885004) at 34.269163, 117.300205; name-match, 95 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/34.269163/117.300205)

![2 km OSM map of Xuzhou East](maps/xuzhou-east.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 0 m along): about 212 m along the track × 476 m deep, footprint 51,066 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 9 platform features within 800 m (0 tagged covered or sheltered), 6 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 1 buildings, median 5 m (roof); right: 1 buildings, median 5 m (roof).
- **Road pattern**: 9.1 km of road per km² (town streets); main roads near the station: 站南路, 中央大道, 鲲鹏路, 站北路, 站东路.
- **Water**: 黄河故道.
- **Far ring (2–5 km)**: 82.1 % of its buildings are seen from the track (62 of 69 tiles); the far skyline rises above the near one in 49 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks 狮子山汉楚王墓 (251°, 7.8 km), 徐州汉兵马俑博物馆 (252°, 8.2 km), 寺山子 (64°, 5.8 km), 青龙山 (66°, 6.4 km); highest terrain silhouette 4.12° at bearing 24°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 32 (12) |
| Building cover | 2.6 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 46.9 %, roof 18.8 %, hotel 9.4 %, school 9.4 %, commercial 6.3 %, apartments 3.1 %, train_station 3.1 %, retail 3.1 % |
| Materials / colours | – |
| Roads | 114.7 km, 9.1 km/km² (main roads 7.58 km/km²) |
| Rail | rail 35.03 km, rail:siding 27.49 km, subway:yard 12.5 km, subway 8.35 km, rail:yard 3.85 km |
| Land use | unmapped 77.5 %, residential 8.1 %, railway 3.2 %, civic 2.7 %, industrial 2 %, forest 1.8 %, commercial 1.4 % |
| Platforms / canopies / landmarks | 9 / 6 / 7 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 12 | 0.21 | 0 % | 91.7 % | 234 | 12 |
| B 0.5–2 km massing | 20 | 0.13 | 0 % | 90 % | 350 | 8 |
| C 2–5 km tiles (seen tiles only) | 151 | 0.78 | 0 % | 82.1 % | 1,130 | 8 |
| **Total** | | | | | **1,714** (0.3 % of the 610,000 headroom) | **28** (12.7 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 469.1 km of main road and 248.7 km of main line within 10 km; land use unmapped 79.4 %, residential 6 %, industrial 4 %, water 4 %, forest 1.6 %.

Far landmarks: chimney (chimney, 4.1 km); chimney (chimney, 4.2 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 77.5 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only xuzhou-east`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/xuzhou-east.json](osm/xuzhou-east.json), [ring B massing](osm/xuzhou-east.massing.json.gz).
