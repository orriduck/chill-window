# 057 · Xiangyang East (襄阳东站)

China · region `central-china` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 121.4° (route-bearing (no main rail line within 450 m))

OSM station: not found at 32.06, 112.26; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/32.06/112.26)

![2 km OSM map of Xiangyang East](maps/xiangyang-east.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 12.7 km of road per km² (town streets); main roads near the station: 内环东线辅路, 鹿门大道快速路, 会展北路, 楚山路.
- **Water**: 浩然河.
- **Far ring (2–5 km)**: 11.8 % of its buildings are seen from the track (66 of 247 tiles); the far skyline rises above the near one in 49 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 12 of 26 buildings of 40 m and taller are seen from the track; landmarks building:apartments (355°, 6.5 km), building:apartments (354°, 6.5 km), building:apartments (355°, 6.5 km), building:apartments (355°, 6.5 km); highest terrain silhouette 1.83° at bearing 324°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 477 (0) |
| Building cover | 6.2 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | apartments 41.7 %, industrial 19.7 %, commercial 13 %, yes 12.4 %, house 3.8 %, hospital 3.1 %, school 3.1 %, retail 1.9 % |
| Materials / colours | – |
| Roads | 159 km, 12.7 km/km² (main roads 8.03 km/km²) |
| Rail | – |
| Land use | unmapped 57.8 %, park 10.5 %, industrial 7.9 %, construction 4.3 %, scrub 3.3 %, civic 3.3 %, water 3.2 % |
| Platforms / canopies / landmarks | 0 / 0 / 0 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| B 0.5–2 km massing | 477 | 0.76 | 0 % | 36.1 % | 10,158 | 11 |
| C 2–5 km tiles (seen tiles only) | 1,727 | 2.04 | 0.6 % | 11.8 % | 2,130 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 26 | 0.02 | 100 % | 46.2 % | 120 | 1 |
| **Total** | | | | | **12,408** (2 % of the 610,000 headroom) | **20** (9.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 442.7 km of main road and 177.5 km of main line within 10 km; land use unmapped 49 %, water 10.9 %, residential 10.6 %, park 9.6 %, industrial 6.3 %.

Far landmarks: 民发瑞际酒店 (hotel, 2.6 km); building:commercial (building:commercial, 2.7 km); building:commercial (building:commercial, 2.7 km); building:commercial (building:commercial, 2.6 km); building:commercial (building:commercial, 2.6 km); building:commercial (building:commercial, 2.6 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 57.8 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only xiangyang-east`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/xiangyang-east.json](osm/xiangyang-east.json), [ring B massing](osm/xiangyang-east.massing.json.gz).
