# 066 · Nanjing South (南京南站)

China · region `jiangnan` · tier hub · style `cn-hsr-canopy` · platform right in game · travel bearing 241.5° (osm main-line axis within 450 m)

OSM station: [南京南 (node/2483530943)](https://www.openstreetmap.org/node/2483530943) at 31.970797, 118.793052; name-match, 661 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/31.970797/118.793052)

![2 km OSM map of Nanjing South](maps/nanjing-south.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 10 m along): about 479 m along the track × 455 m deep, footprint 184,464 m², 50 m high, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 30 platform features within 800 m (30 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 1 buildings, median 12 m (train_station).
- **Road pattern**: 13.7 km of road per km² (town streets); main roads near the station: 金阳东街, 江南路, 绿都大道, 玉兰路, 沪蓉高速.
- **Landmarks**:  (building:train_station, 78 m);  (building:train_station, 195 m);  (building:yes, 269 m);  (building:yes, 283 m).
- **Water**: 秦淮新河, 农花河, 花神湖.
- **Far ring (2–5 km)**: 15.4 % of its buildings are seen from the track (298 of 556 tiles); the far skyline rises above the near one in 87 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 391 of 1195 buildings of 40 m and taller are seen from the track; landmarks 中央商场 (351°, 7.8 km), 南京新百 (351°, 8.1 km), 人民大会堂 (357°, 8.4 km), 德基广场 (351°, 8.4 km); highest terrain silhouette 1.68° at bearing 226°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 604 (35) |
| Building cover | 7.4 % |
| Height or levels tagged | 87.1 % (median 3 levels, median 17.9 m, max 160 m) |
| Height spread | 0-6 m: 3, 6-12 m: 162, 12-20 m: 130, 20-40 m: 155, 40-80 m: 49, 80+ m: 27 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 85.1 %, commercial 9.3 %, apartments 3.1 %, train_station 1.2 %, retail 0.5 %, hotel 0.3 %, warehouse 0.2 %, office 0.2 % |
| Materials / colours | – |
| Roads | 172.6 km, 13.7 km/km² (main roads 10.81 km/km²) |
| Rail | rail:siding 35.58 km, subway 32.12 km, rail 30.32 km, construction 4 km, rail:yard 3.71 km |
| Land use | unmapped 54.7 %, residential 17.5 %, commercial 6.5 %, industrial 5.6 %, civic 4.6 %, water 3.6 %, railway 3.2 % |
| Platforms / canopies / landmarks | 30 / 0 / 98 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 35 | 0.27 | 68.6 % | 42.9 % | 692 | 12 |
| B 0.5–2 km massing | 569 | 0.76 | 88.2 % | 60.6 % | 8,432 | 13 |
| C 2–5 km tiles (seen tiles only) | 6,082 | 5.41 | 72.8 % | 15.4 % | 9,290 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 1,195 | 1.49 | 100 % | 32.7 % | 3,910 | 1 |
| **Total** | | | | | **22,324** (3.7 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 684.8 km of main road and 181.8 km of main line within 10 km; land use unmapped 47.2 %, residential 14.2 %, forest 10.4 %, civic 6.3 %, water 5.5 %.

Far landmarks: building:train_station (building:train_station, 2.4 km); building:train_station (building:train_station, 2.9 km); building:train_station (building:train_station, 3.4 km); building:train_station (building:train_station, 3.5 km); 建初寺 (worship:buddhist, 4.5 km); 中华门站 (building:train_station, 4.5 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 0 % of buildings.
- 54.7 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only nanjing-south`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/nanjing-south.json](osm/nanjing-south.json), [ring B massing](osm/nanjing-south.massing.json.gz).
