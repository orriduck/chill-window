# 143 · Fort Morgan

USA · region `great-plains` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 87.1° (osm main-line axis within 450 m)

OSM station: [Fort Morgan (node/1539006510)](https://www.openstreetmap.org/node/1539006510) at 40.24708, -103.802865; name-match, 406 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.24708/-103.802865)

![2 km OSM map of Fort Morgan](maps/fort-morgan.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 6 m along): about 39 m along the track × 15 m deep, footprint 476 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 12 buildings, median 8 m (yes); right: 11 buildings, median 8 m (yes).
- **Road pattern**: 12.8 km of road per km² (town streets); main roads near the station: South Main Street, Main Street, Gateway Avenue, State Street, West Kiowa Avenue.
- **Landmarks**: Cover 4 (building:yes, 412 m); Cover 4 (building:yes, 414 m).
- **Water**: Upper Platte and Beaver Canal, Fort Morgan Canal.
- **Far ring (2–5 km)**: 31.3 % of its buildings are seen from the track (34 of 49 tiles); the far skyline rises above the near one in 4 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,657 (298) |
| Building cover | 6 % |
| Height or levels tagged | 0.2 % (median 1 levels, median 3.2 m, max 25 m) |
| Height spread | 0-6 m: 4, 6-12 m: 1, 12-20 m: 0, 20-40 m: 1, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 95.6 %, house 3.2 %, retail 0.3 %, garage 0.3 %, school 0.2 %, roof 0.2 %, church 0.1 %, commercial 0 % |
| Materials / colours | – |
| Roads | 160.7 km, 12.8 km/km² (main roads 3.48 km/km²) |
| Rail | rail:spur 8.18 km, rail 4 km, rail:siding 2.15 km, rail:crossover 0.19 km |
| Land use | residential 52 %, unmapped 30.5 %, farmland 8.2 %, civic 2.5 %, industrial 2.4 %, park 1.6 %, cemetery 1.2 % |
| Platforms / canopies / landmarks | 1 / 0 / 15 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 298 | 0.09 | 0 % | 24.5 % | 4,147 | 12 |
| B 0.5–2 km massing | 3,359 | 0.66 | 0.2 % | 8 % | 40,817 | 14 |
| C 2–5 km tiles (seen tiles only) | 211 | 0.12 | 1.9 % | 31.3 % | 730 | 8 |
| **Total** | | | | | **45,694** (7.5 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 59.3 km of main road and 20.1 km of main line within 10 km; land use unmapped 69.7 %, farmland 18.7 %, park 9.2 %, water 1.4 %, forest 0.8 %.

Far landmarks: Rainbow Arch Bridge (yes, 2.5 km); tower (tower, 2.2 km); tower (tower, 2.2 km); tower (tower, 3.6 km); KFTM-AM (Fort Morgan) (tower, 3.9 km); KBRU-FM (Fort Morgan) (tower, 3.9 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only fort-morgan`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/fort-morgan.json](osm/fort-morgan.json), [ring B massing](osm/fort-morgan.massing.json.gz).
