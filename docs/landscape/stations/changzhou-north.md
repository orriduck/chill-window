# 065 · Changzhou North (常州北站)

China · region `jiangnan` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 293.1° (osm main-line axis within 450 m)

OSM station: [常州北 (node/9262932759)](https://www.openstreetmap.org/node/9262932759) at 31.856108, 119.950716; name-match, 438 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/31.856108/119.950716)

![2 km OSM map of Changzhou North](maps/changzhou-north.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 17 m along): about 418 m along the track × 88 m deep, footprint 32,382 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 3 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 2 buildings, median 8 m (yes); right: 3 buildings, median 8 m (yes, train_station).
- **Road pattern**: 13.6 km of road per km² (town streets); main roads near the station: 沪蓉高速, 长江北路, 辽河路, 龙须路, 乐山路.
- **Water**: 新澡港河, 新龙湖, 新藻港河.
- **Far ring (2–5 km)**: 17.5 % of its buildings are seen from the track (168 of 408 tiles); the far skyline rises above the near one in 68 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 225 of 513 buildings of 40 m and taller are seen from the track; landmarks 文笔塔 (169°, 9.3 km), 中华恐龙园 (129°, 5.5 km), 常州火车站 (167°, 7.7 km), building:train_station (168°, 7.8 km); highest terrain silhouette 0.61° at bearing 180°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 716 (14) |
| Building cover | 6.5 % |
| Height or levels tagged | 2.7 % (median – levels, median 85 m, max 149.2 m) |
| Height spread | 0-6 m: 0, 6-12 m: 1, 12-20 m: 1, 20-40 m: 4, 40-80 m: 1, 80+ m: 12 |
| Roof shapes (0 % tagged) | – |
| Building types | apartments 46.4 %, yes 41.1 %, university 5 %, college 2.1 %, school 1.8 %, retail 1.4 %, office 0.8 %, train_station 0.4 % |
| Materials / colours | glass (2), #6686BB (1), #cccccc (1) |
| Roads | 171.5 km, 13.6 km/km² (main roads 8 km/km²) |
| Rail | subway 8.28 km, rail 8.05 km, rail:siding 4.34 km, construction 3.21 km, rail:yard 1.56 km |
| Land use | unmapped 27.9 %, industrial 24.6 %, residential 14.1 %, forest 6.7 %, park 6.2 %, construction 5.7 %, water 5.4 % |
| Platforms / canopies / landmarks | 3 / 0 / 27 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 14 | 0.06 | 0 % | 85.7 % | 359 | 12 |
| B 0.5–2 km massing | 702 | 0.78 | 2.7 % | 37.3 % | 12,447 | 14 |
| C 2–5 km tiles (seen tiles only) | 2,993 | 3.70 | 1.1 % | 17.5 % | 5,430 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 513 | 0.40 | 100 % | 43.9 % | 2,250 | 1 |
| **Total** | | | | | **20,486** (3.4 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 608.8 km of main road and 105 km of main line within 10 km; land use unmapped 57.6 %, industrial 13.1 %, residential 11.9 %, water 4.3 %, construction 3.7 %.

Far landmarks: 江南环球港 (building:retail, 2.6 km); building:commercial (building:commercial, 2.8 km); building:commercial (building:commercial, 2.8 km); building:commercial (building:commercial, 2.9 km); building:commercial (building:commercial, 2.9 km); building:commercial (building:commercial, 4.7 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only changzhou-north`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/changzhou-north.json](osm/changzhou-north.json), [ring B massing](osm/changzhou-north.massing.json.gz).
