# 073 · Beijing South (北京南站)

China · region `north-china-plain` · tier hub · style `cn-hsr-canopy` · platform left in game · travel bearing 47.8° (osm main-line axis within 450 m)

OSM station: [北京南 (node/539260172)](https://www.openstreetmap.org/node/539260172) at 39.863483, 116.372399; name-match, 973 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.863483/116.372399)

![2 km OSM map of Beijing South](maps/beijing-south.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 34 m along): about 490 m along the track × 350 m deep, footprint 133,255 m², height not in OSM, roof shape not in OSM (take it from photos), roof colour #9ba7aa.
- **Platforms and canopies**: 17 platform features within 800 m (17 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 16.1 km of road per km² (town streets); main roads near the station: 马家堡西路, 开阳路, 永外车站路, 南站幸福路, 北京南站路.
- **Landmarks**: 北京古代建筑博物馆 (museum, 1708 m); 燕墩 (memorial, 1782 m); 燕墩 (memorial, 1789 m); 先农坛体育场 (building:stadium, 1793 m).
- **Water**: 凉水河, 马草河, 南护城河.
- **Far ring (2–5 km)**: 2 % of its buildings are seen from the track (89 of 839 tiles); the far skyline rises above the near one in 31 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 52 of 193 buildings of 40 m and taller are seen from the track; landmarks 中国尊 (54°, 9.2 km), 中央电视塔 (315°, 8.7 km), 中国国际贸易中心三期A座 (52°, 8.6 km), 中央电视台总部大楼 (53°, 9.2 km); highest terrain silhouette 1.13° at bearing 114°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,609 (48) |
| Building cover | 13.9 % |
| Height or levels tagged | 45.4 % (median 5 levels, median 16 m, max 89.6 m) |
| Height spread | 0-6 m: 51, 6-12 m: 181, 12-20 m: 312, 20-40 m: 170, 40-80 m: 13, 80+ m: 3 |
| Roof shapes (0.1 % tagged) | gabled 100 % |
| Building types | yes 65.8 %, apartments 27.5 %, school 2.1 %, residential 1.2 %, commercial 0.6 %, dormitory 0.6 %, university 0.4 %, retail 0.4 % |
| Materials / colours | – |
| Roads | 201.9 km, 16.1 km/km² (main roads 8.44 km/km²) |
| Rail | subway 27.45 km, rail 26.54 km, rail:siding 19.52 km, rail:crossover 2.86 km, rail:yard 1.53 km |
| Land use | unmapped 52.1 %, residential 24 %, park 7.5 %, construction 3.9 %, civic 3.8 %, water 3.5 %, railway 2.2 % |
| Platforms / canopies / landmarks | 17 / 0 / 57 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 48 | 0.18 | 75 % | 95.8 % | 936 | 12 |
| B 0.5–2 km massing | 1,561 | 1.57 | 44.5 % | 25.8 % | 25,372 | 16 |
| C 2–5 km tiles (seen tiles only) | 8,048 | 7.15 | 44.5 % | 2 % | 2,700 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 193 | 0.37 | 100 % | 26.9 % | 520 | 1 |
| **Total** | | | | | **29,528** (4.8 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 667 km of main road and 285.2 km of main line within 10 km; land use unmapped 47.2 %, residential 15.5 %, park 8.2 %, civic 7.4 %, commercial 6.3 %.

Far landmarks: 丽泽SOHO (building:yes, 4.1 km); 中央广播电视总台复兴门办公区 (building:yes, 4.9 km); 天宁寺塔 (tower, 4.4 km); 国家大剧院 (attraction, 4.5 km); 人民英雄纪念碑 (obelisk, 4.7 km); 民族饭店 (building:hotel, 4.9 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 0 % of buildings.
- 52.1 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only beijing-south`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/beijing-south.json](osm/beijing-south.json), [ring B massing](osm/beijing-south.massing.json.gz).
