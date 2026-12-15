# 129 · Chico

USA · region `california-sierra` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 139° (osm main-line axis within 450 m)

OSM station: [Chico (node/6135688780)](https://www.openstreetmap.org/node/6135688780) at 39.723323, -121.846103; name-match, 498 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.723323/-121.846103)

![2 km OSM map of Chico](maps/chico.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -7 m along): about 79 m along the track × 15 m deep, footprint 1,154 m², 1 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 4 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 22 buildings, median 8 m (yes, apartments); right: 13 buildings, median 10 m (apartments, detached).
- **Road pattern**: 17.1 km of road per km² (town streets); main roads near the station: West 9th Street, Walnut Street, Nord Avenue, West 8th Street, West 2nd Street.
- **Landmarks**: Saint Augustine of Canterbury (worship:christian, 662 m); Saint Augustine of Canterbury (worship:christian, 673 m); El Rey Theater (building:yes, 775 m); El Rey Theater (building:yes, 777 m).
- **Water**: The Beach.
- **Far ring (2–5 km)**: 3.7 % of its buildings are seen from the track (102 of 514 tiles); the far skyline rises above the near one in 2 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Klean Kanteen (103°, 5.2 km), Chico Community Observatory (46°, 7.6 km), Chico Air Museum (354°, 8.9 km), tower (113°, 5.5 km); flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,165 (576) |
| Building cover | 7.9 % |
| Height or levels tagged | 20.1 % (median 2 levels, median 6.4 m, max 28.8 m) |
| Height spread | 0-6 m: 234, 6-12 m: 392, 12-20 m: 9, 20-40 m: 2, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.1 % tagged) | flat 100 % |
| Building types | yes 50.3 %, apartments 15.6 %, detached 7.1 %, residential 6.9 %, retail 4.2 %, school 2.5 %, carport 1.8 %, house 1.7 % |
| Materials / colours | tan (1) |
| Roads | 214.4 km, 17.1 km/km² (main roads 2.25 km/km²) |
| Rail | rail 4 km, rail:yard 2.08 km, rail:siding 1.43 km, rail:spur 0.85 km |
| Land use | residential 34.3 %, unmapped 28.5 %, farmland 18 %, civic 4.8 %, park 3.4 %, construction 2.9 %, parking 2.9 % |
| Platforms / canopies / landmarks | 1 / 4 / 84 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 576 | 0.17 | 29.9 % | 24.5 % | 8,845 | 12 |
| B 0.5–2 km massing | 2,589 | 0.84 | 18 % | 19.6 % | 34,308 | 16 |
| C 2–5 km tiles (seen tiles only) | 7,553 | 3.05 | 3.7 % | 3.7 % | 3,530 | 8 |
| **Total** | | | | | **46,683** (7.7 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 75.7 km of main road and 20.2 km of main line within 10 km; land use unmapped 57 %, farmland 27.4 %, residential 6.5 %, water 3.6 %, park 3.4 %.

Far landmarks: Chico Mall (building:yes, 3.6 km); Cinemark Chico 14 and XD (worship:?, 4.1 km); AT&T Chico Radio (tower, 2.5 km); water_tower (water_tower, 2.2 km); water_tower (water_tower, 2.2 km); tower (tower, 3.1 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 20 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only chico`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/chico.json](osm/chico.json), [ring B massing](osm/chico.massing.json.gz).
