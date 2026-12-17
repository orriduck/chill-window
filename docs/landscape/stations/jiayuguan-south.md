# 048 · Jiayuguan South (嘉峪关南站)

China · region `hexi-desert` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 156.2° (osm main-line axis within 450 m)

OSM station: [嘉峪关 (node/273171648)](https://www.openstreetmap.org/node/273171648) at 39.763841, 98.253941; name-match, 3157 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.763841/98.253941)

![2 km OSM map of Jiayuguan South](maps/jiayuguan-south.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 17 m along): about 87 m along the track × 28 m deep, footprint 2,063 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 1 buildings, median 8 m (yes); right: 0 buildings, median – m (none).
- **Road pattern**: 3.9 km of road per km² (sparse, rural); main roads near the station: 迎宾西路, 嘉文路, 西环南路.
- **Water**: 讨赖河, 迎宾湖.
- **Far ring (2–5 km)**: 72.2 % of its buildings are seen from the track (41 of 56 tiles); the far skyline rises above the near one in 42 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks 嘉峪关 (324°, 5.3 km); highest terrain silhouette 1.62° at bearing 208°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 22 (2) |
| Building cover | 0.2 % |
| Height or levels tagged | 4.5 % (median 1 levels, median 3.2 m, max 3.2 m) |
| Height spread | 0-6 m: 1, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 86.4 %, train_station 9.1 %, roof 4.5 % |
| Materials / colours | – |
| Roads | 48.7 km, 3.9 km/km² (main roads 2.57 km/km²) |
| Rail | rail:siding 35.42 km, rail:yard 34.53 km, rail 12.8 km, construction:spur 2.17 km, rail:spur 1.71 km |
| Land use | unmapped 75.3 %, residential 7.8 %, park 5.3 %, civic 4.4 %, railway 2.5 %, water 2.4 %, industrial 1.8 % |
| Platforms / canopies / landmarks | 2 / 0 / 4 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 2 | 0.00 | 0 % | 100 % | 32 | 12 |
| B 0.5–2 km massing | 20 | 0.02 | 5 % | 75 % | 224 | 4 |
| C 2–5 km tiles (seen tiles only) | 144 | 0.27 | 31.9 % | 72.2 % | 840 | 8 |
| **Total** | | | | | **1,096** (0.2 % of the 610,000 headroom) | **24** (10.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 220.5 km of main road and 146.5 km of main line within 10 km; land use unmapped 82.2 %, industrial 12.7 %, water 1.4 %, residential 1.3 %, park 0.7 %.

Far landmarks: chimney (chimney, 2.1 km); tower (tower, 2.8 km); tower (tower, 2.9 km); chimney (chimney, 3.2 km); tower (tower, 3.6 km); 西部明珠气象塔 (tower, 3.7 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 5 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 75.3 % of the circle has no land-use polygon.
- Only 22 buildings mapped against 49 km of road: buildings are likely under-mapped (check satellite / Overture).

## References

Visual references not collected yet: `npm run refs:stations -- visual --only jiayuguan-south`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/jiayuguan-south.json](osm/jiayuguan-south.json), [ring B massing](osm/jiayuguan-south.massing.json.gz).
