# 063 · Shanghai Hongqiao (上海虹桥站)

China · region `jiangnan` · tier hub · style `cn-hsr-canopy` · platform left in game · travel bearing 357.4° (osm main-line axis within 450 m)

OSM station: [上海虹桥 (node/4610023440)](https://www.openstreetmap.org/node/4610023440) at 31.195978, 121.3162; name-match, 757 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/31.195978/121.3162), [Google Earth 3D](https://earth.google.com/web/@31.195978,121.3162,8a,1500d,35y,357h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/31.195978/121.3162), [Mapillary](https://www.mapillary.com/app/?lat=31.195978&lng=121.3162&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/31.195978/121.3162)

![2 km OSM map of Shanghai Hongqiao](maps/shanghai-hongqiao.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 6 m along): about 166 m along the track × 424 m deep, footprint 67,466 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 36 platform features within 800 m (16 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 1 buildings, median 5 m (roof); right: 0 buildings, median – m (none).
- **Road pattern**: 17.1 km of road per km² (town streets); main roads near the station: 申昆路, 2号航站楼出发, 申贵路, 申虹路, 申兰路.
- **Landmarks**: 国家会展中心 (building:yes, 1703 m); 国家会展中心 (building:yes, 1833 m).
- **Water**: 徐泾江, 小涞港, 北横泾.
- **Far ring (2–5 km)**: 38 % of its buildings are seen from the track (213 of 318 tiles); the far skyline rises above the near one in 80 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 150 of 261 buildings of 40 m and taller are seen from the track; landmarks 延安西路 (80°, 9.3 km), 闵行博物馆 (135°, 5.2 km), Hilton Shanghai Hongqiao (96°, 7.0 km), 徐泾北城 (255°, 7.7 km); highest terrain silhouette 1.11° at bearing 194°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 430 (7) |
| Building cover | 12.5 % |
| Height or levels tagged | 0.9 % (median 10 levels, median 32 m, max 35.2 m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 4, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 32.6 %, commercial 24.2 %, residential 18.8 %, apartments 13.7 %, house 3 %, office 2.6 %, retail 1.4 %, roof 0.9 % |
| Materials / colours | – |
| Roads | 214.5 km, 17.1 km/km² (main roads 11.44 km/km²) |
| Rail | rail:siding 39.36 km, rail 35.74 km, subway 19.15 km, rail:spur 6.02 km, rail:yard 5.57 km |
| Land use | unmapped 55.8 %, commercial 16.7 %, park 10.2 %, residential 6.5 %, railway 3.8 %, water 2.9 %, parking 2.7 % |
| Platforms / canopies / landmarks | 36 / 2 / 27 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 7 | 0.23 | 0 % | 100 % | 223 | 12 |
| B 0.5–2 km massing | 423 | 1.49 | 0.9 % | 40.4 % | 6,891 | 13 |
| C 2–5 km tiles (seen tiles only) | 1,758 | 2.41 | 1.7 % | 38 % | 5,990 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 261 | 0.21 | 100 % | 57.5 % | 1,500 | 1 |
| **Total** | | | | | **14,604** (2.4 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 733.7 km of main road and 236.9 km of main line within 10 km; land use unmapped 50.6 %, residential 22.7 %, water 6.3 %, industrial 4.7 %, commercial 4.5 %.

Far landmarks: 蟠祥路・国家会计学院 (building:transportation, 3.7 km); 上海动物园 (zoo, 3.9 km); 鸿桥新商汇 (building:commercial, 4.7 km); tower (tower, 2.4 km); tower (tower, 4.5 km); tower (tower, 4.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 55.8 % of the circle has no land-use polygon.

## References

Collected 2026-12-15. Sources: wikidata ok, commons ok (30), panoramax empty (0), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (4), manual ok (0). Links only; nothing is copied into the repo.

Wikidata [Q1088925](https://www.wikidata.org/wiki/Q1088925), [Wikipedia](https://en.wikipedia.org/wiki/Shanghai_Hongqiao_railway_station), opened 2010.

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [Shanghai Hongqiao Railway Station north side.JPG](https://commons.wikimedia.org/wiki/File:Shanghai_Hongqiao_Railway_Station_north_side.JPG) | CC BY-SA 3.0 | bergmann | 2010-09-04 | – |
| exterior | [Huhang Highspeed Railway Tickets.JPG](https://commons.wikimedia.org/wiki/File:Huhang_Highspeed_Railway_Tickets.JPG) | CC BY-SA 3.0 | Heights | – | – |
| exterior | [Hongqiao Station.JPG](https://commons.wikimedia.org/wiki/File:Hongqiao_Station.JPG) | CC BY-SA 3.0 | Jucember | 2011-04-05 | – |
| exterior | [Shanghai Hongqiao Railway Station 01 2015-09.JPG](https://commons.wikimedia.org/wiki/File:Shanghai_Hongqiao_Railway_Station_01_2015-09.JPG) | CC BY-SA 4.0 | 猫猫的日记本 | 2015-09-20 | – |
| exterior | [Shanghai Hongqiao Railway Station 20150512 125117.jpg](https://commons.wikimedia.org/wiki/File:Shanghai_Hongqiao_Railway_Station_20150512_125117.jpg) | CC BY-SA 4.0 | Qa003qa003 | 2015-05-12 | – |
| exterior | [201805 Shanghai Hongqiao West Bus Stop.jpg](https://commons.wikimedia.org/wiki/File:201805_Shanghai_Hongqiao_West_Bus_Stop.jpg) | CC BY-SA 4.0 | MNXANL | 2018-05-19 | – |
| platform | [2010-07-22 Shanghai Hongqiao Railway Station platform.jpg](https://commons.wikimedia.org/wiki/File:2010-07-22_Shanghai_Hongqiao_Railway_Station_platform.jpg) | CC BY-SA 3.0 | Patrick Nagel | 2010-07-22 | 1 m |
| platform | [Platform of Shanghai-Hongqiao Station 4.jpg](https://commons.wikimedia.org/wiki/File:Platform_of_Shanghai-Hongqiao_Station_4.jpg) | CC BY-SA 4.0 | そらみみ | 2018-09-24 | 194 m |
| platform | [20160204上海虹桥站站台全景图.JPG](https://commons.wikimedia.org/wiki/File:20160204%E4%B8%8A%E6%B5%B7%E8%99%B9%E6%A1%A5%E7%AB%99%E7%AB%99%E5%8F%B0%E5%85%A8%E6%99%AF%E5%9B%BE.JPG) | CC BY-SA 4.0 | MasaneMiyaPA | 2016-02-04 | 195 m |
| platform | [Platform of Shanghai-Hongqiao Station 3.JPG](https://commons.wikimedia.org/wiki/File:Platform_of_Shanghai-Hongqiao_Station_3.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 346 m |
| platform | [Platform of Shanghai-Hongqiao Station.JPG](https://commons.wikimedia.org/wiki/File:Platform_of_Shanghai-Hongqiao_Station.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 399 m |
| platform | [Platforms of Shanghai-Hongqiao Station.JPG](https://commons.wikimedia.org/wiki/File:Platforms_of_Shanghai-Hongqiao_Station.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 456 m |
| interior | [2010-07-22 Shanghai Hongqiao Railway Station waiting hall.jpg](https://commons.wikimedia.org/wiki/File:2010-07-22_Shanghai_Hongqiao_Railway_Station_waiting_hall.jpg) | CC BY-SA 3.0 | Patrick Nagel | 2010-07-22 | 1 m |
| interior | [201604 Waiting Room of SHQ.JPG](https://commons.wikimedia.org/wiki/File:201604_Waiting_Room_of_SHQ.JPG) | CC BY-SA 4.0 | MNXANL | 2016-04-07 | – |
| interior | [201705 Panorama of Waiting Room of Shanghai Hongqiao Station.jpg](https://commons.wikimedia.org/wiki/File:201705_Panorama_of_Waiting_Room_of_Shanghai_Hongqiao_Station.jpg) | CC BY-SA 4.0 | MNXANL | 2017-05-16 | – |
| interior | [201706 New Business Lounge at SHQ under construction.jpg](https://commons.wikimedia.org/wiki/File:201706_New_Business_Lounge_at_SHQ_under_construction.jpg) | CC BY-SA 4.0 | MNXANL | 2017-06-28 | – |
| interior | [Business class lounge at SHQ (20180102081633).jpg](https://commons.wikimedia.org/wiki/File:Business_class_lounge_at_SHQ_(20180102081633).jpg) | CC BY-SA 4.0 | N509FZ | 2018-01-02 | – |
| interior | [201805 SK Beijing-Shanghai HSR Crew Office.jpg](https://commons.wikimedia.org/wiki/File:201805_SK_Beijing-Shanghai_HSR_Crew_Office.jpg) | CC BY-SA 4.0 | MNXANL | 2018-05-19 | – |
| street | [异地售票手续费收据-5元.jpg](https://commons.wikimedia.org/wiki/File:%E5%BC%82%E5%9C%B0%E5%94%AE%E7%A5%A8%E6%89%8B%E7%BB%AD%E8%B4%B9%E6%94%B6%E6%8D%AE-5%E5%85%83.jpg) | CC BY-SA 3.0 | Liangent | 2012-01-05 | – |
| street | [Hongqiao Hub Line 9.jpg](https://commons.wikimedia.org/wiki/File:Hongqiao_Hub_Line_9.jpg) | CC BY-SA 4.0 | Njxl neu | 2018-05-19 | – |
| street | [Minhang-Hongqiao Bus Line 2 at Honhqiao West Transport Hub in Shanghai, China 20251122.jpg](https://commons.wikimedia.org/wiki/File:Minhang-Hongqiao_Bus_Line_2_at_Honhqiao_West_Transport_Hub_in_Shanghai,_China_20251122.jpg) | CC BY 4.0 | 4084470 0.smil | 2025-11-22 | – |
| street | [沪F D9912 at Hongqiao Coach Center in Shanghai, China 20251122.jpg](https://commons.wikimedia.org/wiki/File:%E6%B2%AAF_D9912_at_Hongqiao_Coach_Center_in_Shanghai,_China_20251122.jpg) | CC BY 4.0 | 4084470 0.smil | 2025-11-22 | – |
| street | [Hongqiao Hub Bus Route 1 at West Hongqiao Traffic Hub in Shanghai, China 20260829.jpg](https://commons.wikimedia.org/wiki/File:Hongqiao_Hub_Bus_Route_1_at_West_Hongqiao_Traffic_Hub_in_Shanghai,_China_20260829.jpg) | CC BY 4.0 | 4084470 0.smil | 2026-08-29 | – |
| street | [Hongqiao Hub Bus Route 10 (Section) at West Hongqiao Traffic Hub in Shanghai, China 20260829.jpg](https://commons.wikimedia.org/wiki/File:Hongqiao_Hub_Bus_Route_10_(Section)_at_West_Hongqiao_Traffic_Hub_in_Shanghai,_China_20260829.jpg) | CC BY 4.0 | 4084470 0.smil | 2026-08-29 | – |
| area | [Minhang, Shanghai, China - panoramio (26).jpg](https://commons.wikimedia.org/wiki/File:Minhang,_Shanghai,_China_-_panoramio_(26).jpg) | CC BY 3.0 | 罗布泊 | Taken on 2 | 248 m |
| area | [Minhang, Shanghai, China - panoramio (23).jpg](https://commons.wikimedia.org/wiki/File:Minhang,_Shanghai,_China_-_panoramio_(23).jpg) | CC BY 3.0 | 罗布泊 | Taken on 2 | 441 m |
| area | [Minhang, Shanghai, China - panoramio (22).jpg](https://commons.wikimedia.org/wiki/File:Minhang,_Shanghai,_China_-_panoramio_(22).jpg) | CC BY 3.0 | 罗布泊 | Taken on 2 | 523 m |
| rolling-stock | [G1 - Beijing South-Shanghai Hongqiao.jpg](https://commons.wikimedia.org/wiki/File:G1_-_Beijing_South-Shanghai_Hongqiao.jpg) | CC BY-SA 3.0 | Yaohua2000 | 2011-06-24 | – |
| rolling-stock | [CRH380B-6439L@SHQ (20130205104915).JPG](https://commons.wikimedia.org/wiki/File:CRH380B-6439L@SHQ_(20130205104915).JPG) | CC BY-SA 4.0 | N509FZ | 2013-02-05 | 47 m |
| rolling-stock | [201812 CRH380D-1562 as G7131 enters into Shanghai Hongqiao Station.jpg](https://commons.wikimedia.org/wiki/File:201812_CRH380D-1562_as_G7131_enters_into_Shanghai_Hongqiao_Station.jpg) | CC BY-SA 4.0 | MNXANL | 2018-12-27 | 51 m |

### Street level

_No open street-level imagery found near the station._

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| walking | [Shanghai Suzhou High Speed Rail Tour 4K｜Train Carriage｜Business Class｜Shanghai Station｜Suzhou Indust](https://www.youtube.com/watch?v=SgVukc1wiTc) | [0:00](https://www.youtube.com/watch?v=SgVukc1wiTc&t=0s) chapter: Shanghai Station \| Subway Station \| South Square \| Huanlong Shopping Mall \| Street Shops \| Moling Road; [11:25](https://www.youtube.com/watch?v=SgVukc1wiTc&t=685s) chapter: Shanghai Station \| Waiting Room \| Platform \| KFC Restaurant \| FamilyMart; [27:07](https://www.youtube.com/watch?v=SgVukc1wiTc&t=1627s) chapter: View from Train Window \| Train No. G7052 \| Shanghai - Anting - Kunshan - Yangcheng Lake - Suzhou Industrial Park | 56:14 | YouTube standard licence (link only) | 1y ago |
| walking | [Shanghai to Suzhou｜High Speed Rail 4K｜Station walk｜Sleeper train｜Window Scenery｜Metro](https://www.youtube.com/watch?v=WWMucytop8c) | [0:00](https://www.youtube.com/watch?v=WWMucytop8c&t=0s) chapter: Shanghai Station｜Subway Station｜South Square｜Waiting Room｜Shops｜Food Store｜Platform; [21:20](https://www.youtube.com/watch?v=WWMucytop8c&t=1280s) chapter: Train No. D122｜D123｜ Shanghai Station - Xi'an Station; [37:46](https://www.youtube.com/watch?v=WWMucytop8c&t=2266s) chapter: Take the Metro｜Suzhou Back to Shanghai｜Suzhou Metro Line 3 | 49:30 | YouTube standard licence (link only) | 1y ago |
| drone | [Aerial View before landing @ Shanghai Hongqiao AirPort](https://www.youtube.com/watch?v=IuNRRtu3M_o) | [0:00](https://www.youtube.com/watch?v=IuNRRtu3M_o&t=0s) whole video (no chapter names the station) | 7:32 | YouTube standard licence (link only) | 1y ago |
| drone | [Aerial View of Shanghai Downtown before Landing at HongQiao Airport ](https://www.youtube.com/watch?v=3X5g1cxbiOk) | [0:00](https://www.youtube.com/watch?v=3X5g1cxbiOk&t=0s) whole video (no chapter names the station) | 13:51 | YouTube standard licence (link only) | 1y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Apartment buildings in central Shanghai](https://sketchfab.com/3d-models/none-6c4c241123dc49b6b072a936d3b50cf6) | CC Attribution | 2019-03-25 | reference only unless the licence is CC |
| Sketchfab model | [Shanghai Hongqiao International Airport(ZSSS)](https://sketchfab.com/3d-models/none-f05ada1e0bb64357b4bd38d6212f2c15) | Standard (view only; no licence label) | 2021-09-02 | reference only unless the licence is CC |
| Sketchfab model | [Vintage Shanghai Fire Station Traffic Signals](https://sketchfab.com/3d-models/none-ab77fca164fc46eb9ff17bec861724d5) | CC Attribution | 2022-05-12 | reference only unless the licence is CC |
| Sketchfab model | [Old railway station in shanghai](https://sketchfab.com/3d-models/none-d6921e78d1544e2ba80f0ee7fda53b7d) | Standard (view only; no licence label) | 2022-12-26 | reference only unless the licence is CC |
| Sketchfab model | [Fengjing Station](https://sketchfab.com/3d-models/none-28d43c2c26af41eb9cbab050d6f9ba1b) | Standard (view only; no licence label) | 2025-05-09 | reference only unless the licence is CC |
| Sketchfab model | [Power Station of Art in Shanghai](https://sketchfab.com/3d-models/none-3b667cacb5b84b0ca9e1d6d2231d7b21) | Standard (view only; no licence label) | 2016-05-16 | reference only unless the licence is CC |
| Sketchfab model | [subway metro](https://sketchfab.com/3d-models/none-ea5a1d17f0314ea5a14c0e5808b30d41) | Standard | 2022-06-23 | reference only unless the licence is CC |
| Sketchfab model | [Futuristic Sci-fi Metro Station Modular Unit](https://sketchfab.com/3d-models/none-a3111cf5960b47b28e308db9e6e43325) | Standard (view only; no licence label) | 2023-07-01 | reference only unless the licence is CC |
| Sketchfab model | [Xiaonanmen Alarm Bell Tower](https://sketchfab.com/3d-models/none-d8d015a590a4418eb5dc4c1404c33c81) | Standard (view only; no licence label) | 2024-06-26 | reference only unless the licence is CC |
| Sketchfab model | [City- Shanghai-Sandboxie](https://sketchfab.com/3d-models/none-3eab4438b9b34ceeaa35367429732970) | CC Attribution | 2017-08-17 | reference only unless the licence is CC |


Splat search (2026-12-15): web search for public Gaussian splats or NeRFs of this station and its 10 km surroundings found none; only professional laser-scan projects, which are not open. Recheck Polycam, Luma and Sketchfab by hand before the art pass.

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/shanghai-hongqiao.json](osm/shanghai-hongqiao.json), [ring B massing](osm/shanghai-hongqiao.massing.json.gz).
