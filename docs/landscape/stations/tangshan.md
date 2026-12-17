# 074 · Tangshan (唐山站)

China · region `north-china-plain` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 1.3° (osm main-line axis within 450 m)

OSM station: [唐山 (node/7783472725)](https://www.openstreetmap.org/node/7783472725) at 39.624239, 118.111698; name-match, 957 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.624239/118.111698)

![2 km OSM map of Tangshan](maps/tangshan.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 1 m along): about 172 m along the track × 276 m deep, footprint 40,183 m², 38 m high, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 14 platform features within 800 m (0 tagged covered or sheltered), 29 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 1 buildings, median 5 m (roof); right: 2 buildings, median 5 m (roof).
- **Road pattern**: 17.1 km of road per km² (town streets); main roads near the station: 竹安南路, 广场南路, 新华西道, 站前南路, 西山道.
- **Water**: 青龙河, 环城水系, 月池.
- **Far ring (2–5 km)**: 11.1 % of its buildings are seen from the track (185 of 498 tiles); the far skyline rises above the near one in 61 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 25 of 73 buildings of 40 m and taller are seen from the track; landmarks 唐山抗震纪念碑 (91°, 5.5 km), 唐山博物馆 (84°, 6.3 km), 唐山机车车辆厂原铸钢车间遗址 (119°, 6.4 km), 河钢集团供应链管理有限公司 (73°, 6.5 km); highest terrain silhouette 0.53° at bearing 74°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,660 (150) |
| Building cover | 9.8 % |
| Height or levels tagged | 8.7 % (median 6 levels, median 19.2 m, max 148 m) |
| Height spread | 0-6 m: 3, 6-12 m: 18, 12-20 m: 62, 20-40 m: 15, 40-80 m: 21, 80+ m: 26 |
| Roof shapes (0 % tagged) | – |
| Building types | residential 23.8 %, apartments 22.3 %, commercial 16.1 %, retail 12.1 %, yes 11.4 %, school 4.5 %, roof 2.7 %, college 1.9 % |
| Materials / colours | – |
| Roads | 214.6 km, 17.1 km/km² (main roads 6.52 km/km²) |
| Rail | rail 22.57 km, rail:siding 13.04 km, rail:yard 3.32 km, rail:crossover 1.11 km, construction 0.34 km |
| Land use | unmapped 37.3 %, residential 26.4 %, commercial 7.5 %, construction 7.3 %, park 7.2 %, railway 3.5 %, farmland 2.9 % |
| Platforms / canopies / landmarks | 14 / 29 / 85 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 150 | 0.16 | 3.3 % | 70 % | 2,004 | 12 |
| B 0.5–2 km massing | 1,510 | 1.13 | 9.3 % | 27.9 % | 22,285 | 13 |
| C 2–5 km tiles (seen tiles only) | 4,506 | 4.02 | 14.8 % | 11.1 % | 6,160 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 73 | 0.08 | 100 % | 34.2 % | 250 | 1 |
| **Total** | | | | | **30,699** (5 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 544.4 km of main road and 205.6 km of main line within 10 km; land use unmapped 39.3 %, residential 20.7 %, farmland 13.3 %, park 6.7 %, construction 4.2 %.

Far landmarks: 唐山金融中心A座 (building:yes, 3.9 km); 唐山金融中心B座 (building:yes, 4.0 km); 新华贸写字楼 (building:commercial, 4.4 km); 111号楼 (building:apartments, 2.6 km); 101号楼 (building:apartments, 2.7 km); 105号楼 (building:apartments, 2.7 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 9 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only tangshan`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/tangshan.json](osm/tangshan.json), [ring B massing](osm/tangshan.massing.json.gz).
