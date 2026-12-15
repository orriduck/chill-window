# 013 · Plovdiv

Bulgaria · region `balkans` · tier regional · style `granite-terminal` · platform left in game · travel bearing 76.7° (osm main-line axis within 450 m)

OSM station: [Централна гара Пловдив (node/13073401602)](https://www.openstreetmap.org/node/13073401602) at 42.134422, 24.741373; name-match, 505 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.134422/24.741373)

![2 km OSM map of Plovdiv](maps/plovdiv.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -8 m along): about 98 m along the track × 20 m deep, footprint 1,489 m², 3 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 6 platform features within 800 m (6 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 10 buildings, median 8 m (yes, retail); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 24 km of road per km² (dense urban grid); main roads near the station: бул. Македония, бул. Любен Каравелов, Васил Априлов, Кукуш, бул. Христо Ботев.
- **Landmarks**: Автогара „Родопи“ (building:public, 147 m); Автогара „Родопи“ (building:public, 160 m); Alliance (hotel, 391 m); Хотел Лайпциг (hotel, 618 m).
- **Water**: Гребен канал, Пеещите Фонтани, Фонтанът със златните рибки.
- **Far ring (2–5 km)**: 2.3 % of its buildings are seen from the track (64 of 754 tiles); the far skyline rises above the near one in 9 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Свети Роко (214°, 5.2 km), НЧ „Просвета - 1929“ (177°, 7.6 km), SOCOTAB (315°, 9.6 km), LIEBHERR MARICA (312°, 10.0 km); highest terrain silhouette 6.82° at bearing 294°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 10,498 (448) |
| Building cover | 20.9 % |
| Height or levels tagged | 7.1 % (median 4 levels, median 12.8 m, max 54.4 m) |
| Height spread | 0-6 m: 43, 6-12 m: 253, 12-20 m: 241, 20-40 m: 195, 40-80 m: 15, 80+ m: 0 |
| Roof shapes (1.2 % tagged) | flat 43.2 %, hipped 26.4 %, side_hipped 16 %, gabled 8.8 %, pyramidal 3.2 %, many 1.6 % |
| Building types | yes 78.6 %, apartments 10.1 %, residential 3.5 %, detached 1.4 %, house 1.4 %, retail 1 %, commercial 0.4 %, school 0.3 % |
| Materials / colours | plaster (43), concrete (2), metal (2), limestone (1), pebbledash (1), #cccccc (13), beige (9), grey (9), #708090 (6), #ff9e6b (3) |
| Roads | 301.9 km, 24 km/km² (main roads 6.38 km/km²) |
| Rail | rail:yard 34.6 km, rail 10.79 km, rail:siding 7.09 km, rail:spur 1.8 km, rail:crossover 0.17 km |
| Land use | residential 69 %, park 11.5 %, industrial 6.6 %, civic 4.1 %, unmapped 2.6 %, railway 2.1 %, parking 1.8 % |
| Platforms / canopies / landmarks | 6 / 1 / 324 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 448 | 0.16 | 8.9 % | 23.4 % | 5,704 | 12 |
| B 0.5–2 km massing | 10,050 | 2.46 | 7 % | 5.8 % | 116,517 | 16 |
| C 2–5 km tiles (seen tiles only) | 11,115 | 5.48 | 6.8 % | 2.3 % | 2,350 | 8 |
| **Total** | | | | | **124,571** (20.4 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 161.2 km of main road and 96.5 km of main line within 10 km; land use farmland 68.2 %, residential 6.7 %, unmapped 6.4 %, industrial 5.6 %, scrub 5 %.

Far landmarks: Марица (hotel, 2.5 km); Подлез Модър-Царевец (tunnel, 2.0 km); ОУ „Васил Левски“ (building:school, 2.2 km); ПГСАГ „Арх. Камен Петков“ (building:school, 2.4 km); Сурп Кеворк (worship:christian, 2.0 km); Hristo Botev Stadium (building:stadium, 2.0 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 7 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only plovdiv`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/plovdiv.json](osm/plovdiv.json), [ring B massing](osm/plovdiv.massing.json.gz).
