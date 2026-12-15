# 159 · Poughkeepsie

USA · region `us-northeast` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 180.2° (osm main-line axis within 450 m)

OSM station: [Poughkeepsie (node/7013008773)](https://www.openstreetmap.org/node/7013008773) at 41.70704, -73.938024; name-match, 368 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.70704/-73.938024)

![2 km OSM map of Poughkeepsie](maps/poughkeepsie.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -9 m along): about 74 m along the track × 25 m deep, footprint 1,222 m², 0.1 m high, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (2 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 7 buildings, median 8 m (yes, roof); right: 5 buildings, median 8 m (yes, garage).
- **Road pattern**: 12.8 km of road per km² (town streets); main roads near the station: Mid-Hudson Bridge, Jefferson Street, Union Street, Church Street, South Clover Street.
- **Landmarks**: Mid-Hudson Children's Museum (museum, 209 m); Mid-Hudson Children's Museum (museum, 219 m); Saint Peter Catholic Church (worship:christian, 246 m); Saint Peter Catholic Church (worship:christian, 277 m).
- **Water**: Hudson River, Inwood Lake, Fallkill Creek.
- **Far ring (2–5 km)**: 0.6 % of its buildings are seen from the track (22 of 494 tiles); the far skyline rises above the near one in 51 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Vanderbilt Mansion (358°, 9.9 km), Spy Hill (119°, 5.4 km), Milton Railroad Station (193°, 6.2 km), Roosevelt Theatre (6°, 6.8 km); highest terrain silhouette 6.62° at bearing 74°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,218 (311) |
| Building cover | 7.8 % |
| Height or levels tagged | 2.4 % (median 2 levels, median 9.6 m, max 39 m) |
| Height spread | 0-6 m: 21, 6-12 m: 40, 12-20 m: 32, 20-40 m: 9, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.7 % tagged) | gabled 82.8 %, flat 10.3 %, hipped 3.4 %, pyramidal 3.4 % |
| Building types | yes 86 %, detached 6.3 %, house 2.8 %, apartments 0.9 %, dormitory 0.8 %, residential 0.8 %, garage 0.5 %, university 0.3 % |
| Materials / colours | stone (1), grey (1), brown (1) |
| Roads | 160.9 km, 12.8 km/km² (main roads 2.99 km/km²) |
| Rail | rail 15.36 km, rail:yard 5.81 km, rail:spur 0.43 km, rail:crossover 0.4 km, disused:spur 0.28 km |
| Land use | unmapped 52.4 %, water 25.2 %, park 10.9 %, civic 5.7 %, parking 4.1 %, residential 1.1 %, construction 0.3 % |
| Platforms / canopies / landmarks | 2 / 1 / 69 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 311 | 0.07 | 8.4 % | 33.8 % | 5,699 | 12 |
| B 0.5–2 km massing | 3,907 | 0.92 | 1.9 % | 9 % | 46,912 | 15 |
| C 2–5 km tiles (seen tiles only) | 8,496 | 1.87 | 1.2 % | 0.6 % | 660 | 8 |
| **Total** | | | | | **53,271** (8.7 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 123.7 km of main road and 65.7 km of main line within 10 km; land use unmapped 82 %, water 5.5 %, park 4.8 %, scrub 2 %, forest 2 %.

Far landmarks: Noyes House (building:dormitory, 4.1 km); Cushing House (building:dormitory, 4.2 km); Gordon Commons (building:college, 4.0 km); building:detached (building:detached, 2.1 km); building:yes (building:yes, 3.2 km); Jewett House (building:dormitory, 3.9 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.
- 52.4 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only poughkeepsie`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/poughkeepsie.json](osm/poughkeepsie.json), [ring B massing](osm/poughkeepsie.massing.json.gz).
