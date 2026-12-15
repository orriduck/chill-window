# 042 · Kuitun (奎屯站)

China · region `hexi-desert` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 88.4° (route-bearing (no main rail line within 450 m))

OSM station: [奎屯 (node/7368652199)](https://www.openstreetmap.org/node/7368652199) at 44.402909, 84.898186; name-match, 3016 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.402909/84.898186)

![2 km OSM map of Kuitun](maps/kuitun.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -10 m along): about 159 m along the track × 26 m deep, footprint 2,425 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 7.8 km of road per km² (sparse, rural); main roads near the station: 南环西路, 团结南街, 南环东路.
- **Far ring (2–5 km)**: 61 % of its buildings are seen from the track (184 of 247 tiles); the far skyline rises above the near one in 57 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 4 of 4 buildings of 40 m and taller are seen from the track; landmarks building:yes (174°, 7.7 km), building:yes (173°, 7.7 km), building:yes (191°, 8.5 km), building:yes (191°, 8.5 km); highest terrain silhouette 1.51° at bearing 190°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 802 (25) |
| Building cover | 5.2 % |
| Height or levels tagged | 60.7 % (median 1 levels, median 3.2 m, max 76.8 m) |
| Height spread | 0-6 m: 459, 6-12 m: 4, 12-20 m: 4, 20-40 m: 11, 40-80 m: 9, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 99.6 %, roof 0.2 %, train_station 0.1 % |
| Materials / colours | – |
| Roads | 97.5 km, 7.8 km/km² (main roads 4.93 km/km²) |
| Rail | rail:siding 23.22 km, rail:yard 19.71 km, rail 18.48 km, rail:spur 5.8 km, disused 5.29 km |
| Land use | unmapped 75.2 %, railway 9.5 %, industrial 5.8 %, park 2.9 %, residential 2.7 %, forest 2.2 %, farmland 1.6 % |
| Platforms / canopies / landmarks | 1 / 0 / 25 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 25 | 0.03 | 24 % | 100 % | 289 | 12 |
| B 0.5–2 km massing | 777 | 0.62 | 61.9 % | 49.9 % | 8,124 | 15 |
| C 2–5 km tiles (seen tiles only) | 597 | 1.55 | 1.5 % | 61 % | 4,020 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 4 | 0.01 | 100 % | 100 % | 40 | 1 |
| **Total** | | | | | **12,473** (2 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 211.7 km of main road and 105.4 km of main line within 10 km; land use unmapped 66.3 %, industrial 15 %, residential 10.2 %, farmland 3.5 %, forest 1.7 %.

Far landmarks: tower (tower, 2.3 km); tower (tower, 2.3 km); tower (tower, 2.3 km); tower (tower, 2.3 km); chimney (chimney, 2.4 km); chimney (chimney, 2.5 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Roof shape tagged on only 0 % of buildings.
- 75.2 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only kuitun`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/kuitun.json](osm/kuitun.json), [ring B massing](osm/kuitun.massing.json.gz).
