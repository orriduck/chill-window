# 056 · Shiyan East (十堰东站)

China · region `central-china` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 126.2° (route-bearing (no main rail line within 450 m))

OSM station: not found at 32.63, 110.85; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/32.63/110.85)

![2 km OSM map of Shiyan East](maps/shiyan-east.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 5.8 km of road per km² (sparse, rural); main roads near the station: 福银高速, 发展大道.
- **Water**: 马家河, 丹江口水库.
- **Far ring (2–5 km)**: 0.2 % of its buildings are seen from the track (1 of 138 tiles); the far skyline rises above the near one in 64 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 11 buildings of 40 m and taller are seen from the track; landmarks building:yes (303°, 5.9 km), building:yes (303°, 5.9 km), building:yes (303°, 6.0 km), building:yes (302°, 6.0 km); highest terrain silhouette 9.69° at bearing 62°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 37 (0) |
| Building cover | 3 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 100 % |
| Materials / colours | – |
| Roads | 73 km, 5.8 km/km² (main roads 3.58 km/km²) |
| Rail | – |
| Land use | unmapped 49.8 %, industrial 24.4 %, construction 15.7 %, forest 6.2 %, residential 1.8 %, civic 1 %, park 0.7 % |
| Platforms / canopies / landmarks | 0 / 0 / 0 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| B 0.5–2 km massing | 37 | 0.39 | 0 % | 5.4 % | 424 | 7 |
| C 2–5 km tiles (seen tiles only) | 419 | 1.32 | 0.2 % | 0.2 % | 40 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 11 | 0.02 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **464** (0.1 % of the 610,000 headroom) | **15** (6.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 363.5 km of main road and 80.6 km of main line within 10 km; land use unmapped 86.6 %, forest 4.2 %, industrial 3 %, residential 2.8 %, water 1.7 %.


## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 49.8 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only shiyan-east`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/shiyan-east.json](osm/shiyan-east.json), [ring B massing](osm/shiyan-east.massing.json.gz).
