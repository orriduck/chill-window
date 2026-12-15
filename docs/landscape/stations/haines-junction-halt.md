# 111 · Haines Junction Halt

Canada · region `subarctic-wild` · tier halt · style `alpine-halt` · platform left in game · travel bearing 111.6° (route-bearing (no main rail line within 450 m))

OSM station: not found at 60.75, -137.51; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/60.75/-137.51)

![2 km OSM map of Haines Junction Halt](maps/haines-junction-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 7 buildings, median 8 m (yes, residential); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 3.1 km of road per km² (sparse, rural); main roads near the station: Haines Road, Alaska Highway.
- **Water**: Dezadeash River.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 30 tiles); the far skyline rises above the near one in 3 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 5.42° at bearing 182°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 459 (77) |
| Building cover | 0.7 % |
| Height or levels tagged | 0.4 % (median 2 levels, median 6.4 m, max 6.4 m) |
| Height spread | 0-6 m: 1, 6-12 m: 1, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 76.5 %, detached 9.8 %, house 9.6 %, commercial 1.7 %, residential 0.7 %, retail 0.4 %, garage 0.2 %, church 0.2 % |
| Materials / colours | – |
| Roads | 39.1 km, 3.1 km/km² (main roads 0.49 km/km²) |
| Rail | – |
| Land use | forest 78.5 %, residential 10.4 %, water 4.3 %, unmapped 3.4 %, scrub 2.9 %, industrial 0.2 %, park 0.1 % |
| Platforms / canopies / landmarks | 0 / 0 / 33 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 77 | 0.02 | 0 % | 18.2 % | 936 | 12 |
| B 0.5–2 km massing | 382 | 0.07 | 0.5 % | 5.2 % | 4,234 | 8 |
| C 2–5 km tiles (seen tiles only) | 66 | 0.01 | 0 % | 0 % | 0 | 8 |
| **Total** | | | | | **5,170** (0.8 % of the 610,000 headroom) | **28** (12.7 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 33.6 km of main road and 0 km of main line within 10 km; land use forest 67.4 %, unmapped 23 %, scrub 4.8 %, water 4.6 %, park 0.2 %.


## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only haines-junction-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-09T21:20:55Z). Terrain: AWS Terrain Tiles. Data: [osm/haines-junction-halt.json](osm/haines-junction-halt.json), [ring B massing](osm/haines-junction-halt.massing.json.gz).
