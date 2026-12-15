# 113 · Teslin Lake Halt

Canada · region `subarctic-wild` · tier halt · style `alpine-halt` · platform left in game · travel bearing 103° (route-bearing (no main rail line within 450 m))

OSM station: not found at 60.17, -132.72; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/60.17/-132.72)

![2 km OSM map of Teslin Lake Halt](maps/teslin-lake-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 2.6 km of road per km² (sparse, rural); main roads near the station: Alaska Highway.
- **Water**: Teslin Lake.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 0 tiles); the near ring hides the far skyline. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 3.87° at bearing 320°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 218 (24) |
| Building cover | 0.3 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 79.4 %, house 17.4 %, commercial 0.9 %, school 0.5 %, roof 0.5 %, retail 0.5 %, museum 0.5 %, service 0.5 % |
| Materials / colours | – |
| Roads | 33.3 km, 2.6 km/km² (main roads 0.34 km/km²) |
| Rail | – |
| Land use | forest 41.5 %, water 39.9 %, unmapped 12.7 %, residential 4.9 %, commercial 0.6 %, park 0.2 %, cemetery 0.1 % |
| Platforms / canopies / landmarks | 0 / 1 / 11 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 24 | 0.01 | 0 % | 95.8 % | 378 | 12 |
| B 0.5–2 km massing | 194 | 0.03 | 0 % | 59.3 % | 2,237 | 8 |
| C 2–5 km tiles (seen tiles only) | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| **Total** | | | | | **2,615** (0.4 % of the 610,000 headroom) | **20** (9.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 21.3 km of main road and 0 km of main line within 10 km; land use forest 58.6 %, water 20.7 %, unmapped 19.8 %, scrub 0.9 %.


## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only teslin-lake-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-09T21:20:55Z). Terrain: AWS Terrain Tiles. Data: [osm/teslin-lake-halt.json](osm/teslin-lake-halt.json), [ring B massing](osm/teslin-lake-halt.massing.json.gz).
