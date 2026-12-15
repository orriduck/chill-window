# 080 · Fuyu North (扶余北站)

China · region `manchuria` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 25.5° (osm main-line axis within 450 m)

OSM station: [扶余 (node/8436994999)](https://www.openstreetmap.org/node/8436994999) at 44.985062, 126.018433; name-match, 2546 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.985062/126.018433)

![2 km OSM map of Fuyu North](maps/fuyu-north.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 3 buildings, median 8 m (yes).
- **Road pattern**: 6.1 km of road per km² (sparse, rural); main roads near the station: 蔡陶线, 三岔河大街.
- **Far ring (2–5 km)**: 100 % of its buildings are seen from the track (13 of 13 tiles); the far skyline rises above the near one in 8 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 0.51° at bearing 342°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6 (4) |
| Building cover | 0.3 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 66.7 %, industrial 16.7 %, roof 16.7 % |
| Materials / colours | – |
| Roads | 76.7 km, 6.1 km/km² (main roads 2.63 km/km²) |
| Rail | rail 12.19 km, rail:yard 2.14 km, rail:spur 2.05 km, rail:siding 1.93 km |
| Land use | residential 49.1 %, unmapped 36.8 %, industrial 12.9 %, farmland 0.7 %, civic 0.4 %, forest 0.1 %, park 0 % |
| Platforms / canopies / landmarks | 2 / 0 / 1 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 4 | 0.03 | 0 % | 100 % | 103 | 12 |
| B 0.5–2 km massing | 2 | 0.00 | 0 % | 100 % | 20 | 2 |
| C 2–5 km tiles (seen tiles only) | 15 | 0.06 | 13.3 % | 100 % | 150 | 8 |
| **Total** | | | | | **273** (0 % of the 610,000 headroom) | **22** (10 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 134.4 km of main road and 84.6 km of main line within 10 km; land use unmapped 84.8 %, farmland 12.6 %, residential 2.3 %, industrial 0.2 %, forest 0 %.

Far landmarks: tower (tower, 2.7 km); tower (tower, 2.7 km).

## Gaps in OSM

- No station building found (no building=train_station or named station building within 700 m).
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- Only 6 buildings mapped against 77 km of road: buildings are likely under-mapped (check satellite / Overture).

## References

Visual references not collected yet: `npm run refs:stations -- visual --only fuyu-north`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/fuyu-north.json](osm/fuyu-north.json), [ring B massing](osm/fuyu-north.massing.json.gz).
