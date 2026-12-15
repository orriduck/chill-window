# 037 · Taraz

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform left in game · travel bearing 57.1° (osm main-line axis within 450 m)

OSM station: [Тараз (node/4057490819)](https://www.openstreetmap.org/node/4057490819) at 42.869677, 71.378916; name-match, 3449 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.869677/71.378916)

![2 km OSM map of Taraz](maps/taraz.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 3 m along): about 92 m along the track × 21 m deep, footprint 1,710 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 13 buildings, median 8 m (yes); right: 2 buildings, median 8 m (yes).
- **Road pattern**: 14 km of road per km² (town streets); main roads near the station: Байзақ батыр көшесі, улица Гоголя, Привокзальная улица, Қойгелді.
- **Water**: Зербұлақ.
- **Far ring (2–5 km)**: 1.1 % of its buildings are seen from the track (51 of 941 tiles); the far skyline rises above the near one in 4 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 0.55° at bearing 76°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 9,781 (256) |
| Building cover | 11.2 % |
| Height or levels tagged | 0.8 % (median 3 levels, median 9.6 m, max 28.8 m) |
| Height spread | 0-6 m: 28, 6-12 m: 21, 12-20 m: 29, 20-40 m: 4, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 98.6 %, apartments 0.8 %, house 0.4 %, school 0.1 %, residential 0 %, kindergarten 0 %, garages 0 %, train_station 0 % |
| Materials / colours | – |
| Roads | 175.6 km, 14 km/km² (main roads 1.79 km/km²) |
| Rail | rail:yard 24.13 km, rail:spur 16.46 km, rail:siding 11.83 km, rail 9.71 km, rail:crossover 0.51 km |
| Land use | unmapped 98.6 %, industrial 0.7 %, park 0.3 %, water 0.3 %, forest 0.1 %, parking 0 % |
| Platforms / canopies / landmarks | 2 / 0 / 9 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 256 | 0.08 | 2.3 % | 37.5 % | 3,202 | 12 |
| B 0.5–2 km massing | 9,525 | 1.32 | 0.8 % | 4.2 % | 97,074 | 16 |
| C 2–5 km tiles (seen tiles only) | 24,930 | 4.97 | 4.7 % | 1.1 % | 1,850 | 8 |
| **Total** | | | | | **102,126** (16.7 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 70.4 km of main road and 64.6 km of main line within 10 km; land use unmapped 61 %, residential 17.2 %, farmland 15.3 %, water 2.8 %, industrial 1.5 %.

Far landmarks: Собор Успения Божией Матери (worship:christian, 3.8 km); tower (tower, 2.2 km); ТА7189 (tower, 3.5 km); chimney (chimney, 4.3 km); chimney (chimney, 4.3 km); chimney (chimney, 4.4 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 98.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only taraz`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/taraz.json](osm/taraz.json), [ring B massing](osm/taraz.massing.json.gz).
