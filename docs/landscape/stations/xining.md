# 050 · Xining (西宁站)

China · region `hexi-desert` · tier hub · style `cn-hsr-canopy` · platform right in game · travel bearing 140.5° (osm main-line axis within 450 m)

OSM station: [西宁 (node/307345596)](https://www.openstreetmap.org/node/307345596) at 36.620761, 101.813039; name-match, 284 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/36.620761/101.813039)

![2 km OSM map of Xining](maps/xining.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -16 m along): about 240 m along the track × 258 m deep, footprint 41,080 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 9 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 9.8 km of road per km² (town streets); main roads near the station: 京藏高速, 建国大街, 站东巷, 祁连路, 站西巷.
- **Landmarks**: 西宁东关清真大寺 (worship:muslim, 1626 m); 西宁东关清真大寺 (worship:muslim, 1652 m).
- **Water**: 湟水.
- **Far ring (2–5 km)**: 37.2 % of its buildings are seen from the track (139 of 217 tiles); the far skyline rises above the near one in 72 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Longfeng Cliff (208°, 7.2 km), 凤凰山 (269°, 8.2 km); highest terrain silhouette 16.4° at bearing 38°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 469 (34) |
| Building cover | 4.2 % |
| Height or levels tagged | 0.9 % (median 6 levels, median 19.2 m, max 64 m) |
| Height spread | 0-6 m: 0, 6-12 m: 1, 12-20 m: 2, 20-40 m: 0, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 90.8 %, apartments 3.6 %, residential 3.2 %, mosque 1.1 %, transportation 0.4 %, commercial 0.4 %, train_station 0.2 %, roof 0.2 % |
| Materials / colours | – |
| Roads | 122.8 km, 9.8 km/km² (main roads 4.68 km/km²) |
| Rail | rail 30.04 km, rail:yard 29.69 km, rail:siding 16.43 km, rail:crossover 1.04 km |
| Land use | unmapped 82.9 %, park 5.6 %, railway 4 %, residential 1.9 %, water 1.8 %, civic 1.5 %, construction 0.9 % |
| Platforms / canopies / landmarks | 9 / 0 / 24 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 34 | 0.08 | 2.9 % | 44.1 % | 430 | 12 |
| B 0.5–2 km massing | 435 | 0.45 | 0.7 % | 65.3 % | 5,253 | 12 |
| C 2–5 km tiles (seen tiles only) | 1,144 | 1.27 | 0.1 % | 37.2 % | 4,050 | 8 |
| **Total** | | | | | **9,733** (1.6 % of the 610,000 headroom) | **32** (14.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 381.8 km of main road and 113.1 km of main line within 10 km; land use unmapped 85.2 %, industrial 4 %, residential 3.2 %, park 2.8 %, civic 1.1 %.

Far landmarks: 土楼观 (worship:taoist, 3.3 km); 西宁人民公园 (attraction, 4.7 km); 隆中景苑 (building:residential, 4.0 km); tower (tower, 2.2 km); tower (tower, 2.2 km); tower (tower, 2.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 82.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only xining`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/xining.json](osm/xining.json), [ring B massing](osm/xining.massing.json.gz).
