# 060 · Hefei South (合肥南站)

China · region `central-china` · tier hub · style `cn-hsr-canopy` · platform right in game · travel bearing 86° (osm main-line axis within 450 m)

OSM station: [合肥南 (node/7197518162)](https://www.openstreetmap.org/node/7197518162) at 31.800299, 117.284875; name-match, 485 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/31.800299/117.284875)

![2 km OSM map of Hefei South](maps/hefei-south.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 3 m along): about 457 m along the track × 388 m deep, footprint 148,786 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 5 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 17.7 km of road per km² (town streets); main roads near the station: 合肥绕城高速, 繁华大道, 徽州大道, 西落客平台, 东落客平台.
- **Water**: 十五里河, 许小河, 海棠湾.
- **Far ring (2–5 km)**: 34.1 % of its buildings are seen from the track (133 of 237 tiles); the far skyline rises above the near one in 106 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 99 of 113 buildings of 40 m and taller are seen from the track; landmarks 安徽博物院 (274°, 6.7 km), Anhui Art Museum (272°, 6.4 km), 安农大 (341°, 7.1 km), 和颐酒店 (352°, 7.2 km); highest terrain silhouette 0.66° at bearing 246°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 61 (2) |
| Building cover | 2.2 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 82 %, service 8.2 %, commercial 4.9 %, train_station 1.6 %, garage 1.6 %, roof 1.6 % |
| Materials / colours | – |
| Roads | 221.9 km, 17.7 km/km² (main roads 12.13 km/km²) |
| Rail | subway 26.36 km, rail:siding 25.09 km, rail 17.23 km, rail:yard 4.8 km, rail:crossover 0.37 km |
| Land use | unmapped 42.6 %, park 25.7 %, residential 16.2 %, commercial 8.6 %, industrial 3.1 %, civic 2.1 %, water 0.9 % |
| Platforms / canopies / landmarks | 5 / 0 / 15 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 2 | 0.15 | 0 % | 100 % | 44 | 12 |
| B 0.5–2 km massing | 59 | 0.12 | 0 % | 89.8 % | 983 | 12 |
| C 2–5 km tiles (seen tiles only) | 982 | 1.81 | 7.7 % | 34.1 % | 3,220 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 113 | 0.18 | 100 % | 87.6 % | 990 | 1 |
| **Total** | | | | | **5,237** (0.9 % of the 610,000 headroom) | **33** (15 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 1156.7 km of main road and 136.1 km of main line within 10 km; land use unmapped 33.1 %, residential 26.1 %, industrial 12 %, commercial 9.2 %, park 7.8 %.

Far landmarks: building:commercial (building:commercial, 2.7 km); building:commercial (building:commercial, 2.8 km); building:commercial (building:commercial, 4.0 km); building:commercial (building:commercial, 4.0 km); tower (tower, 3.1 km); tower (tower, 3.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 42.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only hefei-south`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/hefei-south.json](osm/hefei-south.json), [ring B massing](osm/hefei-south.massing.json.gz).
