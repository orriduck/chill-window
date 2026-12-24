# 180 · Perth

Scotland, UK · region `britain` · tier regional · style `victorian-iron` · platform left in game · travel bearing 162.2° (osm main-line axis within 450 m)

OSM station: [Perth (node/6960414984)](https://www.openstreetmap.org/node/6960414984) at 56.391475, -3.438396; name-match, 191 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/56.391475/-3.438396)

![2 km OSM map of Perth](maps/perth-uk.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -43 m along): about 256 m along the track × 159 m deep, footprint 14,506 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 7 platform features within 800 m (7 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 15 buildings, median 8 m (yes, house); right: 12 buildings, median 8 m (yes, apartments).
- **Road pattern**: 14.1 km of road per km² (town streets); main roads near the station: St Andrew Street, York Place, King James Place, Caledonian Road, King's Place.
- **Landmarks**: Radisson Blu Hotel (hotel, 119 m); Radisson Blu Hotel (hotel, 141 m);  (building:house, 427 m);  (building:house, 427 m).
- **Water**: River Tay, Willowgate, Town's Lade.
- **Far ring (2–5 km)**: 6.7 % of its buildings are seen from the track (92 of 394 tiles); the far skyline rises above the near one in 34 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Forgandenny Parish Church (207°, 5.3 km), Elcho Castle (110°, 5.5 km), Battleby (335°, 6.7 km), Dupplin Castle (236°, 6.7 km); highest terrain silhouette 4.82° at bearing 94°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 8,232 (876) |
| Building cover | 11.2 % |
| Height or levels tagged | 16.4 % (median 2 levels, median 6.4 m, max 28.8 m) |
| Height spread | 0-6 m: 186, 6-12 m: 1090, 12-20 m: 71, 20-40 m: 6, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.3 % tagged) | hipped 68 %, flat 16 %, gabled 12 %, pyramidal 4 % |
| Building types | house 51.3 %, yes 17.5 %, apartments 10.2 %, detached 5.8 %, residential 5.3 %, semidetached_house 2.9 %, garage 2.6 %, retail 1.2 % |
| Materials / colours | brick (1), metal (1), #464b45 (3) |
| Roads | 177.6 km, 14.1 km/km² (main roads 2.46 km/km²) |
| Rail | rail 14.21 km, rail:yard 2.09 km, disused:yard 0.85 km, rail:siding 0.85 km, rail:crossover 0.63 km |
| Land use | residential 35.2 %, unmapped 18.6 %, park 12.8 %, forest 10.5 %, water 5 %, industrial 4 %, civic 3.7 % |
| Platforms / canopies / landmarks | 7 / 0 / 143 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 876 | 0.14 | 14.6 % | 33.6 % | 18,605 | 12 |
| B 0.5–2 km massing | 7,356 | 1.26 | 16.7 % | 24 % | 90,795 | 15 |
| C 2–5 km tiles (seen tiles only) | 11,995 | 1.58 | 19.6 % | 6.7 % | 2,950 | 8 |
| **Total** | | | | | **112,350** (18.4 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 155 km of main road and 81.5 km of main line within 10 km; land use unmapped 43.6 %, farmland 32.9 %, forest 16.3 %, water 2.9 %, park 1.7 %.

Far landmarks: Kinnoull Hill (peak, 2.4 km); Kinnoull Tower (folly, 2.6 km); SSE Plc (building:commercial, 3.3 km); Scone Palace (attraction, 3.5 km); Huntingtower Castle (attraction, 3.7 km); Kinfauns Castle (manor, 3.7 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 16 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only perth-uk`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/perth-uk.json](osm/perth-uk.json), [ring B massing](osm/perth-uk.massing.json.gz).
