# 092 · Sapporo Station (札幌駅)

Japan · region `hokkaido` · tier hub · style `jp-concourse` · platform right in game · travel bearing 79.8° (osm main-line axis within 450 m)

OSM station: [札幌 (node/4086852685)](https://www.openstreetmap.org/node/4086852685) at 43.068637, 141.350922; name-match, 169 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.068637/141.350922), [Google Earth 3D](https://earth.google.com/web/@43.068637,141.350922,26a,1500d,35y,80h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/43.068637/141.350922), [Mapillary](https://www.mapillary.com/app/?lat=43.068637&lng=141.350922&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/43.068637/141.350922)

![2 km OSM map of Sapporo Station](maps/sapporo-station.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -10 m along): about 224 m along the track × 93 m deep, footprint 19,780 m², 2 levels, roof flat.
- **Platforms and canopies**: 18 platform features within 800 m (6 tagged covered or sheltered), 32 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 15 buildings, median 8 m (yes, roof); right: 15 buildings, median 8 m (yes, commercial).
- **Road pattern**: 23.1 km of road per km² (dense urban grid); main roads near the station: 札幌停車場線, 創成川通, 北8条通, 西7丁目通, 創成トンネル.
- **Landmarks**: 札幌駅 (building:train_station, 16 m); 札幌北ビル (building:commercial, 111 m); 札幌駅 (building:train_station, 122 m); JRタワーホテル日航札幌 (hotel, 122 m).
- **Water**: 豊平川, サクシュコトニ川.
- **Far ring (2–5 km)**: 0.1 % of its buildings are seen from the track (37 of 1118 tiles); the far skyline rises above the near one in 4 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 20 buildings of 40 m and taller are seen from the track; landmarks 大谷地バスターミナル (119°, 9.5 km), 札幌徳洲会病院 (119°, 9.0 km), 大和ハウス　 プレミストドーム (142°, 7.5 km), ちょい寝ホテル札幌手稲 (300°, 9.8 km); highest terrain silhouette 4.96° at bearing 204°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 12,839 (406) |
| Building cover | 27.4 % |
| Height or levels tagged | 18.4 % (median 7 levels, median 22.4 m, max 175.2 m) |
| Height spread | 0-6 m: 111, 6-12 m: 395, 12-20 m: 593, 20-40 m: 976, 40-80 m: 259, 80+ m: 30 |
| Roof shapes (0.5 % tagged) | flat 58.3 %, gabled 26.7 %, hipped 5 %, round 5 %, cone 3.3 %, pyramidal 1.7 % |
| Building types | yes 79.3 %, apartments 10.8 %, office 2.4 %, commercial 1.9 %, university 1.1 %, residential 1.1 %, retail 0.7 %, roof 0.5 % |
| Materials / colours | reinforced_concrete (130), concrete_reinforced (97), wood (32), steel_reinforced_concrete (21), steel_structure (2), brown (15), #d1d1d1 (6), #c3d7df (6), #c7c7c7 (5), #8d3d1b (5) |
| Roads | 290.1 km, 23.1 km/km² (main roads 10.8 km/km²) |
| Rail | subway 23.61 km, rail 14.73 km, construction 7.91 km, rail:yard 7.75 km, rail:siding 6.01 km |
| Land use | unmapped 72.9 %, civic 9 %, park 5.9 %, parking 4.8 %, forest 2 %, farmland 1.9 %, water 1.2 % |
| Platforms / canopies / landmarks | 18 / 32 / 450 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 406 | 0.28 | 43.3 % | 21.9 % | 6,648 | 12 |
| B 0.5–2 km massing | 12,433 | 3.17 | 17.6 % | 3 % | 151,552 | 16 |
| C 2–5 km tiles (seen tiles only) | 109,989 | 16.57 | 5 % | 0.1 % | 1,480 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 20 | 0.01 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **159,680** (26.2 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 387.9 km of main road and 88.4 km of main line within 10 km; land use unmapped 60.9 %, forest 22.3 %, park 5.5 %, water 3.5 %, farmland 3.3 %.

Far landmarks: プレミスト琴似スカイクロスタワー (building:apartments, 4.2 km); ホテル イビス スタイルズ 札幌 (hotel, 2.1 km); 札幌臨床検査センター (building:yes, 2.0 km); 恵迪寮 (building:dormitory, 2.0 km); HOKUBU記念絵画館 (museum, 2.4 km); 札幌市産業振興センター 技能訓練棟 (worship:?, 3.1 km).

## Gaps in OSM

- Station building has no material or colour tags.
- Only 18 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 72.9 % of the circle has no land-use polygon.

## References

Collected 2026-12-15. Sources: wikidata ok, commons ok (42), panoramax empty (0), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (5), manual ok (0). Links only; nothing is copied into the repo.

Wikidata [Q801404](https://www.wikidata.org/wiki/Q801404), [Wikipedia](https://en.wikipedia.org/wiki/Sapporo_Station), opened 1880.

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [Sapporo 20130825 081639.jpg](https://commons.wikimedia.org/wiki/File:Sapporo_20130825_081639.jpg) | CC0 | Amayagan | 2013-08-25 | – |
| exterior | [Sapporo station Ticket Fare chart.jpg](https://commons.wikimedia.org/wiki/File:Sapporo_station_Ticket_Fare_chart.jpg) | CC BY-SA 4.0 | IRishikawa521 | 2018-08-25 | – |
| exterior | [分岐駅通過の特例を示す掲示（札幌駅にて）.jpg](https://commons.wikimedia.org/wiki/File:%E5%88%86%E5%B2%90%E9%A7%85%E9%80%9A%E9%81%8E%E3%81%AE%E7%89%B9%E4%BE%8B%E3%82%92%E7%A4%BA%E3%81%99%E6%8E%B2%E7%A4%BA%EF%BC%88%E6%9C%AD%E5%B9%8C%E9%A7%85%E3%81%AB%E3%81%A6%EF%BC%89.jpg) | CC BY-SA 4.0 | Yoritsuki | 2019-04-28 | – |
| exterior | [札幌駅.jpg](https://commons.wikimedia.org/wiki/File:%E6%9C%AD%E5%B9%8C%E9%A7%85.jpg) | CC BY-SA 4.0 | RTNN | 2019-11-01 | – |
| exterior | [Sapporo (30468804757).jpg](https://commons.wikimedia.org/wiki/File:Sapporo_(30468804757).jpg) | CC BY-SA 2.0 | Luca Sartoni from Vienna, Austria | 2018-10-18 | – |
| exterior | [JR-Sapporo-Station.West-side01.JPG](https://commons.wikimedia.org/wiki/File:JR-Sapporo-Station.West-side01.JPG) | CC BY 3.0 | RJD | 2022年9月10日 | – |
| platform | [Stop position sign (JR Hokkaido).jpg](https://commons.wikimedia.org/wiki/File:Stop_position_sign_(JR_Hokkaido).jpg) | CC BY-SA 3.0 | 欅 (Keyaki) | 2009-04-19 | – |
| platform | [Rail-routeindicator.jpg](https://commons.wikimedia.org/wiki/File:Rail-routeindicator.jpg) | CC BY-SA 3.0 | The original uploader was Ncsa3809 at Japanese Wikipedia . | 10 Decembe | – |
| platform | [JR札幌駅 10番ホーム（Sapporo Station No. 10 platform） - panoramio.jpg](https://commons.wikimedia.org/wiki/File:JR%E6%9C%AD%E5%B9%8C%E9%A7%85_10%E7%95%AA%E3%83%9B%E3%83%BC%E3%83%A0%EF%BC%88Sapporo_Station_No._10_platform%EF%BC%89_-_panoramio.jpg) | CC BY-SA 3.0 | t-konno | Taken on 2 | 57 m |
| platform | [Sapporo 20230101075713 (52656079430).jpg](https://commons.wikimedia.org/wiki/File:Sapporo_20230101075713_(52656079430).jpg) | CC BY 2.0 | inunami | 2023-01-01 | 75 m |
| platform | [急行はまなす (7684961392).jpg](https://commons.wikimedia.org/wiki/File:%E6%80%A5%E8%A1%8C%E3%81%AF%E3%81%BE%E3%81%AA%E3%81%99_(7684961392).jpg) | CC BY-SA 2.0 | M Murakami from Fukushima, Japan | 2012-07-29 | – |
| platform | [急行はまなす (7684966864).jpg](https://commons.wikimedia.org/wiki/File:%E6%80%A5%E8%A1%8C%E3%81%AF%E3%81%BE%E3%81%AA%E3%81%99_(7684966864).jpg) | CC BY-SA 2.0 | M Murakami from Fukushima, Japan | 29 July 20 | – |
| interior | [JR Hokkaido Kiha261-1000 series builder's sticker.jpg](https://commons.wikimedia.org/wiki/File:JR_Hokkaido_Kiha261-1000_series_builder%27s_sticker.jpg) | CC BY-SA 4.0 | Yamabato | 2022-09-26 | – |
| interior | [Sapporo 20221231204554 (52656081615).jpg](https://commons.wikimedia.org/wiki/File:Sapporo_20221231204554_(52656081615).jpg) | CC BY 2.0 | inunami | 2022-12-31 | 21 m |
| interior | [Sapporo 20230101074944 (52655918784).jpg](https://commons.wikimedia.org/wiki/File:Sapporo_20230101074944_(52655918784).jpg) | CC BY 2.0 | inunami | 2023-01-01 | 104 m |
| interior | [Sapporo 20221231205351 (52655920469).jpg](https://commons.wikimedia.org/wiki/File:Sapporo_20221231205351_(52655920469).jpg) | CC BY 2.0 | inunami | 2022-12-31 | 111 m |
| interior | [JR Sapporo Sta06n4272.jpg](https://commons.wikimedia.org/wiki/File:JR_Sapporo_Sta06n4272.jpg) | CC BY 2.5 | 663highland | 2009-10-12 | – |
| interior | [Sapporo station east concourse.jpg](https://commons.wikimedia.org/wiki/File:Sapporo_station_east_concourse.jpg) | CC0 | Ninosan | 2012-03-26 | – |
| street | [JR Sapporo Sta03n3200.jpg](https://commons.wikimedia.org/wiki/File:JR_Sapporo_Sta03n3200.jpg) | CC BY 2.5 | 663highland | 2009-10-12 | – |
| street | [Sapporo-Station-North-Square-Underground-Passage03.JPG](https://commons.wikimedia.org/wiki/File:Sapporo-Station-North-Square-Underground-Passage03.JPG) | CC BY 3.0 | RJD | 2019-02-16 | – |
| street | [Sapporo station Bell square.jpg](https://commons.wikimedia.org/wiki/File:Sapporo_station_Bell_square.jpg) | CC0 | Ninosan | 2012-03-26 | – |
| street | [Sapporo Sellar Place and JR Tower by takako tominaga in JR Tower Square.jpg](https://commons.wikimedia.org/wiki/File:Sapporo_Sellar_Place_and_JR_Tower_by_takako_tominaga_in_JR_Tower_Square.jpg) | CC BY-SA 2.0 | takako tominaga | 2008-09-18 | 179 m |
| street | [Asty45.jpg](https://commons.wikimedia.org/wiki/File:Asty45.jpg) | CC BY-SA 3.0 | Sengoku40 | 2011-08-24 | 181 m |
| street | [Sapporo Underground Pedestrian Space Station Road01s3.jpg](https://commons.wikimedia.org/wiki/File:Sapporo_Underground_Pedestrian_Space_Station_Road01s3.jpg) | CC BY 2.5 | 663highland | 2011-11-26 | 487 m |
| skyline | [札幌夜景(Night view of Sapporo city) 09 May, 2015 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:%E6%9C%AD%E5%B9%8C%E5%A4%9C%E6%99%AF(Night_view_of_Sapporo_city)_09_May,_2015_-_panoramio.jpg) | CC BY-SA 3.0 | Hiroaki Kaneko | Taken on 9 | – |
| skyline | [Night cityscape from JR Tower (south side).jpg](https://commons.wikimedia.org/wiki/File:Night_cityscape_from_JR_Tower_(south_side).jpg) | CC BY-SA 4.0 | 掬茶 | 2025-07-25 | – |
| skyline | [Night cityscape from JR Tower (west side).jpg](https://commons.wikimedia.org/wiki/File:Night_cityscape_from_JR_Tower_(west_side).jpg) | CC BY-SA 4.0 | 掬茶 | 2025-07-25 | – |
| skyline | [Night cityscape from JR Tower (north side).jpg](https://commons.wikimedia.org/wiki/File:Night_cityscape_from_JR_Tower_(north_side).jpg) | CC BY-SA 4.0 | 掬茶 | 2025-07-25 | – |
| landmark | [Former Hokkaido Government Office Building 20090112-17.jpg](https://commons.wikimedia.org/wiki/File:Former_Hokkaido_Government_Office_Building_20090112-17.jpg) | CC BY 2.0 | MiNe | 2009-01-12 | 515 m |
| landmark | [Former Hokkaido Government Office Building 20090112-01.jpg](https://commons.wikimedia.org/wiki/File:Former_Hokkaido_Government_Office_Building_20090112-01.jpg) | CC BY 2.0 | MiNe | 2009-01-12 | 521 m |
| landmark | [Former Hokkaido Government Office Building 20100117-01.jpg](https://commons.wikimedia.org/wiki/File:Former_Hokkaido_Government_Office_Building_20100117-01.jpg) | CC BY 2.0 | Kentaro Ohno | 2010-01-17 | 527 m |
| landmark | [Hokkaido Government Office Building 20090112-02.jpg](https://commons.wikimedia.org/wiki/File:Hokkaido_Government_Office_Building_20090112-02.jpg) | CC BY 2.0 | MiNe | 2009-01-12 | 528 m |
| landmark | [Former Hokkaido Government Office Building 20090112-03.jpg](https://commons.wikimedia.org/wiki/File:Former_Hokkaido_Government_Office_Building_20090112-03.jpg) | CC BY 2.0 | MiNe | 2009-01-12 | 544 m |
| landmark | [Former Hokkaido Government Office Building 20100117-02.jpg](https://commons.wikimedia.org/wiki/File:Former_Hokkaido_Government_Office_Building_20100117-02.jpg) | CC BY 2.0 | Kentaro Ohno | 2010-01-17 | 545 m |
| landmark | [Former Hokkaido Government Office Building 20090112-04.jpg](https://commons.wikimedia.org/wiki/File:Former_Hokkaido_Government_Office_Building_20090112-04.jpg) | CC BY 2.0 | MiNe | 2009-01-12 | 554 m |
| landmark | [Former Hokkaido Government Office Building 20090112-05.jpg](https://commons.wikimedia.org/wiki/File:Former_Hokkaido_Government_Office_Building_20090112-05.jpg) | CC BY 2.0 | MiNe | 2009-01-12 | 555 m |
| area | [Akita bank asahikawa.jpg](https://commons.wikimedia.org/wiki/File:Akita_bank_asahikawa.jpg) | CC BY-SA 3.0 | Sengoku40 | 2011-08-24 | 86 m |
| area | [Asahikawa shinkin bank honten.jpg](https://commons.wikimedia.org/wiki/File:Asahikawa_shinkin_bank_honten.jpg) | CC BY-SA 3.0 | Sengoku40 | 2011-08-24 | 86 m |
| area | [Hokuyo bank asahikawa.jpg](https://commons.wikimedia.org/wiki/File:Hokuyo_bank_asahikawa.jpg) | CC BY-SA 3.0 | Sengoku40 | 2011-08-24 | 86 m |
| rolling-stock | [Ruas congeladas (6960439213).jpg](https://commons.wikimedia.org/wiki/File:Ruas_congeladas_(6960439213).jpg) | CC BY 2.0 | Cesar I. Martins | 2012-05-06 | 219 m |
| rolling-stock | [Local Train - panoramio - Ryuetsu Kato.jpg](https://commons.wikimedia.org/wiki/File:Local_Train_-_panoramio_-_Ryuetsu_Kato.jpg) | CC BY 3.0 | Ryuetsu Kato | 5 August 2 | 15 m |
| rolling-stock | [DD51 1140 Cassiopeia Sapporo 20150420.jpg](https://commons.wikimedia.org/wiki/File:DD51_1140_Cassiopeia_Sapporo_20150420.jpg) | CC BY 2.0 | y.ganden | 2015-04-20 | – |

### Street level

_No open street-level imagery found near the station._

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| cab-ride | [Cab View on JR Hokkaido Series 721, Hakodate Line, Sapporo to Asari (721系 前面展望)](https://www.youtube.com/watch?v=8UJ4gk4FQeE) | [0:00](https://www.youtube.com/watch?v=8UJ4gk4FQeE&t=0s) departure: platform, station throat and first kilometres (inferred from the title) | 10:21 | YouTube standard licence (link only) | 8y ago |
| walking | [A winter trip to snowy sapporo and otaru , Japan \| 9 cafes tour in Sapporo](https://www.youtube.com/watch?v=icwArpzyKCk) | [14:30](https://www.youtube.com/watch?v=icwArpzyKCk&t=870s) chapter: sapporo coffee shops tour | 36:23 | YouTube standard licence (link only) | 1y ago |
| walking | [Driving tour Sapporo Hokkaido, Japan -4K-](https://www.youtube.com/watch?v=zgh4UU8sQEw) | [0:00](https://www.youtube.com/watch?v=zgh4UU8sQEw&t=0s) whole video (no chapter names the station) | 23:40 | YouTube standard licence (link only) | 3y ago |
| drone | [Sapporo in 4K JAPAN 🇯🇵 \| Cinematic Drone Shots (Free to Use) No Copyright](https://www.youtube.com/watch?v=v5XBp5z4qro) | [0:00](https://www.youtube.com/watch?v=v5XBp5z4qro&t=0s) whole video (no chapter names the station) | 2:10 | YouTube standard licence (link only) | 6mo ago |
| drone | [SAPPORO 🇯🇵 JAPAN 4K Aerial Drone 札幌市 日本 Tokyo Olympics](https://www.youtube.com/watch?v=fBBcyEraa1s) | [0:00](https://www.youtube.com/watch?v=fBBcyEraa1s&t=0s) whole video (no chapter names the station) | 10:05 | YouTube standard licence (link only) | 5y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [Project PLATEAU Sapporo (3D city model, CityGML)](https://www.geospatial.jp/ckan/dataset/plateau-01100-sapporo-shi-2020) | PLATEAU site policy section 3 (CC BY 4.0 compatible, attribution to MLIT) | LOD1-LOD2 (city centre LOD2) | geometry may be used with attribution |
| open data | [Project PLATEAU catalogue (all Japanese cities)](https://www.geospatial.jp/ckan/dataset/plateau) | PLATEAU site policy (CC BY 4.0 compatible) | LOD1-LOD3 | check per city; Asahikawa, Wakkanai and Abashiri had no PLATEAU dataset on 2026-12-15 |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Pokka Sapporo vending machine](https://sketchfab.com/3d-models/none-0643246794ba4b5591b4c343e201bbb4) | Standard | 2020-02-11 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Pokka Sapporo vending machine scan](https://sketchfab.com/3d-models/none-46f916c605ac44e0a4eb519caa663afd) | Editorial | 2021-01-11 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [fire hydrant](https://sketchfab.com/3d-models/none-81040205dc4d4072a7704c991fabd39f) | CC Attribution-NonCommercial | 2022-05-01 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Beer Bottle - Premium Lager](https://sketchfab.com/3d-models/none-0225bbe2d9434835a82640009e006bb4) | Standard (view only; no licence label) | 2025-02-19 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Subway Entrance](https://sketchfab.com/3d-models/none-709771ce0d5246c0921b44f41b5eb021) | CC Attribution | 2021-09-23 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Takagi Syouten](https://sketchfab.com/3d-models/none-6176fb3962b54eb885ee40ef805f8b84) | CC Attribution | 2021-09-23 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Torch stand 1972 Sapporo Winter olympic](https://sketchfab.com/3d-models/none-48af66ca6fa24ee8bb2d377fb8a12bcd) | Standard (view only; no licence label) | 2021-09-17 | reference only unless the licence is CC |
| Sketchfab model | [Sapporo TV Tower](https://sketchfab.com/3d-models/none-d0a2743596d2418eb9172cb4c2749310) | Standard (view only; no licence label) | 2025-08-03 | reference only unless the licence is CC |
| Sketchfab model | [Sapporo Japan - city and urban](https://sketchfab.com/3d-models/none-ae56f827134f4292a913be9e80b4a352) | Standard | 2024-05-04 | reference only unless the licence is CC |
| Sketchfab model | [sapporo](https://sketchfab.com/3d-models/none-95112a8ae56e4ac9910bdd0111cc9b05) | Standard (view only; no licence label) | 2018-05-31 | reference only unless the licence is CC |


Splat search (2026-12-15): web search for public Gaussian splats or NeRFs of this station and its 10 km surroundings found none; only professional laser-scan projects, which are not open. Recheck Polycam, Luma and Sketchfab by hand before the art pass.

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/sapporo-station.json](osm/sapporo-station.json), [ring B massing](osm/sapporo-station.massing.json.gz).
