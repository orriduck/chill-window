# 128 · Redding

USA · region `california-sierra` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 161.1° (osm main-line axis within 450 m)

OSM station: [Redding (node/6135688779)](https://www.openstreetmap.org/node/6135688779) at 40.583732, -122.393357; name-match, 503 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.583732/-122.393357)

![2 km OSM map of Redding](maps/redding.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 0 m along): about 44 m along the track × 13 m deep, footprint 437 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 16 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 12 buildings, median 8 m (yes, roof); right: 5 buildings, median 14 m (commercial, yes).
- **Road pattern**: 18.2 km of road per km² (dense urban grid); main roads near the station: Tehama Street, Railroad Avenue, Butte Street, Shasta Street, Pine Street.
- **Landmarks**: Lorenz Hotel (building:apartments, 151 m); Lorenz Hotel (building:apartments, 169 m); Hotel Redding Senior Housing (building:apartments, 357 m); Damburger (building:retail, 357 m).
- **Water**: Sacramento River, Anderson Cottonwood Canal, Old Kiddie Pond.
- **Far ring (2–5 km)**: 5.2 % of its buildings are seen from the track (140 of 823 tiles); the far skyline rises above the near one in 36 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Keswick Dam Power Station (305°, 5.5 km), Hummingbird Mine (317°, 5.7 km), KQMS-AM (Redding) (117°, 6.1 km), Quartz Hill (343°, 6.4 km); highest terrain silhouette 2.44° at bearing 252°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,528 (377) |
| Building cover | 10.9 % |
| Height or levels tagged | 1.8 % (median 2 levels, median 6.4 m, max 66 m) |
| Height spread | 0-6 m: 45, 6-12 m: 49, 12-20 m: 3, 20-40 m: 0, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | house 46 %, yes 32.3 %, garage 8.6 %, apartments 4.4 %, commercial 2.5 %, retail 1.4 %, school 1.3 %, shed 1.1 % |
| Materials / colours | – |
| Roads | 228.1 km, 18.2 km/km² (main roads 3.82 km/km²) |
| Rail | rail 4.43 km, rail:siding 4.35 km, rail:spur 1.14 km, disused 0.29 km |
| Land use | unmapped 32.4 %, residential 22.5 %, park 10.6 %, commercial 9 %, water 6.1 %, forest 5.6 %, parking 4.4 % |
| Platforms / canopies / landmarks | 2 / 16 / 164 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 377 | 0.17 | 5.8 % | 22.8 % | 6,471 | 12 |
| B 0.5–2 km massing | 5,151 | 1.20 | 1.5 % | 11.4 % | 66,228 | 16 |
| C 2–5 km tiles (seen tiles only) | 15,918 | 4.77 | 0.2 % | 5.2 % | 5,150 | 8 |
| **Total** | | | | | **77,849** (12.8 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 116.7 km of main road and 21.1 km of main line within 10 km; land use unmapped 63.8 %, forest 9.6 %, residential 7.8 %, water 5.7 %, park 4.7 %.

Far landmarks: Cinemark Movies 14 (worship:?, 3.9 km); Bethel Redding (worship:christian, 4.1 km); tower (tower, 2.4 km); tower (tower, 2.1 km); tower (tower, 2.2 km); water_tower (water_tower, 2.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only redding`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/redding.json](osm/redding.json), [ring B massing](osm/redding.massing.json.gz).
