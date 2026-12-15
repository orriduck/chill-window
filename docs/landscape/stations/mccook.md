# 144 · McCook

USA · region `great-plains` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 92.9° (osm main-line axis within 450 m)

OSM station: [McCook (node/1539006519)](https://www.openstreetmap.org/node/1539006519) at 40.197511, -100.625564; name-match, 548 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.197511/-100.625564)

![2 km OSM map of McCook](maps/mccook.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -2 m along): about 35 m along the track × 17 m deep, footprint 531 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 4 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 7 buildings, median 8 m (yes); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 11 km of road per km² (town streets); main roads near the station: West B Street, South Street, East B Street, Norris Avenue, West 1st Street.
- **Landmarks**: Harvey P. Sutton House (building:house, 600 m); Harvey P. Sutton House (building:house, 603 m); George W Norris Home (building:yes, 702 m); George W Norris Home (building:yes, 706 m).
- **Water**: Republican River.
- **Far ring (2–5 km)**: 36.6 % of its buildings are seen from the track (40 of 102 tiles); the far skyline rises above the near one in 18 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 1.91° at bearing 12°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 994 (93) |
| Building cover | 3 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 44.7 %, house 24.8 %, garage 14.2 %, shed 8.9 %, retail 1.6 %, static_caravan 1.6 %, roof 1.3 %, industrial 0.7 % |
| Materials / colours | – |
| Roads | 137.8 km, 11 km/km² (main roads 2.35 km/km²) |
| Rail | rail:yard 17.2 km, rail 4.04 km, rail:siding 2.58 km, rail:spur 1.56 km, disused:yard 0.06 km |
| Land use | unmapped 51.9 %, residential 30.1 %, commercial 5.2 %, park 4.3 %, farmland 2.2 %, industrial 1.9 %, railway 1.7 % |
| Platforms / canopies / landmarks | 1 / 4 / 45 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 93 | 0.08 | 0 % | 66.7 % | 1,680 | 12 |
| B 0.5–2 km massing | 901 | 0.30 | 0 % | 46.8 % | 10,903 | 14 |
| C 2–5 km tiles (seen tiles only) | 298 | 0.12 | 0 % | 36.6 % | 880 | 8 |
| **Total** | | | | | **13,463** (2.2 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 41.9 km of main road and 20.5 km of main line within 10 km; land use unmapped 95.8 %, farmland 3.3 %, water 0.5 %, residential 0.3 %, forest 0 %.

Far landmarks: KBRL-AM (McCook) (tower, 2.3 km); tower (tower, 2.8 km); tower (tower, 3.2 km); tower (tower, 3.3 km); chimney (chimney, 3.4 km); chimney (chimney, 3.4 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 51.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only mccook`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/mccook.json](osm/mccook.json), [ring B massing](osm/mccook.massing.json.gz).
