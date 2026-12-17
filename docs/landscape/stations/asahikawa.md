# 091 · Asahikawa (旭川駅)

Japan · region `hokkaido` · tier regional · style `jp-concourse` · platform left in game · travel bearing 115.2° (osm main-line axis within 450 m)

OSM station: [旭川 (node/264430273)](https://www.openstreetmap.org/node/264430273) at 43.76275, 142.357926; name-match, 348 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.76275/142.357926)

![2 km OSM map of Asahikawa](maps/asahikawa.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 50 m along): about 199 m along the track × 67 m deep, footprint 10,665 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 4 platform features within 800 m (4 tagged covered or sheltered), 7 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 4 buildings, median 5 m (roof, retail); right: 0 buildings, median – m (none).
- **Road pattern**: 20.5 km of road per km² (dense urban grid); main roads near the station: 1条通, 旭川停車場線, 宮下通, 神楽3条通, 永隆橋通.
- **Landmarks**: 旭川 (building:train_station, 53 m); イオンモール旭川駅前 (building:retail, 57 m); イオンモール旭川駅前 (building:retail, 120 m); ツルハビルディング (building:retail, 155 m).
- **Water**: 牛朱別川, 忠別川, 石狩川.
- **Far ring (2–5 km)**: 1.2 % of its buildings are seen from the track (110 of 972 tiles); the far skyline rises above the near one in 60 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks あさひかわラーメン村 (65°, 5.0 km), 末広図書館 (18°, 5.1 km), 北海道旭川養護学校 (354°, 5.4 km), 旭川東郵便局 (111°, 5.8 km); highest terrain silhouette 2.57° at bearing 250°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 16,372 (512) |
| Building cover | 18.1 % |
| Height or levels tagged | 1.6 % (median 4 levels, median 12.8 m, max 54.4 m) |
| Height spread | 0-6 m: 11, 6-12 m: 119, 12-20 m: 66, 20-40 m: 69, 40-80 m: 5, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 98.5 %, house 0.4 %, apartments 0.3 %, retail 0.2 %, commercial 0.2 %, hotel 0.1 %, roof 0.1 %, school 0 % |
| Materials / colours | #FFEAEA (1), #5B2B0B (1), #ABB2B8 (1), #746A55 (1), #42272E (1) |
| Roads | 257.2 km, 20.5 km/km² (main roads 6 km/km²) |
| Rail | rail 12.09 km, rail:siding 3.58 km, rail:yard 0.7 km, rail:crossover 0.24 km, rail:spur 0.05 km |
| Land use | residential 51.7 %, park 14.6 %, unmapped 14.1 %, forest 6.8 %, water 4.9 %, parking 2.8 %, civic 1.9 % |
| Platforms / canopies / landmarks | 4 / 7 / 141 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 512 | 0.14 | 8.8 % | 35.5 % | 7,022 | 12 |
| B 0.5–2 km massing | 15,860 | 2.14 | 1.4 % | 5.4 % | 173,726 | 16 |
| C 2–5 km tiles (seen tiles only) | 89,694 | 9.22 | 0 % | 1.2 % | 4,110 | 8 |
| **Total** | | | | | **184,858** (30.3 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000 m along the track (no surface track at -2000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 222.2 km of main road and 63.8 km of main line within 10 km; land use farmland 33.7 %, forest 33.5 %, unmapped 12.1 %, residential 8.6 %, park 4.1 %.

Far landmarks: 旭川厚生病院 (worship:?, 2.2 km); 旭川東警察署 (worship:?, 2.3 km); 北海道護国神社 (worship:shinto, 2.9 km); 北鎮記念館 (museum, 2.9 km); 川村カ子トアイヌ記念館 (museum, 3.0 km); 旭川市総合体育館 (building:yes, 3.6 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only asahikawa`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/asahikawa.json](osm/asahikawa.json), [ring B massing](osm/asahikawa.massing.json.gz).
