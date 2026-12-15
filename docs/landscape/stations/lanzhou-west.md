# 051 · Lanzhou West (兰州西站)

China · region `hexi-desert` · tier hub · style `cn-hsr-canopy` · platform left in game · travel bearing 101.1° (osm main-line axis within 450 m)

OSM station: [兰州西 (node/3481086575)](https://www.openstreetmap.org/node/3481086575) at 36.067584, 103.749284; name-match, 276 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/36.067584/103.749284)

![2 km OSM map of Lanzhou West](maps/lanzhou-west.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -10 m along): about 238 m along the track × 373 m deep, footprint 56,471 m², 39.55 m high, roof shape not in OSM (take it from photos), roof colour #bde1f6, walls #f2eec8.
- **Platforms and canopies**: 24 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 14.4 km of road per km² (town streets); main roads near the station: 建西西路, 金城大道.
- **Water**: 黄河, 鱼沼, 宜海.
- **Far ring (2–5 km)**: 19.7 % of its buildings are seen from the track (274 of 629 tiles); the far skyline rises above the near one in 101 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 33 of 248 buildings of 40 m and taller are seen from the track; landmarks 观云楼 (104°, 9.6 km), 兰州西关清真大寺 (99°, 5.5 km), 金天观 (99°, 5.0 km), 兰州地震博物馆 (340°, 5.6 km); highest terrain silhouette 6.47° at bearing 44°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 2,039 (21) |
| Building cover | 17.1 % |
| Height or levels tagged | 12.9 % (median 6 levels, median 25 m, max 100 m) |
| Height spread | 0-6 m: 1, 6-12 m: 7, 12-20 m: 28, 20-40 m: 141, 40-80 m: 67, 80+ m: 20 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 90.7 %, apartments 6 %, warehouse 1.4 %, industrial 0.5 %, residential 0.3 %, commercial 0.3 %, school 0.2 %, roof 0.1 % |
| Materials / colours | #f2eec8 (1) |
| Roads | 181.5 km, 14.4 km/km² (main roads 3.98 km/km²) |
| Rail | rail:siding 28.72 km, rail 26.73 km, rail:yard 11.45 km, subway 7.88 km, rail:spur 6.74 km |
| Land use | residential 33.6 %, unmapped 32 %, industrial 9.3 %, construction 7.5 %, railway 6.5 %, civic 3.6 %, park 2.6 % |
| Platforms / canopies / landmarks | 24 / 0 / 157 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 21 | 0.06 | 4.8 % | 95.2 % | 285 | 12 |
| B 0.5–2 km massing | 2,018 | 2.08 | 13 % | 30.7 % | 27,827 | 16 |
| C 2–5 km tiles (seen tiles only) | 4,940 | 4.61 | 7.9 % | 19.7 % | 9,620 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 248 | 0.26 | 100 % | 13.3 % | 330 | 1 |
| **Total** | | | | | **38,062** (6.2 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 388.2 km of main road and 164.3 km of main line within 10 km; land use unmapped 57.5 %, residential 10.8 %, farmland 8.9 %, industrial 4.9 %, park 4.2 %.

Far landmarks: 甘肃省博物馆 (museum, 2.0 km); 甘肃简牍博物馆 (museum, 2.1 km); 金天观 (heritage, 5.0 km); 兰州中心 (building:yes, 2.0 km); 1楼 (building:yes, 2.4 km); 2楼 (building:yes, 2.4 km).

## Gaps in OSM

- Station building has no roof:shape.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 13 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only lanzhou-west`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/lanzhou-west.json](osm/lanzhou-west.json), [ring B massing](osm/lanzhou-west.massing.json.gz).
