# 089 · Yuzhno-Sakhalinsk

Russia · region `russian-far-east` · tier regional · style `granite-terminal` · platform left in game · travel bearing 171.7° (osm main-line axis within 450 m)

OSM station: [Южно-Сахалинск (node/3374509426)](https://www.openstreetmap.org/node/3374509426) at 46.957677, 142.725605; nearest-train-station, 422 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/46.957677/142.725605)

![2 km OSM map of Yuzhno-Sakhalinsk](maps/yuzhno-sakhalinsk.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 33 m along): about 61 m along the track × 24 m deep, footprint 1,237 m², 3 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 5 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 12 buildings, median 8 m (commercial, yes); right: 3 buildings, median 8 m (yes).
- **Road pattern**: 19.3 km of road per km² (dense urban grid); main roads near the station: Вокзальная улица, Деповская улица, Курильская улица, Железнодорожная улица, Хабаровская улица.
- **Landmarks**: Железнодорожный вокзал (building:train_station, 47 m); Железнодорожный вокзал (building:train_station, 55 m); В.И.Ленину (memorial, 248 m); В.И.Ленину (memorial, 256 m).
- **Water**: Сусуя, Уюновка, Рогатка.
- **Far ring (2–5 km)**: 3.5 % of its buildings are seen from the track (95 of 618 tiles); the far skyline rises above the near one in 34 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 5 of 12 buildings of 40 m and taller are seen from the track; landmarks Институт морской геологии и геофизики (356°, 8.0 km), Большевик (95°, 5.2 km), Воробьиная (68°, 6.6 km), Колхозная (260°, 6.9 km); highest terrain silhouette 6.12° at bearing 94°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,666 (248) |
| Building cover | 14.1 % |
| Height or levels tagged | 29.4 % (median 2 levels, median 6.4 m, max 54.4 m) |
| Height spread | 0-6 m: 444, 6-12 m: 380, 12-20 m: 468, 20-40 m: 74, 40-80 m: 6, 80+ m: 0 |
| Roof shapes (0.8 % tagged) | hipped 40 %, flat 31.4 %, gabled 20 %, dome 8.6 % |
| Building types | house 42.9 %, yes 30.6 %, apartments 11.7 %, commercial 3 %, retail 2.5 %, garages 1.8 %, detached 1.8 %, service 1.6 % |
| Materials / colours | plaster (1), concrete (1), metal (1), grey (1) |
| Roads | 243 km, 19.3 km/km² (main roads 2.9 km/km²) |
| Rail | rail:yard 9.27 km, rail 6.61 km, rail:siding 2.05 km, narrow_gauge:spur 0.2 km, rail:spur 0.04 km |
| Land use | residential 35 %, unmapped 28.3 %, industrial 11.9 %, commercial 6.5 %, park 4.6 %, civic 3.5 %, forest 2.6 % |
| Platforms / canopies / landmarks | 2 / 5 / 102 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 248 | 0.14 | 56 % | 21 % | 3,925 | 12 |
| B 0.5–2 km massing | 4,418 | 1.63 | 27.9 % | 10 % | 50,837 | 16 |
| C 2–5 km tiles (seen tiles only) | 11,437 | 3.38 | 11.2 % | 3.5 % | 3,460 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 12 | 0.01 | 100 % | 41.7 % | 50 | 1 |
| **Total** | | | | | **58,272** (9.6 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 81.7 km of main road and 25.9 km of main line within 10 km; land use forest 46.8 %, farmland 18.8 %, unmapped 16.8 %, park 6 %, residential 4.4 %.

Far landmarks: Собор Рождества Христова (worship:christian, 2.7 km); Сах.ком (building:commercial, 2.0 km); Храм Святителя Николая (worship:christian, 4.0 km); Депо (building:yes, 2.4 km); chimney (chimney, 4.7 km); chimney (chimney, 4.7 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 29 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only yuzhno-sakhalinsk`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/yuzhno-sakhalinsk.json](osm/yuzhno-sakhalinsk.json), [ring B massing](osm/yuzhno-sakhalinsk.massing.json.gz).
