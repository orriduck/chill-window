# 036 · Shymkent

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform right in game · travel bearing 49.7° (osm main-line axis within 450 m)

OSM station: [Шымкент (node/2753413127)](https://www.openstreetmap.org/node/2753413127) at 42.298707, 69.610302; name-match, 2515 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.298707/69.610302)

![2 km OSM map of Shymkent](maps/shymkent.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -29 m along): about 92 m along the track × 20 m deep, footprint 1,610 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 12 buildings, median 8 m (yes, apartments); right: 6 buildings, median 8 m (yes).
- **Road pattern**: 16.5 km of road per km² (town streets); main roads near the station: улица Толе Би, улица Капал батыра, Анарова көшесі, Қабанбай Батыр көшесі, Айналма.
- **Landmarks**: Тәуелсіздік монументі (monument, 1456 m); Тәуелсіздік монументі (monument, 1462 m).
- **Water**: Бадам, Кошкар-Ата, Қарасу.
- **Far ring (2–5 km)**: 2.8 % of its buildings are seen from the track (117 of 968 tiles); the far skyline rises above the near one in 22 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 2 of 4 buildings of 40 m and taller are seen from the track; landmarks Зоопарк (8°, 8.9 km); highest terrain silhouette 1.11° at bearing 162°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 8,552 (716) |
| Building cover | 16.9 % |
| Height or levels tagged | 5 % (median 1 levels, median 3.2 m, max 41.6 m) |
| Height spread | 0-6 m: 332, 6-12 m: 22, 12-20 m: 69, 20-40 m: 4, 40-80 m: 3, 80+ m: 0 |
| Roof shapes (0.2 % tagged) | gabled 52.6 %, flat 26.3 %, hipped 21.1 % |
| Building types | yes 96.5 %, house 2.3 %, apartments 0.8 %, industrial 0.1 %, commercial 0.1 %, residential 0 %, hospital 0 %, office 0 % |
| Materials / colours | – |
| Roads | 206.8 km, 16.5 km/km² (main roads 3.41 km/km²) |
| Rail | rail:spur 30.21 km, rail 15.97 km, rail:siding 11.05 km, rail:yard 2.18 km, rail:crossover 0.2 km |
| Land use | unmapped 65.4 %, residential 16.6 %, industrial 13.5 %, park 2 %, railway 1.3 %, water 0.6 %, civic 0.3 % |
| Platforms / canopies / landmarks | 2 / 0 / 33 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 716 | 0.12 | 2.4 % | 20.8 % | 7,415 | 12 |
| B 0.5–2 km massing | 7,836 | 2.00 | 5.3 % | 6.5 % | 83,847 | 16 |
| C 2–5 km tiles (seen tiles only) | 32,464 | 7.68 | 3.4 % | 2.8 % | 4,620 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 4 | 0.00 | 100 % | 50 % | 20 | 1 |
| **Total** | | | | | **95,902** (15.7 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000 m along the track (no surface track at -2000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 187.1 km of main road and 77.3 km of main line within 10 km; land use unmapped 56.5 %, residential 35.8 %, industrial 4.7 %, park 0.9 %, cemetery 0.9 %.

Far landmarks: tower (tower, 2.4 km); chimney (chimney, 3.0 km); chimney (chimney, 3.0 km); chimney (chimney, 3.0 km); chimney (chimney, 3.0 km); chimney (chimney, 3.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 5 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 65.4 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only shymkent`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/shymkent.json](osm/shymkent.json), [ring B massing](osm/shymkent.massing.json.gz).
