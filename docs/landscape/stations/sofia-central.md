# 012 · Sofia Central

Bulgaria · region `balkans` · tier regional · style `granite-terminal` · platform right in game · travel bearing 116.2° (stop track under the platform (-290 to 60 m along)

OSM station: [Централна гара София (node/13254223964)](https://www.openstreetmap.org/node/13254223964) at 42.712228, 23.320773; name-match, 256 m from the route-table point. The stop sits on the nearest open-air track, 30.8 m to the left (way/22565785). Views: [OSM](https://www.openstreetmap.org/#map=16/42.7124764/23.3209386), [Google Earth 3D](https://earth.google.com/web/@42.7124764,23.3209386,550a,1500d,35y,116h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/42.7124764/23.3209386), [Mapillary](https://www.mapillary.com/app/?lat=42.7124764&lng=23.3209386&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/42.7124764/23.3209386)

![2 km OSM map of Sofia Central](maps/sofia-central.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 71 m along): about 212 m along the track × 63 m deep, footprint 13,207 m², 3 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 25 platform features within 800 m (18 tagged covered or sheltered), 26 roof or canopy outlines within 600 m (roof shapes: round). In game the platform is on the right.
- **First row (within 150 m)**: left: 3 buildings, median 3.2 m (roof); right: 23 buildings, median 5 m (retail, roof).
- **Road pattern**: 23.7 km of road per km² (dense urban grid); main roads near the station: бул. Христо Ботев, бул. Княгиня Мария Луиза, Опълченска, бул. История Славянобългарска, бул. Ген. Столетов.
- **Landmarks**: Майка (monument, 107 m); Майка (monument, 107 m); НМТБ „Цар Борис III“ (building:hospital, 270 m); Синдикален дом на транспортните работници (artwork, 289 m).
- **Water**: Владайска река, Суходолска река.
- **Far ring (2–5 km)**: 1.7 % of its buildings are seen from the track (136 of 936 tiles); the far skyline rises above the near one in 51 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 30 of 245 buildings of 40 m and taller are seen from the track; landmarks building:office (142°, 5.2 km), Метрополитън Хотел София (141°, 8.0 km), Интерпред - Световен търговски център София (152°, 5.3 km), building:office (142°, 5.8 km); highest terrain silhouette 4.12° at bearing 202°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 9,202 (231) |
| Building cover | 22.6 % |
| Height or levels tagged | 18.1 % (median 4 levels, median 11.2 m, max 76.8 m) |
| Height spread | 0-6 m: 305, 6-12 m: 528, 12-20 m: 443, 20-40 m: 344, 40-80 m: 41, 80+ m: 0 |
| Roof shapes (1.6 % tagged) | flat 47.3 %, hipped 28.8 %, gabled 14.4 %, round 4.8 %, gambrel 2.1 %, mansard 1.4 % |
| Building types | yes 43.1 %, apartments 29 %, detached 4.3 %, semidetached_house 3.7 %, retail 3.3 %, office 3.3 %, house 3 %, industrial 1.8 % |
| Materials / colours | glass (6), brick (4), plaster (2), metal (1), mirror (1), tan (1) |
| Roads | 298.1 km, 23.7 km/km² (main roads 5.23 km/km²) |
| Rail | rail:yard 35.47 km, tram 33.54 km, rail 19.61 km, subway 13.17 km, rail:spur 9.37 km |
| Land use | residential 34 %, unmapped 24.6 %, industrial 13 %, cemetery 6.6 %, scrub 4.1 %, commercial 3.9 %, park 3.8 % |
| Platforms / canopies / landmarks | 25 / 26 / 376 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 231 | 0.15 | 16 % | 43.3 % | 3,556 | 12 |
| B 0.5–2 km massing | 8,971 | 2.72 | 18.1 % | 6.9 % | 106,972 | 16 |
| C 2–5 km tiles (seen tiles only) | 32,995 | 9.39 | 20.2 % | 1.7 % | 5,320 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 245 | 0.19 | 100 % | 12.2 % | 300 | 1 |
| **Total** | | | | | **116,148** (19 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 285.9 km of main road and 106.9 km of main line within 10 km; land use farmland 31.3 %, residential 20.2 %, unmapped 13.1 %, park 8.6 %, scrub 6.4 %.

Far landmarks: Телевизионна кула „София“ (tower, 4.3 km); Златен век (building:construction, 4.6 km); Национален дворец на културата (worship:?, 3.0 km); Българска национална телевизия (worship:?, 2.7 km); Hilton Sofia (hotel, 3.5 km); Kitchen 59 (building:hotel, 4.3 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 18 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 2 % of buildings.

## References

Collected 2026-12-20. Sources: wikidata ok, commons ok (37), panoramax empty (0), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (6), manual none (0). Links only; nothing is copied into the repo.

Wikidata [Q2095010](https://www.wikidata.org/wiki/Q2095010), [Wikipedia](https://en.wikipedia.org/wiki/Sofia_Central_Station), opened 1888.

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [Sofia Railway Station 2026 3.jpg](https://commons.wikimedia.org/wiki/File:Sofia_Railway_Station_2026_3.jpg) | CC0 | Rfeijor0930932dcn | 2026-07-03 | 76 m |
| exterior | [Sofia Railway Station 2026.jpg](https://commons.wikimedia.org/wiki/File:Sofia_Railway_Station_2026.jpg) | CC0 | Rfeijor0930932dcn | 2026-07-03 | 60 m |
| exterior | [Sofia Railway Station 2026 2.jpg](https://commons.wikimedia.org/wiki/File:Sofia_Railway_Station_2026_2.jpg) | CC0 | Rfeijor0930932dcn | 2026-07-03 | 69 m |
| exterior | [Sofia Railway Station 2026 5.jpg](https://commons.wikimedia.org/wiki/File:Sofia_Railway_Station_2026_5.jpg) | CC0 | Rfeijor0930932dcn | 2026-07-03 | 71 m |
| exterior | [Sofia Railway Station 2026 4.jpg](https://commons.wikimedia.org/wiki/File:Sofia_Railway_Station_2026_4.jpg) | CC0 | Rfeijor0930932dcn | 2026-07-03 | 74 m |
| exterior | [Sofia Railway Station 2026 6.jpg](https://commons.wikimedia.org/wiki/File:Sofia_Railway_Station_2026_6.jpg) | CC0 | Rfeijor0930932dcn | 2026-07-03 | 81 m |
| platform | [Railway officers in Bulgaria.JPG](https://commons.wikimedia.org/wiki/File:Railway_officers_in_Bulgaria.JPG) | CC BY-SA 3.0 | Иван Иванов | – | – |
| platform | [Platforms of Central Railway Station Sofia 2012 PD 10.jpg](https://commons.wikimedia.org/wiki/File:Platforms_of_Central_Railway_Station_Sofia_2012_PD_10.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| platform | [Platforms of Central Railway Station Sofia 2012 PD 11.jpg](https://commons.wikimedia.org/wiki/File:Platforms_of_Central_Railway_Station_Sofia_2012_PD_11.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| platform | [Platforms of Central Railway Station Sofia 2012 PD 12.jpg](https://commons.wikimedia.org/wiki/File:Platforms_of_Central_Railway_Station_Sofia_2012_PD_12.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| platform | [Platforms of Central Railway Station Sofia 2012 PD 13.jpg](https://commons.wikimedia.org/wiki/File:Platforms_of_Central_Railway_Station_Sofia_2012_PD_13.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| platform | [Platforms of Central Railway Station Sofia 2012 PD 14.jpg](https://commons.wikimedia.org/wiki/File:Platforms_of_Central_Railway_Station_Sofia_2012_PD_14.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| interior | [Inside Sofia Central Railway Station 2012 PD 04.jpg](https://commons.wikimedia.org/wiki/File:Inside_Sofia_Central_Railway_Station_2012_PD_04.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| interior | [Inside Sofia Central Railway Station 2012 PD 05.jpg](https://commons.wikimedia.org/wiki/File:Inside_Sofia_Central_Railway_Station_2012_PD_05.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| interior | [Inside Sofia Central Railway Station 2012 PD 06.jpg](https://commons.wikimedia.org/wiki/File:Inside_Sofia_Central_Railway_Station_2012_PD_06.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| interior | [Inside Sofia Central Railway Station 2012 PD 19.jpg](https://commons.wikimedia.org/wiki/File:Inside_Sofia_Central_Railway_Station_2012_PD_19.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| interior | [Inside Sofia Central Railway Station 2012 PD 20.jpg](https://commons.wikimedia.org/wiki/File:Inside_Sofia_Central_Railway_Station_2012_PD_20.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| interior | [Inside Sofia Central Railway Station 2012 PD 25.jpg](https://commons.wikimedia.org/wiki/File:Inside_Sofia_Central_Railway_Station_2012_PD_25.jpg) | CC BY-SA 3.0 | Bin im Garten | 2012-10-05 | – |
| street | [Streets in Sofia b 2009 20090406 213.JPG](https://commons.wikimedia.org/wiki/File:Streets_in_Sofia_b_2009_20090406_213.JPG) | CC BY-SA 3.0 | Apostoloff | 2009 | – |
| street | [Streets in Sofia b 2009 20090406 214.JPG](https://commons.wikimedia.org/wiki/File:Streets_in_Sofia_b_2009_20090406_214.JPG) | CC BY-SA 3.0 | Apostoloff | 2009 | – |
| street | [Streets in Sofia b 2009 20090406 215.JPG](https://commons.wikimedia.org/wiki/File:Streets_in_Sofia_b_2009_20090406_215.JPG) | CC BY-SA 3.0 | Apostoloff | 2009 | – |
| street | [Streets in Sofia b 2009 20090406 216.JPG](https://commons.wikimedia.org/wiki/File:Streets_in_Sofia_b_2009_20090406_216.JPG) | CC BY-SA 3.0 | Apostoloff | 2009 | – |
| street | [Streets in Sofia b 2009 20090406 217.JPG](https://commons.wikimedia.org/wiki/File:Streets_in_Sofia_b_2009_20090406_217.JPG) | CC BY-SA 3.0 | Apostoloff | 2009 | – |
| street | [Be 4-6 S Schindler Sofia.jpg](https://commons.wikimedia.org/wiki/File:Be_4-6_S_Schindler_Sofia.jpg) | CC BY-SA 3.0 de | Titikaka1 | 2018-04-23 | – |
| aerial | [Sofia north Serdika and Banishora IMG 1183.jpg](https://commons.wikimedia.org/wiki/File:Sofia_north_Serdika_and_Banishora_IMG_1183.jpg) | CC BY-SA 4.0 | Bjoertvedt | 2015-09-13 | – |
| aerial | [Sofia Central Stations Aerial.jpg](https://commons.wikimedia.org/wiki/File:Sofia_Central_Stations_Aerial.jpg) | CC BY-SA 4.0 | VoVenturesTm | 2013-05-29 | – |
| aerial | [Sofia Power Plant (37139674794).jpg](https://commons.wikimedia.org/wiki/File:Sofia_Power_Plant_(37139674794).jpg) | CC BY 2.0 | Deensel | 8 October  | – |
| aerial | [The Lion's Bridge (37800965266).jpg](https://commons.wikimedia.org/wiki/File:The_Lion%27s_Bridge_(37800965266).jpg) | CC BY 2.0 | Deensel | 8 October  | – |
| skyline | [The Church Saints Cyril And Methodius From Our Balcony (154723863).jpeg](https://commons.wikimedia.org/wiki/File:The_Church_Saints_Cyril_And_Methodius_From_Our_Balcony_(154723863).jpeg) | CC0 | Mick D Kirkov | 19 May 201 | – |
| landmark | [Georgi Abadzhiyata memorial plaque Lions bridge.jpg](https://commons.wikimedia.org/wiki/File:Georgi_Abadzhiyata_memorial_plaque_Lions_bridge.jpg) | CC BY-SA 4.0 | Spiritia | 30 Decembe | – |
| landmark | [Georgi Abadzhiyata memorial plaque.jpg](https://commons.wikimedia.org/wiki/File:Georgi_Abadzhiyata_memorial_plaque.jpg) | CC BY-SA 4.0 | Spiritia | 30 Decembe | – |
| area | [София "В очакване на чудото" 07 October 2012 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:%D0%A1%D0%BE%D1%84%D0%B8%D1%8F_%22%D0%92_%D0%BE%D1%87%D0%B0%D0%BA%D0%B2%D0%B0%D0%BD%D0%B5_%D0%BD%D0%B0_%D1%87%D1%83%D0%B4%D0%BE%D1%82%D0%BE%22_07_October_2012_-_panoramio.jpg) | CC BY 3.0 | Nikolai Karaneschev | Taken on 7 | 414 m |
| area | [София септември 2012 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:%D0%A1%D0%BE%D1%84%D0%B8%D1%8F_%D1%81%D0%B5%D0%BF%D1%82%D0%B5%D0%BC%D0%B2%D1%80%D0%B8_2012_-_panoramio.jpg) | CC BY 3.0 | Nikolai Karaneschev | Taken on 4 | 442 m |
| area | [Dedeman Princes Hotel - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Dedeman_Princes_Hotel_-_panoramio.jpg) | CC BY 3.0 | Mister No | Taken on 2 | 512 m |
| rolling-stock | [21.04.10 Sofia 31005 (6168607167).jpg](https://commons.wikimedia.org/wiki/File:21.04.10_Sofia_31005_(6168607167).jpg) | CC BY-SA 2.0 | Phil Richards from London, UK | 2010-04-21 | 20 m |
| rolling-stock | [Train from Istanbul to Sofia .jpg](https://commons.wikimedia.org/wiki/File:Train_from_Istanbul_to_Sofia_.jpg) | CC BY 4.0 | Yann Forget | 6 October  | 40 m |
| rolling-stock | [52 053.6 Sofia, 2007.JPG](https://commons.wikimedia.org/wiki/File:52_053.6_Sofia,_2007.JPG) | CC BY-SA 4.0 | Bahnfrend | 2007-10-16 | 52 m |

### Street level

_No open street-level imagery found near the station._

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| cab-ride | [Train Cab Ride🛤 Bulgaria 🇧🇬: Sofia - Burgas [via Plovdiv] with Siemens Smartron🚅](https://www.youtube.com/watch?v=Lo3GgiK79OQ) | [0:00](https://www.youtube.com/watch?v=Lo3GgiK79OQ&t=0s) chapter: Sofia / София | 6:10:35 | YouTube standard licence (link only) | 5y ago |
| cab-ride | [2022 4K CabRide: Burgas - Plovdiv - Sofia](https://www.youtube.com/watch?v=ClQqtb88xxs) | [6:19:41](https://www.youtube.com/watch?v=ClQqtb88xxs&t=22781s) arrival: last 5 minutes into the station (inferred from the title) | 6:24:41 | YouTube standard licence (link only) | 4y ago |
| walking | [Sofia Bulgaria Walking Tour 🇧🇬 \| Episode 1\| Exploring the City Streets in 4K](https://www.youtube.com/watch?v=xPBkMxqvndI) | [0:00](https://www.youtube.com/watch?v=xPBkMxqvndI&t=0s) whole video (no chapter names the station) | 1:17:03 | YouTube standard licence (link only) | 8mo ago |
| walking | [Sofia, Bulgaria [4K] Walking Tour - Serdika Station to NDK](https://www.youtube.com/watch?v=ZLyrO4buFUM) | [0:00](https://www.youtube.com/watch?v=ZLyrO4buFUM&t=0s) whole video (no chapter names the station) | 21:34 | YouTube standard licence (link only) | 4y ago |
| drone | [Sofia Central Railway Station - Aerial View - Sofia,  Bulgaria](https://www.youtube.com/watch?v=jUJJoRuxxPI) | [0:00](https://www.youtube.com/watch?v=jUJJoRuxxPI&t=0s) whole video (no chapter names the station) | 11:10 | YouTube standard licence (link only) | 2y ago |
| drone | [Central Stations - flight around the Sofia's main transportation hub with a drone](https://www.youtube.com/watch?v=kfHjLg27Rwk) | [0:00](https://www.youtube.com/watch?v=kfHjLg27Rwk&t=0s) whole video (no chapter names the station) | 7:55 | YouTube standard licence (link only) | 6y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Thirst](https://sketchfab.com/3d-models/none-3d80b3edee0245368cf7b1765f61e6eb) | CC Attribution-NonCommercial | 2023-10-11 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Lion Sculpture from Lions Bridge (Sofia; 1891)](https://sketchfab.com/3d-models/none-dd3c037ef63344cda2676794cfeeee59) | CC Attribution-NonCommercial | 2023-10-10 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Twin towers / Brutalist architecture - Sofia BG](https://sketchfab.com/3d-models/none-148eb54710c04f3389cc5bfd840efc07) | Standard (view only; no licence label) | 2025-04-12 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Girl playing Astragaloi](https://sketchfab.com/3d-models/none-95421203ae5b491480880e3d80b1e874) | Standard (view only; no licence label) | 2016-09-21 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [The Sofia Dream Tree](https://sketchfab.com/3d-models/none-108efac5b39e40f9afa5513c6de909a6) | CC Attribution | 2021-08-18 | reference only unless the licence is CC |
| Sketchfab model | [Kazichene Royal Station](https://sketchfab.com/3d-models/none-d983cc17921942499d69355ae4dd69e4) | Standard (view only; no licence label) | 2026-02-14 | reference only unless the licence is CC |
| Sketchfab model | [Sofia Sparknight - The cosmic researcher](https://sketchfab.com/3d-models/none-3208b3688ba44899b03fbb1f423de219) | Standard (view only; no licence label) | 2022-10-16 | reference only unless the licence is CC |
| Sketchfab model | [Sofia](https://sketchfab.com/3d-models/none-35fe9f89497b452b9efd46bb93a367c0) | CC Attribution | 2015-01-06 | reference only unless the licence is CC |
| Sketchfab model | [Sofia (Sofia The First)](https://sketchfab.com/3d-models/none-2112c438c1474694a762b51ae40d523a) | CC Attribution | 2026-01-19 | reference only unless the licence is CC |
| Sketchfab model | [Alexander Nevsky Cathedral – Sofia](https://sketchfab.com/3d-models/none-d46c08dacb074203bb629503e7025292) | CC Attribution | 2022-03-19 | reference only unless the licence is CC |

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-19T21:20:56Z). Terrain: AWS Terrain Tiles. Data: [osm/sofia-central.json](osm/sofia-central.json), [ring B massing](osm/sofia-central.massing.json.gz).
