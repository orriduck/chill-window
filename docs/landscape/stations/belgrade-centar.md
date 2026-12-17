# 010 · Belgrade Centar

Serbia · region `balkans` · tier regional · style `granite-terminal` · platform right in game · travel bearing 114.7° (osm main-line axis within 450 m)

OSM station: [Београд центар (node/6140811391)](https://www.openstreetmap.org/node/6140811391) at 44.79363, 20.453128; name-match, 473 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.79363/20.453128)

![2 km OSM map of Belgrade Centar](maps/belgrade-centar.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 22 m along): about 450 m along the track × 145 m deep, footprint 49,973 m², 1 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 7 platform features within 800 m (5 tagged covered or sheltered), 5 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 10 buildings, median 22.4 m (commercial, house); right: 7 buildings, median 22.4 m (commercial, apartments).
- **Road pattern**: 20.3 km of road per km² (dense urban grid); main roads near the station: Булевар војводе Путника, Булевар Франше д'Епереа, Булевар кнеза Александра Карађорђевића.
- **Landmarks**: Железничка станица Београд центар (building:train_station, 22 m); Железничка станица Београд центар (building:train_station, 225 m); Београдска индустрија пива (building:industrial, 350 m); Београдска индустрија пива (building:industrial, 354 m).
- **Water**: Сава, Фонтана „Младост”, Фонтана испред СРЦ Ташмајдан.
- **Far ring (2–5 km)**: 2.5 % of its buildings are seen from the track (171 of 958 tiles); the far skyline rises above the near one in 12 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 8 of 215 buildings of 40 m and taller are seen from the track; landmarks Зграда Команде ваздухопловства (329°, 6.2 km), Хала спортова Ранко Жеравица (316°, 5.3 km), BIG Fashion Shopping Center (60°, 5.1 km), Дом културе „Студентски град” (310°, 5.4 km); highest terrain silhouette 9.47° at bearing 184°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 7,836 (297) |
| Building cover | 19.2 % |
| Height or levels tagged | 49.9 % (median 4 levels, median 12.8 m, max 132 m) |
| Height spread | 0-6 m: 623, 6-12 m: 1265, 12-20 m: 1376, 20-40 m: 598, 40-80 m: 44, 80+ m: 5 |
| Roof shapes (2.2 % tagged) | flat 40.9 %, gabled 30.4 %, hipped 15.2 %, pyramidal 4.1 %, mansard 3.5 %, skillion 2.9 % |
| Building types | yes 39 %, apartments 33.7 %, house 20.2 %, hospital 0.8 %, retail 0.7 %, commercial 0.7 %, office 0.6 %, school 0.6 % |
| Materials / colours | concrete (6), cement (1), glass (1), #C0C0C0 (6), grey (2), #dcdadb (1), brown and beige (1) |
| Roads | 254.6 km, 20.3 km/km² (main roads 6.06 km/km²) |
| Rail | rail 17.58 km, tram 16.21 km, disused 4.55 km, rail:siding 2.76 km, construction 1.46 km |
| Land use | residential 30.7 %, unmapped 28.2 %, park 10.8 %, civic 8.4 %, water 5.7 %, forest 5.2 %, construction 3.2 % |
| Platforms / canopies / landmarks | 7 / 5 / 541 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 297 | 0.14 | 24.6 % | 51.5 % | 5,548 | 12 |
| B 0.5–2 km massing | 7,539 | 2.30 | 50.9 % | 17.7 % | 91,959 | 16 |
| C 2–5 km tiles (seen tiles only) | 39,113 | 9.57 | 35.2 % | 2.5 % | 6,560 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 215 | 0.09 | 100 % | 3.7 % | 80 | 1 |
| **Total** | | | | | **104,147** (17.1 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 155.8 km of main road and 109.6 km of main line within 10 km; land use unmapped 30.8 %, farmland 23.4 %, forest 13.6 %, residential 9 %, water 8.5 %.

Far landmarks: Кула Вест 65 (building:apartments, 4.5 km); Кула Ушће 1 (building:office, 2.8 km); Кула Ушће 2 (building:office, 2.7 km); Западна капија Београда (building:bridge, 4.8 km); Палата „Албанија” (building:office, 2.5 km); Стамбена кула Карабурма (building:apartments, 3.9 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 2 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only belgrade-centar`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/belgrade-centar.json](osm/belgrade-centar.json), [ring B massing](osm/belgrade-centar.massing.json.gz).
