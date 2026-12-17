# 064 · Suzhou North (苏州北站)

China · region `jiangnan` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 302° (osm main-line axis within 450 m)

OSM station: [苏州北 (node/2716410468)](https://www.openstreetmap.org/node/2716410468) at 31.42372, 120.638926; name-match, 426 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/31.42372/120.638926), [Google Earth 3D](https://earth.google.com/web/@31.42372,120.638926,7a,1500d,35y,302h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/31.42372/120.638926), [Mapillary](https://www.mapillary.com/app/?lat=31.42372&lng=120.638926&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/31.42372/120.638926)

![2 km OSM map of Suzhou North](maps/suzhou-north.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -3 m along): about 402 m along the track × 131 m deep, footprint 30,918 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 8.7 km of road per km² (town streets); main roads near the station: 南天成路, 相融路, 城通路, 青龙港路, 北天成路.
- **Water**: 环秀湖, 阳澄西湖, 塘大湖.
- **Far ring (2–5 km)**: 80.6 % of its buildings are seen from the track (11 of 14 tiles); the far skyline rises above the near one in 14 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 1.37° at bearing 224°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 7 (3) |
| Building cover | 1.1 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 42.9 %, train_station 14.3 %, transportation 14.3 %, hotel 14.3 %, commercial 14.3 % |
| Materials / colours | – |
| Roads | 109 km, 8.7 km/km² (main roads 6.72 km/km²) |
| Rail | construction 16.49 km, subway 11.29 km, rail 8 km, rail:siding 5.77 km, subway:yard 4.35 km |
| Land use | unmapped 60.7 %, water 8.8 %, residential 8.2 %, commercial 6.4 %, construction 5.2 %, industrial 4.7 %, park 2.5 % |
| Platforms / canopies / landmarks | 2 / 0 / 2 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 3 | 0.04 | 0 % | 100 % | 102 | 12 |
| B 0.5–2 km massing | 4 | 0.09 | 0 % | 100 % | 97 | 3 |
| C 2–5 km tiles (seen tiles only) | 36 | 0.07 | 0 % | 80.6 % | 240 | 8 |
| **Total** | | | | | **439** (0.1 % of the 610,000 headroom) | **23** (10.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 532.9 km of main road and 58.8 km of main line within 10 km; land use unmapped 57.4 %, water 23.6 %, residential 9.6 %, industrial 3.8 %, park 2.8 %.


## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 60.7 % of the circle has no land-use polygon.
- Only 7 buildings mapped against 109 km of road: buildings are likely under-mapped (check satellite / Overture).

## References

Collected 2026-12-15. Sources: wikidata no-wikidata-tag, commons ok (34), panoramax empty (0), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (4), manual ok (0). Links only; nothing is copied into the repo.


### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [Suzhou North Station 20150822.JPG](https://commons.wikimedia.org/wiki/File:Suzhou_North_Station_20150822.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 54 m |
| exterior | [Suzhou North Station 20150822-2.JPG](https://commons.wikimedia.org/wiki/File:Suzhou_North_Station_20150822-2.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 60 m |
| exterior | [Train bounding for Changchun Station leaving Suzhou North Station 2.JPG](https://commons.wikimedia.org/wiki/File:Train_bounding_for_Changchun_Station_leaving_Suzhou_North_Station_2.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 69 m |
| exterior | [Train bounding for Changchun Station leaving Suzhou North Station.JPG](https://commons.wikimedia.org/wiki/File:Train_bounding_for_Changchun_Station_leaving_Suzhou_North_Station.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 73 m |
| exterior | [View in front of Suzhou North Station.JPG](https://commons.wikimedia.org/wiki/File:View_in_front_of_Suzhou_North_Station.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 106 m |
| exterior | [Electronic signage of Suzhou North Railway Station (Suzhou Metro Line 2).JPG](https://commons.wikimedia.org/wiki/File:Electronic_signage_of_Suzhou_North_Railway_Station_(Suzhou_Metro_Line_2).JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 213 m |
| platform | [Platform of Suzhou North Station 6.jpg](https://commons.wikimedia.org/wiki/File:Platform_of_Suzhou_North_Station_6.jpg) | CC BY-SA 4.0 | そらみみ | 2018-09-24 | 46 m |
| platform | [Platform of Suzhou North Station.JPG](https://commons.wikimedia.org/wiki/File:Platform_of_Suzhou_North_Station.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 128 m |
| platform | [Platform of Suzhou North Station 3.JPG](https://commons.wikimedia.org/wiki/File:Platform_of_Suzhou_North_Station_3.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 141 m |
| platform | [Platform of Suzhou North Station 4.JPG](https://commons.wikimedia.org/wiki/File:Platform_of_Suzhou_North_Station_4.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 178 m |
| platform | [Platform of Suzhou North Station 2.JPG](https://commons.wikimedia.org/wiki/File:Platform_of_Suzhou_North_Station_2.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 182 m |
| platform | [Platform of Suzhou North Station 5.jpg](https://commons.wikimedia.org/wiki/File:Platform_of_Suzhou_North_Station_5.jpg) | CC BY-SA 4.0 | そらみみ | 2018-09-24 | – |
| interior | [Suzhou Rail Transit special carriage.jpg](https://commons.wikimedia.org/wiki/File:Suzhou_Rail_Transit_special_carriage.jpg) | CC BY-SA 4.0 | E8xE8 | 2015-06-07 | 149 m |
| interior | [Inside of train of Line 2, Suzhou Metro.JPG](https://commons.wikimedia.org/wiki/File:Inside_of_train_of_Line_2,_Suzhou_Metro.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 225 m |
| interior | [Concourse of Suzhou North Railway Station-20211010.jpg](https://commons.wikimedia.org/wiki/File:Concourse_of_Suzhou_North_Railway_Station-20211010.jpg) | CC BY-SA 4.0 | Shwangtianyuan | 2021-10-10 | – |
| interior | [South waiting room at Suzhou North Railway Station-20211010.jpg](https://commons.wikimedia.org/wiki/File:South_waiting_room_at_Suzhou_North_Railway_Station-20211010.jpg) | CC BY-SA 4.0 | Shwangtianyuan | 2021-10-10 | – |
| interior | [Daoxiangcun shop near waiting room at Suzhou North Railway Station-20211010.jpg](https://commons.wikimedia.org/wiki/File:Daoxiangcun_shop_near_waiting_room_at_Suzhou_North_Railway_Station-20211010.jpg) | CC BY-SA 4.0 | Shwangtianyuan | 2021-10-10 | – |
| interior | [Concourse of Suzhoubei Railway Station of Rail Transit Line 2 20250308.jpg](https://commons.wikimedia.org/wiki/File:Concourse_of_Suzhoubei_Railway_Station_of_Rail_Transit_Line_2_20250308.jpg) | CC BY 4.0 | 4084470 0.smil | 2025-03-08 | – |
| street | [Self-service ticket office at South Square of Suzhou North Railway Station.jpg](https://commons.wikimedia.org/wiki/File:Self-service_ticket_office_at_South_Square_of_Suzhou_North_Railway_Station.jpg) | CC BY-SA 4.0 | Shwangtianyuan | 2021-10-10 | – |
| street | [Happy Station, Jidong and self ticket service at North Square of Suzhou North Railway Station.jpg](https://commons.wikimedia.org/wiki/File:Happy_Station,_Jidong_and_self_ticket_service_at_North_Square_of_Suzhou_North_Railway_Station.jpg) | CC BY-SA 4.0 | Shwangtianyuan | 2021-10-10 | – |
| street | [Suzhoubei Railway Station Shopping Street 20250308.jpg](https://commons.wikimedia.org/wiki/File:Suzhoubei_Railway_Station_Shopping_Street_20250308.jpg) | CC BY 4.0 | 4084470 0.smil | 2025-03-08 | – |
| street | [20230328 Costa Coffee at Tiancheng Times Business Plaza.jpg](https://commons.wikimedia.org/wiki/File:20230328_Costa_Coffee_at_Tiancheng_Times_Business_Plaza.jpg) | CC BY-SA 4.0 | Windmemories | 2023-03-28 | – |
| street | [20230328 Lawson at Tiancheng Times Business Plaza.jpg](https://commons.wikimedia.org/wiki/File:20230328_Lawson_at_Tiancheng_Times_Business_Plaza.jpg) | CC BY-SA 4.0 | Windmemories | 2023-03-28 | – |
| street | [20230328 McDonald's Drive-Through at Tiancheng Times Business Plaza in Suzhou.jpg](https://commons.wikimedia.org/wiki/File:20230328_McDonald%27s_Drive-Through_at_Tiancheng_Times_Business_Plaza_in_Suzhou.jpg) | CC BY-SA 4.0 | Windmemories | 2023-03-28 | – |
| skyline | [20230328 Skyline of Suzhou High-speed Rail New Town.jpg](https://commons.wikimedia.org/wiki/File:20230328_Skyline_of_Suzhou_High-speed_Rail_New_Town.jpg) | CC BY-SA 4.0 | Windmemories | 2023-03-28 | – |
| skyline | [View from train near Suzhou North Station.JPG](https://commons.wikimedia.org/wiki/File:View_from_train_near_Suzhou_North_Station.JPG) | CC BY-SA 4.0 | そらみみ (Soramimi) | 2015-08-22 | 6520 m |
| skyline | [活力岛夜景 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:%E6%B4%BB%E5%8A%9B%E5%B2%9B%E5%A4%9C%E6%99%AF_-_panoramio.jpg) | CC BY 3.0 | Caihm | 21 August  | 6807 m |
| skyline | [Skyline of Suzhou, Jiangsu at night, Jul 10 2024.jpg](https://commons.wikimedia.org/wiki/File:Skyline_of_Suzhou,_Jiangsu_at_night,_Jul_10_2024.jpg) | CC BY-SA 4.0 | A Chinese ID | 2024-07-10 | 9982 m |
| area | [Suzhou Gaotie City1.jpg](https://commons.wikimedia.org/wiki/File:Suzhou_Gaotie_City1.jpg) | CC BY-SA 4.0 | 钉钉 | 2020-03-27 | 241 m |
| area | [Suzhou Gaotie City2.jpg](https://commons.wikimedia.org/wiki/File:Suzhou_Gaotie_City2.jpg) | CC BY-SA 4.0 | 钉钉 | 2020-03-27 | 241 m |
| area | [Suzhou Gaotie City3.jpg](https://commons.wikimedia.org/wiki/File:Suzhou_Gaotie_City3.jpg) | CC BY-SA 4.0 | 钉钉 | 2020-03-27 | 556 m |
| rolling-stock | [CR400AF-B-2123 arrived at Suzhou North Railway Station-20211010.jpg](https://commons.wikimedia.org/wiki/File:CR400AF-B-2123_arrived_at_Suzhou_North_Railway_Station-20211010.jpg) | CC BY-SA 4.0 | Shwangtianyuan | 2021-10-10 | – |
| rolling-stock | [CRH380B-3602 at Suzhou North Railway Staion-20211225.jpg](https://commons.wikimedia.org/wiki/File:CRH380B-3602_at_Suzhou_North_Railway_Staion-20211225.jpg) | CC BY-SA 4.0 | Shwangtianyuan | 2021-12-25 | – |
| rolling-stock | [CR400BF-3079 at Suzhou North Railway Station-20220723.jpg](https://commons.wikimedia.org/wiki/File:CR400BF-3079_at_Suzhou_North_Railway_Station-20220723.jpg) | CC BY-SA 4.0 | Shwangtianyuan | 2022-07-23 | – |

### Street level

_No open street-level imagery found near the station._

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| walking | [Suzhou 🇨🇳 4K Walking Tour \| China’s Futuristic Lakeside CBD — 1 Hour Evening Walk](https://www.youtube.com/watch?v=lPuSDaeWMQ8) | [8:30](https://www.youtube.com/watch?v=lPuSDaeWMQ8&t=510s) chapter: Suzhou Avenue West (苏州大道西); [27:21](https://www.youtube.com/watch?v=lPuSDaeWMQ8&t=1641s) chapter: Suzhou Zhongnan Center (苏州中心广场) | 1:01:17 | YouTube standard licence (link only) | 4mo ago |
| walking | [🇨🇳 Relaxing China Walking Tour - A Picturesque Water Village - Suzhou, China 4K Rain Walk HDR 60fps](https://www.youtube.com/watch?v=EcayPS05Yh4) | [3:34](https://www.youtube.com/watch?v=EcayPS05Yh4&t=214s) chapter: Suzhou Water Village | 3:00:23 | YouTube standard licence (link only) | 2y ago |
| drone | [Suzhou Bei (North) high speed train station drone hyperlapse sunset](https://www.youtube.com/watch?v=6RjASyEnAWI) | [0:00](https://www.youtube.com/watch?v=6RjASyEnAWI&t=0s) whole video (no chapter names the station) | 1:09 | YouTube standard licence (link only) | 4y ago |
| drone | [Drone Video New Hotel Architecture in Suzhou at Sunset](https://www.youtube.com/watch?v=57wiLeIOzKw) | [0:00](https://www.youtube.com/watch?v=57wiLeIOzKw&t=0s) whole video (no chapter names the station) | 1:59 | YouTube standard licence (link only) | 4y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Suzhou Garden at MET](https://sketchfab.com/3d-models/none-8ee15d2494be42d3abce5f8f50b1c967) | Standard (view only; no licence label) | 2022-04-22 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Chinese statue](https://sketchfab.com/3d-models/none-d826c994d21f4d0baf30fdcc0a52cc88) | CC Attribution | 2018-12-23 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Taihu stone, Tongli, Suzhou](https://sketchfab.com/3d-models/none-b7026c9040ad44b49f1a101b3f0f4051) | Standard (view only; no licence label) | 2017-01-24 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Suzhou](https://sketchfab.com/3d-models/none-d00f19fb4f8b43dba5c5f3309e0e177e) | Standard (view only; no licence label) | 2024-12-19 | reference only unless the licence is CC |
| Sketchfab model | [Chinese Pavilion (Suzhou garden)](https://sketchfab.com/3d-models/none-886ec2ef23ea41648aefbb856c3437bb) | Standard (view only; no licence label) | 2017-02-27 | reference only unless the licence is CC |
| Sketchfab model | [Suzhou Shangfang Mountain Langa Pagoda](https://sketchfab.com/3d-models/none-ad4e581fcc184acfaacb20a21ab2129a) | Standard (view only; no licence label) | 2023-06-30 | reference only unless the licence is CC |
| Sketchfab model | [Pagoda of Baoen Temple in Suzhou](https://sketchfab.com/3d-models/none-7fc348f51abe4997b75c7b2650e3563c) | Standard (view only; no licence label) | 2023-01-14 | reference only unless the licence is CC |
| Sketchfab model | [Suzhou Luohanyuan entrance stone lion(female)](https://sketchfab.com/3d-models/none-2b6f7d3a735d42a68a0fc20e65f6a08a) | Editorial | 2023-11-16 | reference only unless the licence is CC |
| Sketchfab model | [Suzhou Luohanyuan entrance stone lion (male)](https://sketchfab.com/3d-models/none-8f00da323d634bf7a65384b2994d72f4) | Editorial | 2023-11-17 | reference only unless the licence is CC |
| Sketchfab model | [Tíng](https://sketchfab.com/3d-models/none-8606deded7804441b18d5401c85ffe86) | Standard (view only; no licence label) | 2018-07-31 | reference only unless the licence is CC |


Splat search (2026-12-15): web search for public Gaussian splats or NeRFs of this station and its 10 km surroundings found none; only professional laser-scan projects, which are not open. Recheck Polycam, Luma and Sketchfab by hand before the art pass.

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/suzhou-north.json](osm/suzhou-north.json), [ring B massing](osm/suzhou-north.massing.json.gz).
