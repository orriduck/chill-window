# 086 · Komsomolsk-on-Amur

Russia · region `russian-far-east` · tier regional · style `granite-terminal` · platform right in game · travel bearing 76° (osm main-line axis within 450 m)

OSM station: [Комсомольск-на-Амуре (node/1323202135)](https://www.openstreetmap.org/node/1323202135) at 50.552502, 136.989615; name-match, 785 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/50.552502/136.989615)

![2 km OSM map of Komsomolsk-on-Amur](maps/komsomolsk-amur.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 6 m along): about 69 m along the track × 31 m deep, footprint 1,571 m², 9 m high, roof hipped, roof colour #CC3619.
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 1 buildings, median 3.2 m (industrial); right: 6 buildings, median 3.2 m (commercial, yes).
- **Road pattern**: 17.7 km of road per km² (town streets); main roads near the station: Вагонная улица, Вокзальная улица, проспект Первостроителей, Магистральное шоссе.
- **Water**: Брызгальный бассейн, Мылка, Амур.
- **Far ring (2–5 km)**: 2.7 % of its buildings are seen from the track (56 of 503 tiles); the far skyline rises above the near one in 39 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 3 buildings of 40 m and taller are seen from the track; landmarks chimney (340°, 6.4 km), chimney (340°, 6.4 km), chimney (34°, 7.8 km), tower (56°, 8.8 km); highest terrain silhouette 2.31° at bearing 320°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 2,912 (128) |
| Building cover | 14.6 % |
| Height or levels tagged | 73.5 % (median 1 levels, median 3.2 m, max 44.8 m) |
| Height spread | 0-6 m: 1319, 6-12 m: 394, 12-20 m: 277, 20-40 m: 145, 40-80 m: 4, 80+ m: 0 |
| Roof shapes (1.4 % tagged) | hipped 42.5 %, flat 35 %, gabled 15 %, round 7.5 % |
| Building types | yes 60.5 %, apartments 12.7 %, garage 6.7 %, garages 3.4 %, industrial 3.3 %, commercial 2.6 %, detached 1.8 %, kiosk 1.4 % |
| Materials / colours | brick (13), metal (10), wood (4), plaster (2), concrete (2), #85552E (14), D5D5D2 (5), #3EDA89 (2), #FF6347 (2), #E9E9E7 (2) |
| Roads | 222.4 km, 17.7 km/km² (main roads 3.06 km/km²) |
| Rail | rail:siding 43.55 km, tram 15.57 km, rail:spur 12.93 km, rail 5.94 km, tram:yard 3.04 km |
| Land use | unmapped 41.9 %, industrial 20.8 %, residential 15 %, park 6.9 %, railway 5.3 %, forest 4.2 %, civic 2.6 % |
| Platforms / canopies / landmarks | 2 / 0 / 24 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 128 | 0.09 | 85.2 % | 70.3 % | 2,444 | 12 |
| B 0.5–2 km massing | 2,784 | 1.75 | 72.9 % | 16.1 % | 35,811 | 16 |
| C 2–5 km tiles (seen tiles only) | 6,518 | 3.22 | 63.7 % | 2.7 % | 1,880 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 3 | 0.01 | 100 % | 33.3 % | 10 | 1 |
| **Total** | | | | | **40,145** (6.6 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 2000 m along the track (no surface track at -2000, 1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 25.9 km of main road and 67 km of main line within 10 km; land use forest 33.4 %, water 19.7 %, unmapped 17.3 %, park 11.4 %, residential 3.8 %.

Far landmarks: Антонов Алексей Иннокентьевич (1896-1962) (memorial, 3.2 km); Маршал Тимошенко Семён Константинович (1895-1970) (memorial, 3.2 km); Маршал Малиновский Родион Яковлевич (1898-1967) (memorial, 3.2 km); Маршал Толбухин Фёдор Иванович (1894-1949) (memorial, 3.2 km); Маршал Конев Иван Степанович (1897-1973) (memorial, 3.2 km); Маршал Говоров Леонид Александрович (1897-1955) (memorial, 3.2 km).

## Gaps in OSM

- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Roof shape tagged on only 1 % of buildings.
- 41.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only komsomolsk-amur`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/komsomolsk-amur.json](osm/komsomolsk-amur.json), [ring B massing](osm/komsomolsk-amur.massing.json.gz).
