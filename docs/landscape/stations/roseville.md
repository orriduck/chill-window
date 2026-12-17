# 132 · Roseville

USA · region `california-sierra` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 50.9° (osm main-line axis within 450 m)

OSM station: [Roseville (node/1539006523)](https://www.openstreetmap.org/node/1539006523) at 38.749964, -121.286239; name-match, 326 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/38.749964/-121.286239)

![2 km OSM map of Roseville](maps/roseville.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -5 m along): about 25 m along the track × 15 m deep, footprint 233 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 4 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 15 buildings, median 8 m (yes); right: 1 buildings, median 8 m (utility).
- **Road pattern**: 22 km of road per km² (dense urban grid); main roads near the station: Sutter Avenue, Church Street, Oak Street, Judah Street, Sierra Boulevard.
- **Landmarks**: Magic Circle Theatre (building:yes, 257 m); Magic Circle Theatre (building:yes, 265 m); Tower Theater (building:yes, 303 m); Tower Theater (building:yes, 305 m).
- **Water**: Dry Creek.
- **Far ring (2–5 km)**: 2.3 % of its buildings are seen from the track (137 of 1025 tiles); the far skyline rises above the near one in 5 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks KYRV 93.7;KLIB 1110 (101°, 6.3 km), Bayside Covenant Church (89°, 5.3 km), Blue Oaks Century Theatres (353°, 5.3 km), Rocklin (43°, 6.2 km); highest terrain silhouette 0.71° at bearing 74°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 7,604 (450) |
| Building cover | 15.3 % |
| Height or levels tagged | 1 % (median 2 levels, median 6.4 m, max 6.4 m) |
| Height spread | 0-6 m: 30, 6-12 m: 45, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 91.3 %, house 5.5 %, detached 0.9 %, carport 0.7 %, apartments 0.4 %, school 0.3 %, roof 0.2 %, retail 0.2 % |
| Materials / colours | wood (1) |
| Roads | 276.6 km, 22 km/km² (main roads 3.96 km/km²) |
| Rail | rail:yard 45.4 km, rail 11.2 km, rail:siding 0.34 km, rail:crossover 0.11 km |
| Land use | unmapped 56.9 %, residential 16.6 %, park 8.8 %, railway 6.1 %, commercial 4.8 %, parking 2.3 %, civic 2.1 % |
| Platforms / canopies / landmarks | 1 / 4 / 68 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 450 | 0.13 | 0.2 % | 18.7 % | 6,111 | 12 |
| B 0.5–2 km massing | 7,154 | 1.80 | 1 % | 6.4 % | 99,242 | 16 |
| C 2–5 km tiles (seen tiles only) | 28,465 | 9.27 | 3.2 % | 2.3 % | 4,730 | 8 |
| **Total** | | | | | **110,083** (18 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 251.7 km of main road and 52.7 km of main line within 10 km; land use unmapped 56.5 %, residential 22 %, park 4.9 %, farmland 4.8 %, water 2.9 %.

Far landmarks: Lee Castle (building:castle, 2.2 km); United Artists Olympus Pointe 12 (worship:?, 2.7 km); Maidu Museum (museum, 3.7 km); tower (tower, 3.9 km); tower (tower, 2.3 km); tower (tower, 2.7 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 56.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only roseville`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/roseville.json](osm/roseville.json), [ring B massing](osm/roseville.massing.json.gz).
