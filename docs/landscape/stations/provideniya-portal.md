# 102 · Provideniya Portal

Russia · region `subarctic-wild` · tier halt · style `alpine-halt` · platform right in game · travel bearing 81.1° (route-bearing (no main rail line within 450 m))

OSM station: not found at 65.58, -170.95; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/65.58/-170.95)

![2 km OSM map of Provideniya Portal](maps/provideniya-portal.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 0.5 km of road per km² (sparse, rural); main roads near the station: none mapped within 600 m.
- **Water**: Залив Лаврентия.
- **Far ring (2–5 km)**: 51 % of its buildings are seen from the track (22 of 29 tiles); the far skyline rises above the near one in 22 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Перевальная (245°, 9.3 km); highest terrain silhouette 1.51° at bearing 260°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 20 (0) |
| Building cover | 0 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 100 % |
| Materials / colours | – |
| Roads | 6 km, 0.5 km/km² (main roads 0 km/km²) |
| Rail | – |
| Land use | unmapped 97.6 %, water 1.3 %, industrial 0.6 %, bare 0.3 %, cemetery 0.2 %, park 0 % |
| Platforms / canopies / landmarks | 0 / 0 / 0 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| B 0.5–2 km massing | 20 | 0.00 | 0 % | 100 % | 203 | 3 |
| C 2–5 km tiles (seen tiles only) | 157 | 0.06 | 1.3 % | 51 % | 620 | 8 |
| **Total** | | | | | **823** (0.1 % of the 610,000 headroom) | **11** (5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 0 km of main road and 0 km of main line within 10 km; land use unmapped 98.9 %, water 1 %, industrial 0 %, residential 0 %.


## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 97.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only provideniya-portal`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/provideniya-portal.json](osm/provideniya-portal.json), [ring B massing](osm/provideniya-portal.massing.json.gz).
