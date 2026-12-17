# 093 · Abashiri (網走駅)

Japan · region `hokkaido` · tier regional · style `jp-concourse` · platform left in game · travel bearing 77.8° (osm main-line axis within 450 m)

OSM station: [網走 (node/4837965683)](https://www.openstreetmap.org/node/4837965683) at 44.019936, 144.254108; name-match, 329 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.019936/144.254108)

![2 km OSM map of Abashiri](maps/abashiri.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 5 m along): about 67 m along the track × 35 m deep, footprint 1,469 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 5 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 37 buildings, median 8 m (yes, commercial); right: 3 buildings, median 8 m (yes, roof).
- **Road pattern**: 9.2 km of road per km² (town streets); main roads near the station: 国道39号, 網走停車場線, 3・4・7 山下通線, 向陽通.
- **Landmarks**: ドーミーイン網走 (hotel, 788 m); ドーミーイン網走 (hotel, 798 m); オホーツク・文化交流施設　エコーセンター2000 (building:yes, 828 m); オホーツク・文化交流施設　エコーセンター2000 (building:yes, 834 m).
- **Water**: 車止内川, 網走川, 網走港.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 281 tiles); the far skyline rises above the near one in 10 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks NHK網走ラジオ送信所 (194°, 7.3 km), 大観山 (197°, 5.8 km); highest terrain silhouette 14.02° at bearing 162°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,126 (557) |
| Building cover | 7 % |
| Height or levels tagged | 0.4 % (median 4 levels, median 12.8 m, max 32 m) |
| Height spread | 0-6 m: 4, 6-12 m: 7, 12-20 m: 10, 20-40 m: 2, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | flat 100 % |
| Building types | yes 97.7 %, apartments 0.5 %, warehouse 0.5 %, retail 0.2 %, roof 0.2 %, hospital 0.1 %, public 0.1 %, church 0.1 % |
| Materials / colours | – |
| Roads | 115.5 km, 9.2 km/km² (main roads 2.73 km/km²) |
| Rail | rail 4.68 km, rail:yard 1.64 km, rail:siding 1.64 km |
| Land use | unmapped 52.9 %, forest 39.8 %, water 2.8 %, park 1.5 %, civic 1.1 %, parking 0.8 %, railway 0.4 % |
| Platforms / canopies / landmarks | 2 / 5 / 67 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 557 | 0.08 | 0.7 % | 11.5 % | 6,634 | 12 |
| B 0.5–2 km massing | 5,569 | 0.79 | 0.3 % | 3.3 % | 59,593 | 14 |
| C 2–5 km tiles (seen tiles only) | 8,488 | 1.11 | 0.4 % | 0 % | 0 | 8 |
| **Total** | | | | | **66,227** (10.9 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000 m along the track (no surface track at -2000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 79.1 km of main road and 23.7 km of main line within 10 km; land use unmapped 55.9 %, water 20.9 %, forest 19.4 %, farmland 3.1 %, industrial 0.2 %.

Far landmarks: 網走地方気象台 (observatory, 2.0 km); 天都山 (peak, 2.4 km); オホーツク流氷館 (museum, 2.4 km); 北海道立北方民族博物館 (museum, 2.9 km); 博物館 網走監獄 (museum, 3.2 km); ホテル網走湖荘 (hotel, 5.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 52.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only abashiri`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/abashiri.json](osm/abashiri.json), [ring B massing](osm/abashiri.massing.json.gz).
