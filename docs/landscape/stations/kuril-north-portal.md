# 094 · Kuril North Portal

Russia · region `subarctic-wild` · tier halt · style `alpine-halt` · platform right in game · travel bearing 50.1° (route-bearing (no main rail line within 450 m))

OSM station: not found at 45.55, 148.85; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/45.55/148.85)

![2 km OSM map of Kuril North Portal](maps/kuril-north-portal.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 0 km of road per km² (sparse, rural); main roads near the station: none mapped within 600 m.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 0 tiles); the near ring hides the far skyline. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Камуй (221°, 5.1 km), Демон (170°, 5.5 km), Квач (260°, 9.2 km); highest terrain silhouette 19.57° at bearing 210°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 0 (0) |
| Building cover | 0 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | – |
| Materials / colours | – |
| Roads | 0 km, 0 km/km² (main roads 0 km/km²) |
| Rail | – |
| Land use | unmapped 99.7 %, water 0.3 % |
| Platforms / canopies / landmarks | 0 / 0 / 0 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| B 0.5–2 km massing | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| C 2–5 km tiles (seen tiles only) | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| **Total** | | | | | **0** (0 % of the 610,000 headroom) | **0** (0 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 0 km of main road and 0 km of main line within 10 km; land use unmapped 98.3 %, water 1.4 %, forest 0.2 %.


## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- 99.7 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only kuril-north-portal`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/kuril-north-portal.json](osm/kuril-north-portal.json), [ring B massing](osm/kuril-north-portal.massing.json.gz).
