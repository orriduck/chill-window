# 097 · Klyuchi Boreal Halt

Russia · region `subarctic-wild` · tier halt · style `alpine-halt` · platform left in game · travel bearing 13.8° (route-bearing (no main rail line within 450 m))

OSM station: not found at 56.32, 160.85; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/56.32/160.85)

![2 km OSM map of Klyuchi Boreal Halt](maps/klyuchi-boreal.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 11 buildings, median 8 m (yes, apartments); right: 10 buildings, median 8 m (yes).
- **Road pattern**: 4.7 km of road per km² (sparse, rural); main roads near the station: улица Кирова.
- **Water**: Камчатка, Павловская протока, Куражечное.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 56 tiles); the far skyline rises above the near one in 10 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Домашняя (205°, 7.2 km); highest terrain silhouette 6.94° at bearing 334°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 615 (128) |
| Building cover | 1.4 % |
| Height or levels tagged | 3.7 % (median 2 levels, median 8 m, max 16 m) |
| Height spread | 0-6 m: 4, 6-12 m: 15, 12-20 m: 4, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (1.6 % tagged) | gabled 80 %, pyramidal 20 % |
| Building types | yes 95.6 %, apartments 2.1 %, house 1.5 %, storage_tank 0.3 %, school 0.2 %, detached 0.2 %, kindergarten 0.2 % |
| Materials / colours | – |
| Roads | 58.8 km, 4.7 km/km² (main roads 0.63 km/km²) |
| Rail | – |
| Land use | unmapped 43.9 %, forest 22.1 %, water 18.4 %, civic 9.4 %, scrub 5.6 %, cemetery 0.3 %, park 0.2 % |
| Platforms / canopies / landmarks | 0 / 0 / 9 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 128 | 0.04 | 6.3 % | 47.7 % | 1,416 | 12 |
| B 0.5–2 km massing | 487 | 0.14 | 3.1 % | 2.9 % | 5,047 | 9 |
| C 2–5 km tiles (seen tiles only) | 175 | 0.05 | 0 % | 0 % | 0 | 8 |
| **Total** | | | | | **6,463** (1.1 % of the 610,000 headroom) | **29** (13.2 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 21.6 km of main road and 0 km of main line within 10 km; land use forest 59.1 %, unmapped 20.3 %, water 12.2 %, scrub 4.8 %, park 3.7 %.


## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 4 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 2 % of buildings.
- 43.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only klyuchi-boreal`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/klyuchi-boreal.json](osm/klyuchi-boreal.json), [ring B massing](osm/klyuchi-boreal.massing.json.gz).
