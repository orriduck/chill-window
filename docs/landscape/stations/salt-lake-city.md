# 138 · Salt Lake City

USA · region `great-basin-rockies` · tier hub · style `na-brick-hub` · platform right in game · travel bearing 168.6° (osm main-line axis within 450 m)

OSM station: [Salt Lake Central (node/1615721573)](https://www.openstreetmap.org/node/1615721573) at 40.761593, -111.90899; name-match, 196 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.761593/-111.90899)

![2 km OSM map of Salt Lake City](maps/salt-lake-city.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -4 m along): about 28 m along the track × 17 m deep, footprint 301 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 9 platform features within 800 m (8 tagged covered or sheltered), 3 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 11 buildings, median 8 m (yes); right: 3 buildings, median 8 m (yes).
- **Road pattern**: 25.3 km of road per km² (dense urban grid); main roads near the station: 600 West, Dwight D. Eisenhower Highway, Veterans Memorial Highway, 400 South, 600 South.
- **Landmarks**: Salt Lake City Intermodal Hub (building:transportation, 166 m); Salt Lake City Intermodal Hub (building:transportation, 191 m); Rio Grande Depot (museum, 364 m); Rio Grande Depot (museum, 390 m).
- **Water**: Jordan River, Jordan & Salt Lake City Canal, City Creek.
- **Far ring (2–5 km)**: 2.9 % of its buildings are seen from the track (130 of 974 tiles); the far skyline rises above the near one in 37 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 3 buildings of 40 m and taller are seen from the track; landmarks Primary Children's Hospital (79°, 6.0 km), Lassonde Studios (87°, 5.7 km), University of Utah Hospital (80°, 6.2 km), Sugar House Monument (134°, 5.8 km); highest terrain silhouette 6.11° at bearing 58°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,646 (129) |
| Building cover | 19.7 % |
| Height or levels tagged | 8 % (median 3 levels, median 9.6 m, max 137.5 m) |
| Height spread | 0-6 m: 108, 6-12 m: 135, 12-20 m: 122, 20-40 m: 54, 40-80 m: 15, 80+ m: 15 |
| Roof shapes (1.2 % tagged) | flat 53.6 %, gabled 27.5 %, hipped 14.5 %, pyramidal 2.9 %, dome 1.4 % |
| Building types | yes 60.1 %, house 26.7 %, apartments 3 %, commercial 2.2 %, terrace 1.5 %, retail 1.3 %, office 0.8 %, roof 0.8 % |
| Materials / colours | glass (5), brick (3), concrete (1), steel;concrete;glass (1), #89664F (3), #afafb4 (1), #f3ede4 (1), #bcbcbe (1), #e9edcb (1) |
| Roads | 317.5 km, 25.3 km/km² (main roads 7.11 km/km²) |
| Rail | rail 22.12 km, light_rail 17.24 km, rail:yard 6.56 km, rail:spur 5.07 km, rail:siding 4.39 km |
| Land use | unmapped 42 %, residential 21.8 %, commercial 7.7 %, parking 7.4 %, park 7 %, industrial 5.5 %, scrub 3.1 % |
| Platforms / canopies / landmarks | 9 / 3 / 314 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 129 | 0.14 | 9.3 % | 61.2 % | 2,190 | 12 |
| B 0.5–2 km massing | 5,517 | 2.35 | 7.9 % | 4.7 % | 68,199 | 16 |
| C 2–5 km tiles (seen tiles only) | 41,024 | 9.73 | 3.1 % | 2.9 % | 4,820 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 3 | 0.00 | 100 % | 33.3 % | 10 | 1 |
| **Total** | | | | | **75,219** (12.3 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 295 km of main road and 117.6 km of main line within 10 km; land use unmapped 38.9 %, residential 19.6 %, industrial 13.3 %, park 7.8 %, scrub 5.4 %.

Far landmarks: Utah State Capitol Building (attraction, 2.5 km); The Cathedral of the Madeleine (heritage, 2.5 km); Salt Lake City Public Library (worship:?, 2.1 km); S J Quinney College of Law (building:university, 4.8 km); Ashby Apartments (building:apartments, 2.5 km); Utah Travel Council (yes, 2.4 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 8 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.
- 42 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only salt-lake-city`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/salt-lake-city.json](osm/salt-lake-city.json), [ring B massing](osm/salt-lake-city.massing.json.gz).
