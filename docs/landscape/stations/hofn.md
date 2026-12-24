# 177 · Höfn

Iceland · region `north-atlantic` · tier halt · style `alpine-halt` · platform right in game · travel bearing 100.8° (route-bearing (no main rail line within 450 m))

OSM station: not found at 64.25, -15.21; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/64.25/-15.21)

![2 km OSM map of Höfn](maps/hofn.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 29 buildings, median 8 m (yes, detached); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 3 km of road per km² (sparse, rural); main roads near the station: Hafnarbraut, Víkurbraut, Óslandsvegur, Álaugarvegur.
- **Landmarks**: Hvammur (guest_house, 170 m); Hvammur (guest_house, 176 m); Höfn Guesthouse (guest_house, 178 m); Höfn Guesthouse (guest_house, 187 m).
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 30 tiles); the far skyline rises above the near one in 4 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Seljavellir Guesthouse (1°, 6.2 km), Bergárfoss (28°, 7.6 km), Skarðstindur (61°, 9.0 km), Háitindur (36°, 9.4 km); highest terrain silhouette 1.56° at bearing 20°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 763 (195) |
| Building cover | 1.4 % |
| Height or levels tagged | 2 % (median 1 levels, median 3.2 m, max 7 m) |
| Height spread | 0-6 m: 12, 6-12 m: 3, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (3 % tagged) | gabled 52.2 %, pyramidal 17.4 %, flat 8.7 %, hipped 8.7 %, mansard 8.7 %, skillion 4.3 % |
| Building types | yes 88.3 %, house 3.5 %, garage 2 %, detached 1.7 %, apartments 0.8 %, retail 0.7 %, industrial 0.7 %, school 0.5 % |
| Materials / colours | concrete (1) |
| Roads | 38.1 km, 3 km/km² (main roads 0.33 km/km²) |
| Rail | – |
| Land use | unmapped 58.3 %, park 12.7 %, scrub 9.7 %, bare 9.7 %, residential 3.9 %, industrial 2.5 %, commercial 1 % |
| Platforms / canopies / landmarks | 0 / 0 / 42 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 195 | 0.05 | 2.1 % | 24.6 % | 3,707 | 12 |
| B 0.5–2 km massing | 568 | 0.13 | 1.9 % | 1.2 % | 7,762 | 8 |
| C 2–5 km tiles (seen tiles only) | 73 | 0.01 | 1.4 % | 0 % | 0 | 8 |
| **Total** | | | | | **11,469** (1.9 % of the 610,000 headroom) | **28** (12.7 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 27.9 km of main road and 0 km of main line within 10 km; land use unmapped 59.4 %, scrub 19.6 %, park 10.6 %, bare 3.5 %, water 3.3 %.

Far landmarks: Hvanneyjarviti (lighthouse, 2.4 km); Hornafjörður (lighthouse, 2.1 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 3 % of buildings.
- 58.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only hofn`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/hofn.json](osm/hofn.json), [ring B massing](osm/hofn.massing.json.gz).
