# 083 · Jiamusi (佳木斯站)

China · region `manchuria` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 69.5° (osm main-line axis within 450 m)

OSM station: [佳木斯 (node/2185005492)](https://www.openstreetmap.org/node/2185005492) at 46.801709, 130.375888; name-match, 1224 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/46.801709/130.375888)

![2 km OSM map of Jiamusi](maps/jiamusi.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -8 m along): about 189 m along the track × 246 m deep, footprint 23,738 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 7 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 11.9 km of road per km² (town streets); main roads near the station: 站前路, 升平街, 和平街, 顺和街, 林海路.
- **Far ring (2–5 km)**: 79.5 % of its buildings are seen from the track (30 of 31 tiles); the far skyline rises above the near one in 13 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 1.29° at bearing 150°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 141 (32) |
| Building cover | 1.2 % |
| Height or levels tagged | 0.7 % (median 7 levels, median 22.4 m, max 22.4 m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 1, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 85.8 %, residential 8.5 %, dormitory 1.4 %, college 1.4 %, apartments 0.7 %, train_station 0.7 %, industrial 0.7 %, garage 0.7 % |
| Materials / colours | – |
| Roads | 149.1 km, 11.9 km/km² (main roads 6.07 km/km²) |
| Rail | rail 18.9 km, rail:siding 11.02 km, rail:yard 10.23 km, rail:spur 7.7 km, rail:crossover 1.81 km |
| Land use | unmapped 77 %, park 7.1 %, residential 3.7 %, railway 3.5 %, industrial 2.7 %, civic 2.6 %, farmland 1.8 % |
| Platforms / canopies / landmarks | 7 / 0 / 15 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 32 | 0.05 | 0 % | 87.5 % | 536 | 12 |
| B 0.5–2 km massing | 109 | 0.10 | 0.9 % | 93.6 % | 1,240 | 9 |
| C 2–5 km tiles (seen tiles only) | 78 | 0.13 | 0 % | 79.5 % | 570 | 8 |
| **Total** | | | | | **2,346** (0.4 % of the 610,000 headroom) | **29** (13.2 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 220.4 km of main road and 100.9 km of main line within 10 km; land use unmapped 79.3 %, water 7.2 %, residential 5.4 %, industrial 3.6 %, forest 1.9 %.

Far landmarks: chimney (chimney, 3.7 km); chimney (chimney, 4.0 km); tower (tower, 4.8 km); tower (tower, 4.8 km); tower (tower, 4.9 km); chimney (chimney, 4.9 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 77 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only jiamusi`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/jiamusi.json](osm/jiamusi.json), [ring B massing](osm/jiamusi.massing.json.gz).
