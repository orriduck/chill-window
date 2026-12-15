# 109 · Glennallen Halt

USA · region `subarctic-wild` · tier halt · style `alpine-halt` · platform left in game · travel bearing 53.6° (route-bearing (no main rail line within 450 m))

OSM station: not found at 62.11, -145.54; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/62.11/-145.54)

![2 km OSM map of Glennallen Halt](maps/glennallen-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 4 buildings, median 8 m (yes); right: 9 buildings, median 8 m (yes).
- **Road pattern**: 1.8 km of road per km² (sparse, rural); main roads near the station: Glenn Highway.
- **Far ring (2–5 km)**: 38.9 % of its buildings are seen from the track (11 of 23 tiles); the far skyline rises above the near one in 16 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 1.38° at bearing 304°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 90 (48) |
| Building cover | 0.2 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 93.3 %, office 2.2 %, retail 1.1 %, radio_station 1.1 %, industrial 1.1 %, roof 1.1 % |
| Materials / colours | – |
| Roads | 22.4 km, 1.8 km/km² (main roads 0.32 km/km²) |
| Rail | – |
| Land use | forest 64.8 %, unmapped 26.7 %, residential 4.6 %, commercial 1.1 %, scrub 1 %, water 0.8 %, civic 0.6 % |
| Platforms / canopies / landmarks | 0 / 0 / 6 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 48 | 0.01 | 0 % | 83.3 % | 636 | 12 |
| B 0.5–2 km massing | 42 | 0.02 | 0 % | 85.7 % | 486 | 5 |
| C 2–5 km tiles (seen tiles only) | 54 | 0.01 | 0 % | 38.9 % | 250 | 8 |
| **Total** | | | | | **1,372** (0.2 % of the 610,000 headroom) | **25** (11.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 31.6 km of main road and 0 km of main line within 10 km; land use unmapped 54 %, forest 41.5 %, water 3.1 %, scrub 0.9 %, residential 0.4 %.

Far landmarks: tower (tower, 3.9 km); tower (tower, 3.1 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only glennallen-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/glennallen-halt.json](osm/glennallen-halt.json), [ring B massing](osm/glennallen-halt.massing.json.gz).
