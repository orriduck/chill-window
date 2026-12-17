# 067 · Bengbu South (蚌埠南站)

China · region `north-china-plain` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 332.3° (route-bearing (no main rail line within 450 m))

OSM station: [蚌埠南 (node/6234311904)](https://www.openstreetmap.org/node/6234311904) at 32.903685, 117.436787; name-match, 508 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/32.903685/117.436787)

![2 km OSM map of Bengbu South](maps/bengbu-south.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 21 m along): about 440 m along the track × 228 m deep, footprint 57,376 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 5 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 6.6 km of road per km² (sparse, rural); main roads near the station: 学府路, 学翰路, 凤安路, 凤德西路, 高铁东路.
- **Far ring (2–5 km)**: 56.7 % of its buildings are seen from the track (37 of 61 tiles); the far skyline rises above the near one in 37 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 3 of 3 buildings of 40 m and taller are seen from the track; landmarks 天洋国际 (303°, 8.8 km), 投资大厦 (298°, 7.1 km), building:yes (326°, 9.1 km), building:yes (326°, 9.1 km); highest terrain silhouette 1.92° at bearing 6°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 99 (18) |
| Building cover | 2.2 % |
| Height or levels tagged | 2 % (median 23 levels, median 73.6 m, max 73.6 m) |
| Height spread | 0-6 m: 0, 6-12 m: 1, 12-20 m: 0, 20-40 m: 0, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 80.8 %, industrial 12.1 %, commercial 3 %, collapsed 1 %, school 1 %, stadium 1 %, train_station 1 % |
| Materials / colours | – |
| Roads | 82.4 km, 6.6 km/km² (main roads 4.99 km/km²) |
| Rail | rail 17.39 km, rail:siding 8.22 km, rail:crossover 1.78 km, rail:spur 0.87 km |
| Land use | unmapped 54.6 %, park 14.8 %, civic 13.2 %, residential 10.8 %, forest 3.8 %, industrial 1.7 %, commercial 0.8 % |
| Platforms / canopies / landmarks | 5 / 2 / 3 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 18 | 0.07 | 11.1 % | 94.4 % | 246 | 12 |
| B 0.5–2 km massing | 81 | 0.20 | 0 % | 80.2 % | 996 | 10 |
| C 2–5 km tiles (seen tiles only) | 120 | 0.51 | 1.7 % | 56.7 % | 660 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 3 | 0.01 | 100 % | 100 % | 30 | 1 |
| **Total** | | | | | **1,932** (0.3 % of the 610,000 headroom) | **31** (14.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000 m along the track (no surface track at -2000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 350.1 km of main road and 174.8 km of main line within 10 km; land use unmapped 73 %, park 8.5 %, residential 5.8 %, water 4.3 %, forest 3.2 %.

Far landmarks: 计时计分塔 (tower, 3.7 km); 广电发射塔 (tower, 4.4 km); 西芦山 (peak, 4.4 km); 老山 (peak, 4.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 54.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only bengbu-south`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/bengbu-south.json](osm/bengbu-south.json), [ring B massing](osm/bengbu-south.massing.json.gz).
