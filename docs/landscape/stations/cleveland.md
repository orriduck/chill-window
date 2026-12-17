# 153 · Cleveland

USA · region `great-lakes` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 59.3° (osm main-line axis within 450 m)

OSM station: [Cleveland Lakefront Station (way/131429481)](https://www.openstreetmap.org/way/131429481) at 41.505637, -81.696409; name-match, 721 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.505637/-81.696409)

![2 km OSM map of Cleveland](maps/cleveland.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -3 m along): about 48 m along the track × 31 m deep, footprint 990 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 7 platform features within 800 m (0 tagged covered or sheltered), 3 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 14.7 km of road per km² (town streets); main roads near the station: West 6th Street, West Saint Clair Avenue, Lakeside Avenue East, Erieside Avenue, West 3rd Street.
- **Landmarks**: Cleveland Lakefront Station (building:train_station, 3 m); Cleveland Lakefront Station (building:train_station, 21 m); Great Lakes Science Center (museum, 181 m); Dome Theater (building:yes, 185 m).
- **Water**: Cuyahoga River, Old River, Lake Erie.
- **Far ring (2–5 km)**: 0.7 % of its buildings are seen from the track (54 of 557 tiles); the far skyline rises above the near one in 20 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 12 of 16 buildings of 40 m and taller are seen from the track; landmarks St. Luke's Hospital (107°, 7.9 km), Cleveland Central Catholic High School (139°, 6.8 km), Former South High School (137°, 7.5 km), Wade Memorial Chapel (84°, 8.5 km); highest terrain silhouette 8.93° at bearing 114°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 997 (45) |
| Building cover | 12.1 % |
| Height or levels tagged | 31.9 % (median 4 levels, median 16 m, max 289 m) |
| Height spread | 0-6 m: 20, 6-12 m: 73, 12-20 m: 119, 20-40 m: 53, 40-80 m: 33, 80+ m: 20 |
| Roof shapes (8.3 % tagged) | flat 91.6 %, hipped 3.6 %, dome 2.4 %, pyramidal 2.4 % |
| Building types | yes 60.4 %, commercial 15.5 %, apartments 10.5 %, industrial 1.9 %, house 1.3 %, parking 1 %, office 1 %, university 1 % |
| Materials / colours | brick (13), glass (4), concrete/glass (1), stone (1), brown (18), beige (13), black (3), blue (2), tan (1) |
| Roads | 185 km, 14.7 km/km² (main roads 5.29 km/km²) |
| Rail | rail 27.46 km, subway 7.86 km, light_rail 6.59 km, disused:spur 1.6 km, disused 1.28 km |
| Land use | water 38.1 %, commercial 18.1 %, industrial 12.4 %, park 8.7 %, unmapped 7.9 %, parking 6.2 %, civic 2.3 % |
| Platforms / canopies / landmarks | 7 / 3 / 255 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 45 | 0.17 | 31.1 % | 73.3 % | 1,323 | 12 |
| B 0.5–2 km massing | 952 | 1.36 | 31.9 % | 23.3 % | 15,541 | 13 |
| C 2–5 km tiles (seen tiles only) | 20,517 | 5.68 | 0.9 % | 0.7 % | 1,770 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 16 | 0.03 | 100 % | 75 % | 120 | 1 |
| **Total** | | | | | **18,754** (3.1 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 276.7 km of main road and 234.5 km of main line within 10 km; land use water 42.9 %, residential 29.1 %, industrial 8 %, commercial 4.3 %, forest 4.1 %.

Far landmarks: Fenn Tower (building:university, 2.1 km); Willson Tower (building:apartments, 3.7 km); West Side Market (worship:?, 2.4 km); The Brownhoist (building:yes, 3.2 km); EJ Kovacic Recreation Center (worship:?, 4.6 km); Columbus Road Bridge (bridge, 2.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 8 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only cleveland`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/cleveland.json](osm/cleveland.json), [ring B massing](osm/cleveland.massing.json.gz).
