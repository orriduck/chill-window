# 170 · Deer Lake

Canada · region `maritimes` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 65.2° (route-bearing (no main rail line within 450 m))

OSM station: not found at 49.17, -57.43; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/49.17/-57.43)

![2 km OSM map of Deer Lake](maps/deer-lake.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 2 buildings, median 8 m (yes); right: 0 buildings, median – m (none).
- **Road pattern**: 4.7 km of road per km² (sparse, rural); main roads near the station: Trans Canada Highway, Chapel Hill Road, Commerce Street, High Street, Main Street.
- **Landmarks**: Deer Lake Hydro Plant (building:yes, 422 m); Deer Lake Hydro Plant (building:yes, 454 m).
- **Water**: Pumphouse Pond, Glide Lake, Upper Humber River.
- **Far ring (2–5 km)**: 3.6 % of its buildings are seen from the track (4 of 36 tiles); the far skyline rises above the near one in 10 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 5.57° at bearing 176°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 173 (18) |
| Building cover | 0.6 % |
| Height or levels tagged | 0.6 % (median – levels, median 4 m, max 4 m) |
| Height spread | 0-6 m: 1, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 96 %, school 1.2 %, commercial 1.2 %, retail 1.2 %, service 0.6 % |
| Materials / colours | – |
| Roads | 58.4 km, 4.7 km/km² (main roads 1.74 km/km²) |
| Rail | – |
| Land use | unmapped 53.7 %, water 20.8 %, residential 17.4 %, forest 2.5 %, industrial 1.9 %, park 0.9 %, bare 0.9 % |
| Platforms / canopies / landmarks | 0 / 0 / 15 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 18 | 0.02 | 5.6 % | 61.1 % | 258 | 12 |
| B 0.5–2 km massing | 155 | 0.06 | 0 % | 23.2 % | 1,985 | 8 |
| C 2–5 km tiles (seen tiles only) | 197 | 0.04 | 0 % | 3.6 % | 120 | 8 |
| **Total** | | | | | **2,363** (0.4 % of the 610,000 headroom) | **28** (12.7 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 33.6 km of main road and 0 km of main line within 10 km; land use unmapped 86.2 %, water 11.2 %, forest 2.1 %, scrub 0.3 %, industrial 0.1 %.


## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 53.7 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only deer-lake`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/deer-lake.json](osm/deer-lake.json), [ring B massing](osm/deer-lake.massing.json.gz).
