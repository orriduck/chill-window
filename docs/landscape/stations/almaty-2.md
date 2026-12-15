# 039 · Almaty-2

Kazakhstan · region `kazakh-steppe` · tier hub · style `granite-terminal` · platform left in game · travel bearing 81.8° (osm main-line axis within 450 m)

OSM station: [Алматы-2 (node/4020137342)](https://www.openstreetmap.org/node/4020137342) at 43.274, 76.939025; name-match, 452 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.274/76.939025)

![2 km OSM map of Almaty-2](maps/almaty-2.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 8 m along): about 163 m along the track × 37 m deep, footprint 3,625 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 4 platform features within 800 m (0 tagged covered or sheltered), 5 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 2 buildings, median 8 m (yes); right: 5 buildings, median 8 m (yes).
- **Road pattern**: 22.1 km of road per km² (dense urban grid); main roads near the station: Тобаяқов көшесі, Жансүгіров көшесі, Панфилов көшесі, Райымбек даңғылы, Желтоқсан көшесі.
- **Landmarks**: Алматы-2 (building:train_station, 33 m); Алматы-2 (building:train_station, 73 m); Абылай хан (memorial, 116 m); Атриум Рамстор (building:commercial, 791 m).
- **Water**: "Мың ағыс" Субұрқағы.
- **Far ring (2–5 km)**: 0.1 % of its buildings are seen from the track (9 of 1088 tiles); the far skyline rises above the near one in 20 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 280 buildings of 40 m and taller are seen from the track; landmarks "Көк-Төбе" теледидар мұнарасы (149°, 5.9 km), Esentai Tower Бизнес Орталығы (187°, 6.1 km), Atakent Park Hotel (207°, 6.1 km), Алматы Арена (263°, 9.8 km); highest terrain silhouette 4.01° at bearing 120°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,715 (255) |
| Building cover | 21.1 % |
| Height or levels tagged | 12.2 % (median 4 levels, median 12.8 m, max 57.6 m) |
| Height spread | 0-6 m: 189, 6-12 m: 168, 12-20 m: 308, 20-40 m: 109, 40-80 m: 47, 80+ m: 0 |
| Roof shapes (2.5 % tagged) | gabled 38.3 %, hipped 35.9 %, flat 15.6 %, pyramidal 4.2 %, round 4.2 %, quadruple_saltbox 0.6 % |
| Building types | yes 86.7 %, apartments 5.8 %, house 3.7 %, commercial 0.7 %, retail 0.6 %, industrial 0.6 %, roof 0.5 %, office 0.3 % |
| Materials / colours | glass (6), plaster (2), block (1), concrete (1), panel (1), #a2a090 (10), #d6ceb3 (8), #a6a18c (5), #e1daad (5), #ece5c6 (5) |
| Roads | 278.2 km, 22.1 km/km² (main roads 4.35 km/km²) |
| Rail | rail:spur 19.85 km, rail:yard 13.13 km, subway:yard 6.9 km, subway 3.23 km, rail 2.88 km |
| Land use | unmapped 79.5 %, residential 4.9 %, forest 3.6 %, park 2.9 %, industrial 2.5 %, commercial 2 %, parking 1.5 % |
| Platforms / canopies / landmarks | 4 / 5 / 93 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 255 | 0.17 | 6.3 % | 22.7 % | 3,354 | 12 |
| B 0.5–2 km massing | 6,460 | 2.50 | 12.5 % | 0.9 % | 72,772 | 16 |
| C 2–5 km tiles (seen tiles only) | 32,517 | 10.31 | 8.5 % | 0.1 % | 360 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 280 | 0.24 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **76,486** (12.5 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 218.9 km of main road and 25.4 km of main line within 10 km; land use unmapped 41.6 %, residential 20.5 %, forest 13.9 %, park 11.5 %, water 2.3 %.

Far landmarks: Қазақстан Қонақ Үйі (building:hotel, 3.6 km); Almaty Towers (building:office, 4.5 km); Алматинский Технологический Университет (building:university, 2.6 km); ҚР Ұлттық Банкі (worship:?, 4.5 km); Қазақ Мемлекеттік М.Әуезов атындағы академиялық драма театры (worship:?, 3.9 km); building:yes (building:yes, 4.9 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 12 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 2 % of buildings.
- 79.5 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only almaty-2`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/almaty-2.json](osm/almaty-2.json), [ring B massing](osm/almaty-2.massing.json.gz).
