# 139 · Helper

USA · region `great-basin-rockies` · tier halt · style `alpine-halt` · platform left in game · travel bearing 187.1° (osm main-line axis within 450 m)

OSM station: [Helper (node/1539006516)](https://www.openstreetmap.org/node/1539006516) at 39.683961, -110.853777; name-match, 546 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.683961/-110.853777)

![2 km OSM map of Helper](maps/helper.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -1 m along): about 42 m along the track × 23 m deep, footprint 627 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 3 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 8 buildings, median 8 m (yes, retail).
- **Road pattern**: 5.6 km of road per km² (sparse, rural); main roads near the station: Poplar Street, Spring Glen Road, South Main Street, North Main Street, Dinosaur Diamond Prehistoric Highway.
- **Water**: Price River.
- **Far ring (2–5 km)**: 8.7 % of its buildings are seen from the track (4 of 26 tiles); the far skyline rises above the near one in 10 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Castle Gate Mine Number 1 (344°, 5.4 km), Graves Benchmark (61°, 9.8 km); highest terrain silhouette 15.17° at bearing 0°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,406 (279) |
| Building cover | 1.8 % |
| Height or levels tagged | 0.1 % (median 1 levels, median 3.2 m, max 3.2 m) |
| Height spread | 0-6 m: 2, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 88 %, house 7.8 %, residential 2 %, retail 0.7 %, roof 0.5 %, religious 0.2 %, garage 0.2 %, hotel 0.2 % |
| Materials / colours | – |
| Roads | 70.3 km, 5.6 km/km² (main roads 1.13 km/km²) |
| Rail | rail:yard 29.28 km, rail 10.14 km, rail:spur 0.21 km, rail:crossover 0.18 km |
| Land use | unmapped 85.4 %, residential 7.9 %, farmland 1.8 %, railway 1.7 %, commercial 1.1 %, water 0.6 %, park 0.5 % |
| Platforms / canopies / landmarks | 1 / 3 / 18 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 279 | 0.05 | 0 % | 60.9 % | 5,191 | 12 |
| B 0.5–2 km massing | 1,127 | 0.18 | 0.2 % | 51.1 % | 13,715 | 10 |
| C 2–5 km tiles (seen tiles only) | 231 | 0.03 | 0 % | 8.7 % | 130 | 8 |
| **Total** | | | | | **19,036** (3.1 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 39.1 km of main road and 49.4 km of main line within 10 km; land use unmapped 95.5 %, water 1.2 %, farmland 1.1 %, residential 1.1 %, forest 0.3 %.

Far landmarks: water_tower (water_tower, 4.0 km); water_tower (water_tower, 4.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 85.4 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only helper`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/helper.json](osm/helper.json), [ring B massing](osm/helper.massing.json.gz).
