# 110 · Tok Junction Halt

USA · region `subarctic-wild` · tier halt · style `alpine-halt` · platform right in game · travel bearing 87.6° (route-bearing (no main rail line within 450 m))

OSM station: not found at 63.34, -142.99; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/63.34/-142.99)

![2 km OSM map of Tok Junction Halt](maps/tok-junction-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 4.3 km of road per km² (sparse, rural); main roads near the station: Center Street, Tok Cutoff, Alaska Highway.
- **Water**: Tanana River.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 15 tiles); the far skyline rises above the near one in 7 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks tower (103°, 9.9 km); highest terrain silhouette 1.31° at bearing 344°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 80 (9) |
| Building cover | 0.4 % |
| Height or levels tagged | 5 % (median 1 levels, median 3.2 m, max 3.2 m) |
| Height spread | 0-6 m: 4, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 97.5 %, office 1.3 %, school 1.3 % |
| Materials / colours | log (1) |
| Roads | 54.5 km, 4.3 km/km² (main roads 0.52 km/km²) |
| Rail | – |
| Land use | unmapped 71.3 %, forest 16.6 %, residential 5.1 %, commercial 4.2 %, civic 1.6 %, industrial 1 %, park 0.2 % |
| Platforms / canopies / landmarks | 0 / 0 / 14 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 9 | 0.01 | 11.1 % | 55.6 % | 150 | 12 |
| B 0.5–2 km massing | 71 | 0.04 | 4.2 % | 35.2 % | 956 | 6 |
| C 2–5 km tiles (seen tiles only) | 39 | 0.01 | 28.2 % | 0 % | 0 | 8 |
| **Total** | | | | | **1,106** (0.2 % of the 610,000 headroom) | **26** (11.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 29.6 km of main road and 0 km of main line within 10 km; land use unmapped 59.9 %, forest 29.1 %, park 9.2 %, water 1.8 %, industrial 0 %.


## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 5 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 71.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only tok-junction-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/tok-junction-halt.json](osm/tok-junction-halt.json), [ring B massing](osm/tok-junction-halt.massing.json.gz).
