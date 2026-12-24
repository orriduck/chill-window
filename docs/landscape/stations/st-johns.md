# 173 · St. John's

Canada · region `maritimes` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 69.3° (route-bearing (no main rail line within 450 m))

OSM station: [Railway Coastal Museum (way/199699105)](https://www.openstreetmap.org/way/199699105) at 47.554555, -52.713476; nearest-train-station, 659 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.554555/-52.713476)

![2 km OSM map of St. John's](maps/st-johns.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -3 m along): about 46 m along the track × 46 m deep, footprint 987 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 28 buildings, median 7 m (terrace, house); right: 6 buildings, median 8 m (commercial, yes).
- **Road pattern**: 13 km of road per km² (town streets); main roads near the station: Pitt's Memorial Drive, Water Street, New Gower Street, Springdale Street, Job Street.
- **Landmarks**: Railway Coastal Museum (attraction, 4 m); Railway Coastal Museum (attraction, 7 m); The Idea Factory (building:commercial, 140 m); The Idea Factory (building:commercial, 151 m).
- **Water**: Beaver Pond, Duck Pond, Soldiers Pond.
- **Far ring (2–5 km)**: 3.4 % of its buildings are seen from the track (12 of 361 tiles); the far skyline rises above the near one in 19 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks St. John's Magnetic Observatory (31°, 5.3 km), Tirecraft (355°, 5.8 km), Masjid-an-Noor (17°, 6.1 km), Cameron International (25°, 6.4 km); highest terrain silhouette 10.35° at bearing 118°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,136 (88) |
| Building cover | 5.6 % |
| Height or levels tagged | 3.4 % (median 3 levels, median 9.6 m, max 60 m) |
| Height spread | 0-6 m: 14, 6-12 m: 109, 12-20 m: 8, 20-40 m: 7, 40-80 m: 2, 80+ m: 0 |
| Roof shapes (0.2 % tagged) | flat 71.4 %, gabled 28.6 % |
| Building types | house 44 %, yes 24.4 %, shed 12.7 %, terrace 9.8 %, commercial 2.4 %, garage 1.8 %, residential 1.6 %, semidetached_house 1.4 % |
| Materials / colours | brick (1) |
| Roads | 162.8 km, 13 km/km² (main roads 3.75 km/km²) |
| Rail | – |
| Land use | unmapped 51.3 %, scrub 22.7 %, residential 10.7 %, park 4.1 %, industrial 3 %, parking 2.3 %, commercial 1.9 % |
| Platforms / canopies / landmarks | 0 / 0 / 127 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 88 | 0.04 | 14.8 % | 73.9 % | 1,822 | 12 |
| B 0.5–2 km massing | 4,048 | 0.66 | 3.1 % | 6.2 % | 45,253 | 13 |
| C 2–5 km tiles (seen tiles only) | 4,769 | 1.67 | 6.1 % | 3.4 % | 460 | 8 |
| **Total** | | | | | **47,535** (7.8 % of the 610,000 headroom) | **33** (15 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 145.8 km of main road and 0 km of main line within 10 km; land use unmapped 65.7 %, forest 17.2 %, water 6 %, residential 5.1 %, park 1.6 %.

Far landmarks: Sheraton Hotel Newfoundland (hotel, 2.1 km); Fort William Building (building:yes, 2.3 km); Cabot Tower (signal_station, 2.9 km); Education (building:university, 2.5 km); building:semidetached_house (building:semidetached_house, 2.2 km); building:semidetached_house (building:semidetached_house, 2.2 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- No platforms mapped within 800 m.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 51.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only st-johns`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/st-johns.json](osm/st-johns.json), [ring B massing](osm/st-johns.massing.json.gz).
