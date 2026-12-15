# 031 · Shalkar

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform left in game · travel bearing 128.2° (osm main-line axis within 450 m)

OSM station: [Шалқар (node/4032336057)](https://www.openstreetmap.org/node/4032336057) at 47.834077, 59.622029; nearest-train-station, 1706 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.834077/59.622029)

![2 km OSM map of Shalkar](maps/shalkar.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 9 m along): about 73 m along the track × 14 m deep, footprint 973 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 6 buildings, median 8 m (yes); right: 42 buildings, median 8 m (yes, commercial).
- **Road pattern**: 8.3 km of road per km² (town streets); main roads near the station: улица Карагулин, улица Желтоксан, улица Галатудин Резванов, улица Привокзальная.
- **Landmarks**: Мечеть имени Матея Коканулы (worship:muslim, 1055 m); Мечеть имени Матея Коканулы (worship:muslim, 1058 m); Жанаман ахун Сейтімұлы атындағы мешіт (worship:muslim, 1356 m); Жанаман ахун Сейтімұлы атындағы мешіт (worship:muslim, 1368 m).
- **Water**: Шалқар көлі.
- **Far ring (2–5 km)**: 24.5 % of its buildings are seen from the track (64 of 83 tiles); the far skyline rises above the near one in 8 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,381 (406) |
| Building cover | 6.4 % |
| Height or levels tagged | 92.2 % (median 1 levels, median 3.2 m, max 16 m) |
| Height spread | 0-6 m: 3986, 6-12 m: 52, 12-20 m: 1, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 99 %, residential 0.3 %, school 0.2 %, house 0.2 %, garages 0.1 %, commercial 0.1 %, retail 0 %, hospital 0 % |
| Materials / colours | – |
| Roads | 104.6 km, 8.3 km/km² (main roads 1.08 km/km²) |
| Rail | rail:siding 18.02 km, rail:yard 10.1 km, rail 8.03 km, rail:spur 6.53 km, rail:crossover 0.4 km |
| Land use | unmapped 64.3 %, residential 21.1 %, water 9.7 %, industrial 1.6 %, scrub 1.1 %, cemetery 1 %, park 0.7 % |
| Platforms / canopies / landmarks | 2 / 0 / 11 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 406 | 0.11 | 61.3 % | 49.8 % | 4,678 | 12 |
| B 0.5–2 km massing | 3,975 | 0.70 | 95.3 % | 42.7 % | 40,497 | 16 |
| C 2–5 km tiles (seen tiles only) | 1,235 | 0.22 | 60.6 % | 24.5 % | 2,010 | 8 |
| **Total** | | | | | **47,185** (7.7 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 18.6 km of main road and 52.7 km of main line within 10 km; land use unmapped 64.2 %, bare 29.7 %, water 6 %, industrial 0 %, residential 0 %.


## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Roof shape tagged on only 0 % of buildings.
- 64.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only shalkar`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/shalkar.json](osm/shalkar.json), [ring B massing](osm/shalkar.massing.json.gz).
