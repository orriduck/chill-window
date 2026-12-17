# 084 · Fuyuan (抚远站)

China · region `manchuria` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 66.8° (route-bearing (no main rail line within 450 m))

OSM station: [抚远客运站 (way/273458969)](https://www.openstreetmap.org/way/273458969) at 48.362347, 134.281611; name-match, 673 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/48.362347/134.281611)

![2 km OSM map of Fuyuan](maps/fuyuan.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -10 m along): about 52 m along the track × 51 m deep, footprint 1,049 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 13 buildings, median 8 m (yes); right: 11 buildings, median 8 m (yes).
- **Road pattern**: 5.8 km of road per km² (sparse, rural); main roads near the station: 正阳路, 平安街, 黄河路, 佛山路, 泰山街.
- **Water**: 黑龙江 Амур, 浓江, 黑龙江/Амур.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 78 tiles); the far skyline rises above the near one in 12 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks 城山 (75°, 7.3 km), 大蜂场山 (157°, 8.3 km); highest terrain silhouette 11.31° at bearing 214°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,635 (223) |
| Building cover | 6.2 % |
| Height or levels tagged | 0.1 % (median 6 levels, median 19.2 m, max 19.2 m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 1, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 99.2 %, apartments 0.6 %, church 0.1 %, shelter 0.1 %, louge 0.1 %, house 0.1 % |
| Materials / colours | – |
| Roads | 73 km, 5.8 km/km² (main roads 3.09 km/km²) |
| Rail | – |
| Land use | unmapped 38.3 %, water 28.2 %, forest 21.9 %, residential 4.9 %, park 3.3 %, farmland 1.3 %, industrial 0.9 % |
| Platforms / canopies / landmarks | 0 / 0 / 25 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 223 | 0.13 | 0.4 % | 18.4 % | 2,725 | 12 |
| B 0.5–2 km massing | 1,412 | 0.64 | 0 % | 0.3 % | 15,428 | 11 |
| C 2–5 km tiles (seen tiles only) | 427 | 0.12 | 0 % | 0 % | 0 | 8 |
| **Total** | | | | | **18,153** (3 % of the 610,000 headroom) | **31** (14.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 38.1 km of main road and 2.6 km of main line within 10 km; land use park 35.8 %, unmapped 25.6 %, forest 23.5 %, water 13.8 %, industrial 0.6 %.

Far landmarks: tower (tower, 2.4 km); chimney (chimney, 2.6 km); tower (tower, 4.3 km); tower (tower, 4.6 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only fuyuan`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/fuyuan.json](osm/fuyuan.json), [ring B massing](osm/fuyuan.massing.json.gz).
