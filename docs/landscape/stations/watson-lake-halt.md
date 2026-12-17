# 114 · Watson Lake Halt

Canada · region `subarctic-wild` · tier halt · style `alpine-halt` · platform right in game · travel bearing 147° (route-bearing (no main rail line within 450 m))

OSM station: [Watson Lake Shuttle and Freight (node/12540780311)](https://www.openstreetmap.org/node/12540780311) at 60.060387, -128.699235; name-match, 599 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/60.060387/-128.699235)

![2 km OSM map of Watson Lake Halt](maps/watson-lake-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 10 buildings, median 8 m (house, yes); right: 8 buildings, median 8 m (yes, house).
- **Road pattern**: 4.6 km of road per km² (sparse, rural); main roads near the station: Alaska Highway.
- **Landmarks**: Sign Post Forest (attraction, 832 m); Sign Post Forest (attraction, 886 m).
- **Water**: Hour Glass Lakes, Wye Lake.
- **Far ring (2–5 km)**: 0.5 % of its buildings are seen from the track (1 of 44 tiles); the far skyline rises above the near one in 4 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 4.08° at bearing 44°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 695 (95) |
| Building cover | 1.1 % |
| Height or levels tagged | 0.7 % (median 1 levels, median 3.2 m, max 6.4 m) |
| Height spread | 0-6 m: 3, 6-12 m: 2, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | house 42.4 %, yes 38.6 %, garage 6 %, shed 3.6 %, commercial 1.7 %, church 0.9 %, cabin 0.9 %, semidetached_house 0.9 % |
| Materials / colours | – |
| Roads | 58.4 km, 4.6 km/km² (main roads 0.42 km/km²) |
| Rail | – |
| Land use | forest 64 %, water 8.7 %, commercial 8.7 %, residential 7.3 %, unmapped 6.2 %, scrub 2.8 %, park 1.3 % |
| Platforms / canopies / landmarks | 0 / 0 / 28 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 95 | 0.02 | 1.1 % | 40 % | 1,449 | 12 |
| B 0.5–2 km massing | 600 | 0.11 | 0.7 % | 21.3 % | 7,026 | 11 |
| C 2–5 km tiles (seen tiles only) | 189 | 0.03 | 0 % | 0.5 % | 30 | 8 |
| **Total** | | | | | **8,505** (1.4 % of the 610,000 headroom) | **31** (14.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 32.2 km of main road and 0 km of main line within 10 km; land use forest 79 %, unmapped 10.8 %, water 8.3 %, scrub 1.8 %, industrial 0.1 %.

Far landmarks: chimney (chimney, 2.3 km); chimney (chimney, 2.7 km); chimney (chimney, 2.8 km).

## Gaps in OSM

- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only watson-lake-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-01T20:58:13Z). Terrain: AWS Terrain Tiles. Data: [osm/watson-lake-halt.json](osm/watson-lake-halt.json), [ring B massing](osm/watson-lake-halt.massing.json.gz).
