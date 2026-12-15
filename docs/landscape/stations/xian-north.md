# 055 · Xi'an North (西安北站)

China · region `central-china` · tier hub · style `cn-hsr-canopy` · platform left in game · travel bearing 72.7° (osm main-line axis within 450 m)

OSM station: [西安北 (node/4185074601)](https://www.openstreetmap.org/node/4185074601) at 34.377668, 108.934025; name-match, 607 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/34.377668/108.934025)

![2 km OSM map of Xi'an North](maps/xian-north.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -11 m along): about 453 m along the track × 530 m deep, footprint 208,090 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 24 platform features within 800 m (22 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 15.2 km of road per km² (town streets); main roads near the station: 文景路, 秦汉大道西段, 元光路, 元朔大道, 元光东路.
- **Water**: 西安湖, 渭河.
- **Far ring (2–5 km)**: 11.3 % of its buildings are seen from the track (151 of 366 tiles); the far skyline rises above the near one in 71 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 16 of 19 buildings of 40 m and taller are seen from the track; landmarks 秦宫 (298°, 7.0 km), 汉景帝阳陵南阙门遗址 (6°, 7.3 km), 陕西历史博物馆（秦汉馆） (296°, 7.3 km), 秦汉新城 (286°, 8.6 km); highest terrain silhouette 0.67° at bearing 320°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 300 (13) |
| Building cover | 7.3 % |
| Height or levels tagged | 1 % (median 33 levels, median 105.6 m, max 105.6 m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 3 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 77.3 %, residential 6.3 %, apartments 3.7 %, retail 3.7 %, commercial 3.3 %, transportation 3 %, school 1.3 %, office 1 % |
| Materials / colours | – |
| Roads | 190.5 km, 15.2 km/km² (main roads 10.45 km/km²) |
| Rail | rail:siding 43.07 km, rail 33.29 km, subway 23.08 km, subway:yard 10.96 km, rail:yard 7 km |
| Land use | unmapped 52.1 %, residential 11.6 %, park 9.7 %, industrial 9 %, railway 6.9 %, forest 5 %, civic 1.7 % |
| Platforms / canopies / landmarks | 24 / 0 / 9 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 13 | 0.24 | 0 % | 100 % | 367 | 12 |
| B 0.5–2 km massing | 287 | 0.70 | 1 % | 54.4 % | 5,039 | 14 |
| C 2–5 km tiles (seen tiles only) | 3,685 | 4.58 | 5.4 % | 11.3 % | 4,580 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 19 | 0.04 | 100 % | 84.2 % | 160 | 1 |
| **Total** | | | | | **10,146** (1.7 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 492.6 km of main road and 186.9 km of main line within 10 km; land use unmapped 46.8 %, residential 12.8 %, farmland 12.2 %, park 9.4 %, forest 5.5 %.

Far landmarks: building:transportation (building:transportation, 2.3 km); building:yes (building:yes, 2.7 km); building:yes (building:yes, 2.7 km); building:yes (building:yes, 2.7 km); building:yes (building:yes, 2.7 km); building:yes (building:yes, 2.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 52.1 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only xian-north`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/xian-north.json](osm/xian-north.json), [ring B massing](osm/xian-north.massing.json.gz).
