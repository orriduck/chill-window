# 127 · Dunsmuir

USA · region `california-sierra` · tier halt · style `alpine-halt` · platform left in game · travel bearing 173.8° (osm main-line axis within 450 m)

OSM station: [Dunsmuir (way/759060959)](https://www.openstreetmap.org/way/759060959) at 41.211225, -122.270553; name-match, 144 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.211225/-122.270553)

![2 km OSM map of Dunsmuir](maps/dunsmuir.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -2 m along): about 22 m along the track × 21 m deep, footprint 251 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 3 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 5 buildings, median 8 m (yes); right: 36 buildings, median 8 m (yes, commercial).
- **Road pattern**: 4.8 km of road per km² (sparse, rural); main roads near the station: Cascade Wonderland Highway, Dunsmuir Avenue.
- **Landmarks**: Dunsmuir (building:yes, 3 m); Dunsmuir (building:yes, 14 m); Dunsmuir Branch Siskiyou County Public Library (building:yes, 89 m); Dunsmuir Branch Siskiyou County Public Library (building:yes, 97 m).
- **Water**: Sacramento River.
- **Far ring (2–5 km)**: 0.4 % of its buildings are seen from the track (2 of 45 tiles); the far skyline rises above the near one in 6 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Castle Dome (229°, 6.2 km), Snowmans Hill (41°, 7.5 km), Dogwood Butte (63°, 9.5 km), Mount Hubris (233°, 6.7 km); highest terrain silhouette 20.07° at bearing 112°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,063 (364) |
| Building cover | 1.3 % |
| Height or levels tagged | 0.4 % (median 2 levels, median 6.4 m, max 6.4 m) |
| Height spread | 0-6 m: 0, 6-12 m: 4, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 78.6 %, detached 8.6 %, garage 4.4 %, house 3.4 %, static_caravan 1.5 %, commercial 0.8 %, apartments 0.4 %, retail 0.4 % |
| Materials / colours | – |
| Roads | 60.9 km, 4.8 km/km² (main roads 1.12 km/km²) |
| Rail | rail 8.15 km, rail:yard 2.07 km, rail:siding 0.34 km, rail:spur 0.1 km, rail:crossover 0.07 km |
| Land use | unmapped 52.2 %, forest 44.1 %, water 1.7 %, railway 0.5 %, park 0.4 %, residential 0.3 %, farmland 0.3 % |
| Platforms / canopies / landmarks | 1 / 3 / 21 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 364 | 0.06 | 0.8 % | 27.5 % | 5,079 | 12 |
| B 0.5–2 km massing | 699 | 0.10 | 0.1 % | 28.5 % | 7,896 | 7 |
| C 2–5 km tiles (seen tiles only) | 450 | 0.06 | 1.1 % | 0.4 % | 20 | 8 |
| **Total** | | | | | **12,995** (2.1 % of the 610,000 headroom) | **27** (12.3 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000 m along the track (no surface track at -2000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 57 km of main road and 42.6 km of main line within 10 km; land use unmapped 39.8 %, forest 34.4 %, park 18 %, water 6.9 %, farmland 0.8 %.

Far landmarks: Mount Bradley (peak, 3.4 km); tower (tower, 2.8 km); tower (tower, 2.8 km); tower (tower, 2.8 km); tower (tower, 3.3 km); tower (tower, 3.4 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 52.2 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only dunsmuir`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/dunsmuir.json](osm/dunsmuir.json), [ring B massing](osm/dunsmuir.massing.json.gz).
