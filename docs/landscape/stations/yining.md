# 041 · Yining (伊宁站)

China · region `hexi-desert` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 114.3° (osm main-line axis within 450 m)

OSM station: [伊宁 (node/583119960)](https://www.openstreetmap.org/node/583119960) at 43.966415, 81.275265; name-match, 4439 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.966415/81.275265)

![2 km OSM map of Yining](maps/yining.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 1 buildings, median 8 m (yes); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 3.8 km of road per km² (sparse, rural); main roads near the station: 新疆路, 重庆北路.
- **Far ring (2–5 km)**: 44.6 % of its buildings are seen from the track (177 of 223 tiles); the far skyline rises above the near one in 46 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 4 of 5 buildings of 40 m and taller are seen from the track; landmarks 新疆三区革命历史纪念馆 (162°, 5.5 km), building:yes (143°, 7.0 km), building:yes (143°, 7.0 km), building:yes (143°, 7.0 km); highest terrain silhouette 1.65° at bearing 350°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 165 (14) |
| Building cover | 2.2 % |
| Height or levels tagged | 66.1 % (median 1 levels, median 3.2 m, max 28.8 m) |
| Height spread | 0-6 m: 104, 6-12 m: 0, 12-20 m: 4, 20-40 m: 1, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 99.4 %, roof 0.6 % |
| Materials / colours | – |
| Roads | 47.2 km, 3.8 km/km² (main roads 1.91 km/km²) |
| Rail | rail:siding 9.64 km, rail:yard 9.07 km, rail 6.88 km, rail:spur 1.94 km |
| Land use | unmapped 82.9 %, residential 5.6 %, industrial 3.7 %, commercial 3.5 %, railway 1.6 %, water 0.7 %, civic 0.5 % |
| Platforms / canopies / landmarks | 0 / 0 / 2 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 14 | 0.05 | 35.7 % | 57.1 % | 176 | 12 |
| B 0.5–2 km massing | 151 | 0.23 | 68.9 % | 75.5 % | 1,690 | 10 |
| C 2–5 km tiles (seen tiles only) | 1,519 | 1.14 | 95.1 % | 44.6 % | 5,760 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 5 | 0.00 | 100 % | 80 % | 40 | 1 |
| **Total** | | | | | **7,666** (1.3 % of the 610,000 headroom) | **31** (14.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 130.7 km of main road and 23.7 km of main line within 10 km; land use unmapped 80 %, residential 6.9 %, industrial 3.7 %, water 2.6 %, farmland 1.7 %.

Far landmarks: building:yes (building:yes, 4.4 km); building:yes (building:yes, 4.4 km); tower (tower, 2.5 km); tower (tower, 2.6 km); tower (tower, 4.8 km); tower (tower, 5.0 km).

## Gaps in OSM

- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Roof shape tagged on only 0 % of buildings.
- 82.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only yining`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/yining.json](osm/yining.json), [ring B massing](osm/yining.massing.json.gz).
