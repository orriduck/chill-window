# 011 · Niš

Serbia · region `balkans` · tier regional · style `granite-terminal` · platform left in game · travel bearing 89.4° (osm main-line axis within 450 m)

OSM station: [Ниш (node/1601596124)](https://www.openstreetmap.org/node/1601596124) at 43.316608, 21.877303; name-match, 766 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.316608/21.877303)

![2 km OSM map of Niš](maps/nis.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -2 m along): about 43 m along the track × 53 m deep, footprint 2,156 m², 2 levels, roof pyramidal, roof colour #7ac, walls #ba9.
- **Platforms and canopies**: 3 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 3 buildings, median 3.2 m (industrial); right: 19 buildings, median 8 m (yes, roof).
- **Road pattern**: 14.4 km of road per km² (town streets); main roads near the station: Војводе Гојка, Војводе Путника, Јована Ристића, Обилићев венац, Генерала Милојка Лешјанина.
- **Landmarks**: Гимназија „Светозар Марковић” (building:school, 886 m); Факултет спорта и физичког васпитања (building:college, 905 m); Факултет спорта и физичког васпитања (building:college, 908 m); Гимназија „Светозар Марковић” (building:school, 909 m).
- **Water**: Нишава.
- **Far ring (2–5 km)**: 11.7 % of its buildings are seen from the track (284 of 667 tiles); the far skyline rises above the near one in 63 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Марково кале (147°, 5.3 km), Медијана (96°, 5.7 km), Манастир Свете Тројице (146°, 7.0 km), Хумска чука (14°, 7.2 km); highest terrain silhouette 4.71° at bearing 164°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 15,586 (919) |
| Building cover | 17.3 % |
| Height or levels tagged | 0.6 % (median 3 levels, median 11.2 m, max 57.6 m) |
| Height spread | 0-6 m: 16, 6-12 m: 39, 12-20 m: 22, 20-40 m: 11, 40-80 m: 4, 80+ m: 0 |
| Roof shapes (0.3 % tagged) | hipped 34.1 %, gabled 26.8 %, flat 12.2 %, side_hipped 9.8 %, pyramidal 4.9 %, skillion 4.9 % |
| Building types | yes 95.1 %, apartments 4 %, house 0.2 %, school 0.1 %, residential 0.1 %, commercial 0.1 %, industrial 0.1 %, warehouse 0.1 % |
| Materials / colours | stone (2), stones (1), #edb (5), #dcb (3), #eed (2), #b75 (2), #ba9 (1) |
| Roads | 180.5 km, 14.4 km/km² (main roads 1.82 km/km²) |
| Rail | rail 12.82 km, rail:siding 10.14 km, disused 6.89 km, rail:yard 4.68 km, rail:spur 0.24 km |
| Land use | residential 43.4 %, unmapped 27.7 %, industrial 5.8 %, forest 5.8 %, civic 5 %, farmland 4.6 %, park 2.6 % |
| Platforms / canopies / landmarks | 3 / 2 / 141 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 919 | 0.23 | 2.3 % | 9.1 % | 9,955 | 12 |
| B 0.5–2 km massing | 14,667 | 1.94 | 0.5 % | 16.2 % | 152,181 | 16 |
| C 2–5 km tiles (seen tiles only) | 33,228 | 4.83 | 1 % | 11.7 % | 10,370 | 8 |
| **Total** | | | | | **172,506** (28.3 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 69 km of main road and 76.1 km of main line within 10 km; land use unmapped 59 %, forest 17.6 %, farmland 14.4 %, residential 6.6 %, water 1.4 %.

Far landmarks: ТВ5 Солитер (building:apartments, 2.6 km); Дом здравља Ниш (worship:?, 2.6 km); Изданак лозе Старе трте (attraction, 3.2 km); Водена Капија (city_gate, 2.0 km); Електронски факултет (worship:?, 2.1 km); Црква Светог Николе (worship:christian, 2.1 km).

## Gaps in OSM

- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only nis`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/nis.json](osm/nis.json), [ring B massing](osm/nis.massing.json.gz).
