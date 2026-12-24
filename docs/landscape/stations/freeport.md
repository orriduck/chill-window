# 165 · Freeport

USA · region `maritimes` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 48.1° (stop track under the platform (-290 to 60 m along)

OSM station: [Freeport (node/6997716184)](https://www.openstreetmap.org/node/6997716184) at 43.855127, -70.102229; name-match, 8 m from the route-table point. The stop sits on the nearest open-air track, 6.9 m to the right (way/570582711). Views: [OSM](https://www.openstreetmap.org/#map=16/43.8550823/-70.1021701)

![2 km OSM map of Freeport](maps/freeport.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -2 m along): about 21 m along the track × 9 m deep, footprint 156 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 5 buildings, median 8 m (yes, commercial); right: 14 buildings, median 15 m (apartments, yes).
- **Road pattern**: 6.3 km of road per km² (sparse, rural); main roads near the station: South Street, Bow Street, Main Street, Lower Main Street.
- **Landmarks**:  (building:yes, 344 m);  (building:yes, 357 m); Haraseeket Inn (hotel, 586 m); Haraseeket Inn (hotel, 604 m).
- **Water**: Frost Gully Brook, Mill Stream.
- **Far ring (2–5 km)**: 4.8 % of its buildings are seen from the track (10 of 117 tiles); the far skyline rises above the near one in 22 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Brimstone Hill (60°, 5.0 km), Mitchell Hill (215°, 5.7 km), Wardtown (8°, 6.9 km), Eartha (223°, 7.2 km); highest terrain silhouette 2.18° at bearing 100°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 558 (193) |
| Building cover | 2 % |
| Height or levels tagged | 3.2 % (median 2 levels, median 6.4 m, max 9.6 m) |
| Height spread | 0-6 m: 2, 6-12 m: 16, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (2 % tagged) | gabled 100 % |
| Building types | yes 57.2 %, house 16.7 %, apartments 9.7 %, garage 5.6 %, residential 4.8 %, commercial 1.8 %, school 1.3 %, retail 0.7 % |
| Materials / colours | tan (1) |
| Roads | 79.2 km, 6.3 km/km² (main roads 2.21 km/km²) |
| Rail | rail 4.03 km |
| Land use | unmapped 58.4 %, forest 19.9 %, park 7.7 %, water 3.6 %, residential 2.4 %, commercial 2.2 %, industrial 1.6 % |
| Platforms / canopies / landmarks | 1 / 1 / 41 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 193 | 0.08 | 6.7 % | 25.9 % | 4,416 | 12 |
| B 0.5–2 km massing | 365 | 0.17 | 1.4 % | 31.5 % | 6,089 | 14 |
| C 2–5 km tiles (seen tiles only) | 332 | 0.17 | 1.2 % | 4.8 % | 160 | 8 |
| **Total** | | | | | **10,665** (1.7 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000 m along the track (no surface track at -2000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 66.8 km of main road and 23.1 km of main line within 10 km; land use unmapped 55.1 %, water 29.5 %, forest 8.8 %, park 5.2 %, farmland 0.6 %.

Far landmarks: Hedgehog Mountain (peak, 2.3 km); Winston Hill (peak, 2.9 km); worship:? (worship:?, 3.7 km); Desert of Maine (attraction, 4.3 km); WMSJ Positive 89.3 (worship:?, 4.5 km); water_tower (water_tower, 3.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 2 % of buildings.
- 58.4 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only freeport`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-23T21:21:27Z). Terrain: AWS Terrain Tiles. Data: [osm/freeport.json](osm/freeport.json), [ring B massing](osm/freeport.massing.json.gz).
