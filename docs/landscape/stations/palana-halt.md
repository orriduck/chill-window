# 098 · Palana Halt

Russia · region `subarctic-wild` · tier halt · style `alpine-halt` · platform right in game · travel bearing 27.3° (route-bearing (no main rail line within 450 m))

OSM station: not found at 59.09, 159.95; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/59.09/159.95)

![2 km OSM map of Palana Halt](maps/palana-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 2 km of road per km² (sparse, rural); main roads near the station: none mapped within 600 m.
- **Water**: Михакина, Палана.
- **Far ring (2–5 km)**: 18.9 % of its buildings are seen from the track (4 of 12 tiles); the far skyline rises above the near one in 13 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 13.59° at bearing 284°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 406 (43) |
| Building cover | 0.8 % |
| Height or levels tagged | 3 % (median 5 levels, median 16 m, max 16 m) |
| Height spread | 0-6 m: 1, 6-12 m: 5, 12-20 m: 6, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 89.4 %, residential 4.7 %, apartments 2.2 %, garage 1.7 %, church 0.5 %, dormitory 0.5 %, detached 0.2 %, industrial 0.2 % |
| Materials / colours | – |
| Roads | 25.2 km, 2 km/km² (main roads 0.14 km/km²) |
| Rail | – |
| Land use | forest 59.2 %, unmapped 33.6 %, farmland 5.2 %, water 1.1 %, industrial 0.7 %, cemetery 0.2 %, residential 0 % |
| Platforms / canopies / landmarks | 0 / 0 / 12 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 43 | 0.02 | 7 % | 53.5 % | 493 | 12 |
| B 0.5–2 km massing | 363 | 0.09 | 2.5 % | 74.4 % | 3,981 | 8 |
| C 2–5 km tiles (seen tiles only) | 37 | 0.01 | 2.7 % | 18.9 % | 70 | 8 |
| **Total** | | | | | **4,544** (0.7 % of the 610,000 headroom) | **28** (12.7 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 6.1 km of main road and 0 km of main line within 10 km; land use unmapped 99.6 %, water 0.3 %, scrub 0.1 %, industrial 0 %.


## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only palana-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/palana-halt.json](osm/palana-halt.json), [ring B massing](osm/palana-halt.massing.json.gz).
