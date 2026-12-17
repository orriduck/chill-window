# 088 · Kholmsk

Russia · region `russian-far-east` · tier regional · style `granite-terminal` · platform right in game · travel bearing 202.9° (osm main-line axis within 450 m)

OSM station: [Холмск (node/1398064274)](https://www.openstreetmap.org/node/1398064274) at 47.042162, 142.040675; nearest-train-station, 1122 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.042162/142.040675)

![2 km OSM map of Kholmsk](maps/kholmsk.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -400 m along): about 57 m along the track × 44 m deep, footprint 765 m², 4 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 9 buildings, median 9.6 m (apartments, yes); right: 13 buildings, median 9.6 m (apartments, yes).
- **Road pattern**: 7.1 km of road per km² (sparse, rural); main roads near the station: Школьная улица, Портовая улица, Советская улица, Морская улица, Вокзальная улица.
- **Landmarks**: В.И. Ленину (memorial, 204 m); В.И. Ленину (memorial, 206 m); Братская могила советских воинов, павших в августе 1945 года в боях при освобождении Южного Сахалина от японских милитаристов (memorial, 567 m); Холмский Целлюлозно-Бумажный Завод (building:ruins, 666 m).
- **Far ring (2–5 km)**: 10 % of its buildings are seen from the track (27 of 121 tiles); the far skyline rises above the near one in 9 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Лагерная (62°, 5.3 km), Гороховка (155°, 7.1 km), Щукино (187°, 7.4 km), Невельского (29°, 7.9 km); highest terrain silhouette 10.55° at bearing 146°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,693 (229) |
| Building cover | 4.4 % |
| Height or levels tagged | 90.6 % (median 1 levels, median 3.2 m, max 38.4 m) |
| Height spread | 0-6 m: 1063, 6-12 m: 267, 12-20 m: 187, 20-40 m: 17, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.1 % tagged) | gambrel 100 % |
| Building types | yes 47.8 %, detached 16.3 %, apartments 12.6 %, garages 10 %, house 2.6 %, retail 2 %, garage 1.6 %, industrial 1.5 % |
| Materials / colours | – |
| Roads | 89.7 km, 7.1 km/km² (main roads 1 km/km²) |
| Rail | rail:yard 18.11 km, rail 6.72 km, rail:spur 3.33 km, rail:siding 1.04 km, disused:yard 0.6 km |
| Land use | unmapped 48.4 %, forest 15.8 %, residential 9.5 %, scrub 9.2 %, park 6.9 %, industrial 4.6 %, railway 2.8 % |
| Platforms / canopies / landmarks | 1 / 0 / 48 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 229 | 0.11 | 92.1 % | 28.8 % | 3,307 | 12 |
| B 0.5–2 km massing | 1,464 | 0.45 | 90.4 % | 14.4 % | 18,426 | 10 |
| C 2–5 km tiles (seen tiles only) | 1,231 | 0.30 | 62.6 % | 10 % | 910 | 8 |
| **Total** | | | | | **22,643** (3.7 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 33 km of main road and 32.5 km of main line within 10 km; land use unmapped 53.6 %, forest 41.1 %, water 1.6 %, park 1.6 %, scrub 1.5 %.

Far landmarks: Локомотивное депо Холмск (building:yes, 3.3 km); tower (tower, 2.3 km); tower (tower, 2.0 km); tower (tower, 2.1 km); tower (tower, 2.1 km); tower (tower, 2.3 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Roof shape tagged on only 0 % of buildings.
- 48.4 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only kholmsk`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/kholmsk.json](osm/kholmsk.json), [ring B massing](osm/kholmsk.massing.json.gz).
