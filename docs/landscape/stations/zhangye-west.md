# 049 · Zhangye West (张掖西站)

China · region `hexi-desert` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 135.1° (route-bearing (no main rail line within 450 m))

OSM station: [张掖西 (node/2987122176)](https://www.openstreetmap.org/node/2987122176) at 38.922502, 100.426555; name-match, 2416 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/38.922502/100.426555)

![2 km OSM map of Zhangye West](maps/zhangye-west.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -12 m along): about 162 m along the track × 53 m deep, footprint 6,220 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 3 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 2 buildings, median 8 m (yes); right: 0 buildings, median – m (none).
- **Road pattern**: 7 km of road per km² (sparse, rural); main roads near the station: 临泽路.
- **Far ring (2–5 km)**: 63.5 % of its buildings are seen from the track (107 of 123 tiles); the far skyline rises above the near one in 35 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 0.61° at bearing 238°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 118 (17) |
| Building cover | 2 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 70.3 %, residential 7.6 %, hospital 6.8 %, school 6.8 %, apartments 5.1 %, commercial 2.5 %, train_station 0.8 % |
| Materials / colours | – |
| Roads | 88 km, 7 km/km² (main roads 4.38 km/km²) |
| Rail | rail:siding 9.69 km, rail 8.62 km, rail:yard 1.17 km, rail:crossover 0.59 km |
| Land use | unmapped 76.1 %, residential 17.5 %, civic 3.3 %, park 1.7 %, commercial 0.8 %, construction 0.3 %, water 0.2 % |
| Platforms / canopies / landmarks | 3 / 0 / 1 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 17 | 0.06 | 0 % | 88.2 % | 380 | 12 |
| B 0.5–2 km massing | 101 | 0.20 | 0 % | 85.1 % | 1,301 | 10 |
| C 2–5 km tiles (seen tiles only) | 446 | 0.63 | 0.2 % | 63.5 % | 2,700 | 8 |
| **Total** | | | | | **4,381** (0.7 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 182.8 km of main road and 54.3 km of main line within 10 km; land use unmapped 88.7 %, water 3.2 %, industrial 2.4 %, park 2.2 %, residential 1.8 %.

Far landmarks: 大佛寺 (attraction, 2.5 km); 土塔 (tower, 2.6 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 76.1 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only zhangye-west`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/zhangye-west.json](osm/zhangye-west.json), [ring B massing](osm/zhangye-west.massing.json.gz).
