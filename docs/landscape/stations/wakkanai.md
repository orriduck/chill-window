# 090 · Wakkanai (稚内駅)

Japan · region `hokkaido` · tier regional · style `jp-concourse` · platform right in game · travel bearing 182.9° (osm main-line axis within 450 m)

OSM station: [稚内 (node/264455577)](https://www.openstreetmap.org/node/264455577) at 45.416617, 141.677199; name-match, 768 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/45.416617/141.677199)

![2 km OSM map of Wakkanai](maps/wakkanai.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 99 m along): about 96 m along the track × 164 m deep, footprint 3,138 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (1 tagged covered or sheltered), 12 roof or canopy outlines within 600 m (roof shapes: round, skillion). In game the platform is on the right.
- **First row (within 150 m)**: left: 22 buildings, median 8 m (yes, storage_tank); right: 30 buildings, median 8 m (yes, retail).
- **Road pattern**: 5 km of road per km² (sparse, rural); main roads near the station: 抜海港線, 北浜通, 稚内天塩線, 利礼通, 副港通.
- **Landmarks**: THE STAY WAKKANAI (guest_house, 116 m); THE STAY WAKKANAI (guest_house, 124 m); ドーミーイン稚内 (hotel, 273 m); ドーミーイン稚内 (hotel, 278 m).
- **Far ring (2–5 km)**: 0.6 % of its buildings are seen from the track (14 of 253 tiles); the far skyline rises above the near one in 15 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks 宗谷ふれあい公園 (111°, 6.7 km); highest terrain silhouette 8.97° at bearing 254°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,163 (552) |
| Building cover | 4 % |
| Height or levels tagged | 4.7 % (median 3 levels, median 9.6 m, max 38.4 m) |
| Height spread | 0-6 m: 4, 6-12 m: 104, 12-20 m: 33, 20-40 m: 8, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | flat 100 % |
| Building types | yes 96.7 %, apartments 1.1 %, office 0.4 %, roof 0.3 %, ruins 0.3 %, retail 0.2 %, garage 0.2 %, public 0.2 % |
| Materials / colours | concrete (1), stone (1), whitesmoke (1) |
| Roads | 62.7 km, 5 km/km² (main roads 1.99 km/km²) |
| Rail | rail 2.21 km, rail:spur 0.68 km, rail:siding 0.08 km, preserved 0.02 km |
| Land use | unmapped 54.1 %, forest 28.5 %, residential 11.1 %, industrial 2.6 %, park 1.5 %, civic 0.9 %, parking 0.5 % |
| Platforms / canopies / landmarks | 1 / 12 / 71 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 553 | 0.12 | 16.8 % | 9.9 % | 7,105 | 12 |
| B 0.5–2 km massing | 2,610 | 0.38 | 2.1 % | 4.9 % | 28,056 | 10 |
| C 2–5 km tiles (seen tiles only) | 16,080 | 1.40 | 0.2 % | 0.6 % | 530 | 8 |
| **Total** | | | | | **35,691** (5.9 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 55.3 km of main road and 12.7 km of main line within 10 km; land use unmapped 85.1 %, forest 10.5 %, water 2.8 %, farmland 0.9 %, park 0.5 %.

Far landmarks: 稚内灯台 (lighthouse, 4.4 km); 北海道宗谷総合振興局 (building:government, 2.8 km); 稚内信用金庫 (worship:?, 2.2 km); 稚内グランドホテル (hotel, 2.3 km); 稚内市立図書館 (worship:?, 2.6 km); 稚内市みどりスポーツパーク (building:civic, 3.0 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 5 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 54.1 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only wakkanai`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/wakkanai.json](osm/wakkanai.json), [ring B massing](osm/wakkanai.massing.json.gz).
