# 061 · Wuhu (芜湖站)

China · region `jiangnan` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 160.5° (osm main-line axis within 450 m)

OSM station: [芜湖 (node/9235207765)](https://www.openstreetmap.org/node/9235207765) at 31.349784, 118.386002; name-match, 380 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/31.349784/118.386002)

![2 km OSM map of Wuhu](maps/wuhu.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 11 m along): about 190 m along the track × 267 m deep, footprint 40,775 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 8 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 9 km of road per km² (town streets); main roads near the station: 汀苑路, 站北路, 站南路.
- **Landmarks**: 广济寺塔 (attraction, 1828 m); 广济寺 (worship:buddhist, 1835 m); 广济寺塔 (attraction, 1851 m); 广济寺 (worship:buddhist, 1924 m).
- **Water**: 汀塘.
- **Far ring (2–5 km)**: 54.8 % of its buildings are seen from the track (88 of 141 tiles); the far skyline rises above the near one in 89 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 9 of 12 buildings of 40 m and taller are seen from the track; landmarks building:apartments (207°, 5.8 km), building:apartments (207°, 5.8 km), building:apartments (208°, 5.8 km), building:apartments (209°, 5.8 km); highest terrain silhouette 2.24° at bearing 236°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 44 (1) |
| Building cover | 0.7 % |
| Height or levels tagged | 2.3 % (median 11 levels, median 35.2 m, max 35.2 m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 1, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 75 %, retail 13.6 %, train_station 6.8 %, dormitory 2.3 %, commercial 2.3 % |
| Materials / colours | – |
| Roads | 113.3 km, 9 km/km² (main roads 6.64 km/km²) |
| Rail | rail 26.48 km, rail:siding 21.06 km, rail:yard 6.22 km, disused 1.59 km, rail:crossover 0.39 km |
| Land use | unmapped 62.6 %, park 14.5 %, residential 6.4 %, forest 6.1 %, water 3.6 %, civic 3 %, commercial 1.7 % |
| Platforms / canopies / landmarks | 8 / 0 / 12 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 1 | 0.04 | 0 % | 100 % | 82 | 12 |
| B 0.5–2 km massing | 43 | 0.04 | 2.3 % | 90.7 % | 463 | 8 |
| C 2–5 km tiles (seen tiles only) | 493 | 0.97 | 2.8 % | 54.8 % | 2,190 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 12 | 0.02 | 100 % | 75 % | 90 | 1 |
| **Total** | | | | | **2,825** (0.5 % of the 610,000 headroom) | **29** (13.2 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 470.6 km of main road and 171.5 km of main line within 10 km; land use unmapped 65.7 %, water 15.1 %, industrial 8.8 %, residential 4.9 %, civic 2.6 %.

Far landmarks: 英驻芜领事署旧址 (building:yes, 3.0 km); 英国驻芜湖领事官邸旧址 (building:yes, 3.3 km); 芜湖圣母院旧址 (building, 3.2 km); 芜湖天主堂 (worship:christian, 3.4 km); 老芜湖海关旧址 (building, 3.5 km); tower (tower, 2.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 62.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only wuhu`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/wuhu.json](osm/wuhu.json), [ring B massing](osm/wuhu.massing.json.gz).
