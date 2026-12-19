# 002 · Sargans

Switzerland · region `alps` · tier regional · style `swiss-gleishalle` · platform right in game · travel bearing 114.9° (real track under the game platform (-290 to 60 m along)

OSM station: [Sargans (node/1333665650)](https://www.openstreetmap.org/node/1333665650) at 47.045386, 9.445369; name-match, 655 m from the route-table point. The stop sits on the nearest open-air track, 44.6 m to the right (way/103562753). Views: [OSM](https://www.openstreetmap.org/#map=16/47.0450709/9.4450051), [Google Earth 3D](https://earth.google.com/web/@47.0450709,9.4450051,482a,1500d,35y,128h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/47.0450709/9.4450051), [Mapillary](https://www.mapillary.com/app/?lat=47.0450709&lng=9.4450051&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/47.0450709/9.4450051)

![2 km OSM map of Sargans](maps/sargans.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 26 m along): about 83 m along the track × 59 m deep, footprint 2,141 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 5 platform features within 800 m (5 tagged covered or sheltered), 23 roof or canopy outlines within 600 m (roof shapes: flat). In game the platform is on the right.
- **First row (within 150 m)**: left: 15 buildings, median 5 m (roof, yes); right: 26 buildings, median 8 m (yes, apartments).
- **Road pattern**: 13.9 km of road per km² (town streets); main roads near the station: Grossfeldstrasse, Neue Wangserstrasse, Pizolstrasse, Zürcherstrasse, Vilterserstrasse.
- **Landmarks**:  (building:service, 85 m);  (building:service, 104 m);  (building:service, 104 m);  (building:service, 107 m).
- **Water**: Kiesfang Vilters, Kiesfang, Seez.
- **Far ring (2–5 km)**: 33.3 % of its buildings are seen from the track (288 of 540 tiles); the far skyline rises above the near one in 122 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Evangelisch-reformierte Kirche Bad Ragaz (137°, 6.6 km), Hotel Garni Torkelbündte (135°, 6.3 km), building:apartments (120°, 9.8 km), Weite-Wartau (40°, 6.7 km); highest terrain silhouette 25.56° at bearing 342°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,932 (428) |
| Building cover | 7.2 % |
| Height or levels tagged | 1.3 % (median 2 levels, median 6.4 m, max 19.2 m) |
| Height spread | 0-6 m: 20, 6-12 m: 26, 12-20 m: 17, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.4 % tagged) | flat 52.6 %, gabled 42.1 %, half-hipped 5.3 % |
| Building types | yes 78.9 %, roof 9.5 %, garage 3.1 %, house 2.4 %, carport 1.4 %, apartments 0.9 %, residential 0.6 %, garages 0.4 % |
| Materials / colours | red (2) |
| Roads | 175 km, 13.9 km/km² (main roads 2.92 km/km²) |
| Rail | rail 16.81 km, rail:siding 4.35 km, rail:yard 2.39 km, rail:spur 0.91 km, disused:spur 0.57 km |
| Land use | farmland 31.9 %, unmapped 25.7 %, residential 20.3 %, forest 10.7 %, industrial 2.7 %, commercial 2.2 %, railway 1.6 % |
| Platforms / canopies / landmarks | 5 / 23 / 75 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 428 | 0.13 | 7.5 % | 24.5 % | 5,761 | 12 |
| B 0.5–2 km massing | 4,504 | 0.78 | 0.7 % | 40.2 % | 51,130 | 16 |
| C 2–5 km tiles (seen tiles only) | 5,839 | 0.91 | 0.4 % | 33.3 % | 8,900 | 8 |
| **Total** | | | | | **65,791** (10.8 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, 0, 1000 m along the track (no surface track at -1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 99.4 km of main road and 64.7 km of main line within 10 km; land use unmapped 49.7 %, forest 33 %, farmland 5.9 %, water 4.3 %, residential 2.2 %.

Far landmarks: Schlössli Nidberg (building:residential, 2.1 km); building:apartments (building:apartments, 2.2 km); Kapelle Hl. Kreuz (worship:christian, 2.3 km); alte Mühle Vilters (attraction, 2.4 km); Katholische Kirche St. Medardus (worship:christian, 2.5 km); Prähistorische-mittelalterliche Höhensiedlung (archaeological_site, 2.5 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Collected 2026-12-19. Sources: wikidata ok, commons ok (33), panoramax ok (2), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (6), manual none (0). Links only; nothing is copied into the repo.

Wikidata [Q605247](https://www.wikidata.org/wiki/Q605247), [Wikipedia](https://en.wikipedia.org/wiki/Sargans_railway_station), opened 1858.

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [Bahnhofareal - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Bahnhofareal_-_panoramio.jpg) | CC BY-SA 3.0 | karico | Taken on 1 | 64 m |
| exterior | [SBB Swiss Federal Railways Police BMW.jpg](https://commons.wikimedia.org/wiki/File:SBB_Swiss_Federal_Railways_Police_BMW.jpg) | CC BY 2.0 | Kecko | 2018-03-08 | 66 m |
| exterior | [Sargans - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Sargans_-_panoramio.jpg) | CC BY-SA 3.0 | karico | Taken on 2 | 599 m |
| exterior | [Hochnebel 1727h Sargans.jpg](https://commons.wikimedia.org/wiki/File:Hochnebel_1727h_Sargans.jpg) | CC BY-SA 3.0 | Mukitil | 2010-10-07 | – |
| exterior | [FS Falns 31 83 663 7 629-7 Sargans 060313.jpg](https://commons.wikimedia.org/wiki/File:FS_Falns_31_83_663_7_629-7_Sargans_060313.jpg) | CC BY-SA 4.0 | NAC | 2013-03-06 | – |
| exterior | [SBB Historic - F 116 00001 415 - Sargans.tif](https://commons.wikimedia.org/wiki/File:SBB_Historic_-_F_116_00001_415_-_Sargans.tif) | CC BY-SA 4.0 | unbekannt | 26 April 1 | – |
| platform | [SA092 Sargans MaxVogt 20240721 142639.jpg](https://commons.wikimedia.org/wiki/File:SA092_Sargans_MaxVogt_20240721_142639.jpg) | CC BY-SA 4.0 | Moritz Twente | 2024-07-21 | – |
| platform | [SA092 Sargans MaxVogt 20240721 142737.jpg](https://commons.wikimedia.org/wiki/File:SA092_Sargans_MaxVogt_20240721_142737.jpg) | CC BY-SA 4.0 | Moritz Twente | 2024-07-21 | – |
| platform | [SA092 Sargans MaxVogt 20240721 142818.jpg](https://commons.wikimedia.org/wiki/File:SA092_Sargans_MaxVogt_20240721_142818.jpg) | CC BY-SA 4.0 | Moritz Twente | 2024-07-21 | – |
| platform | [SA092 Sargans MaxVogt 20240721 142910.jpg](https://commons.wikimedia.org/wiki/File:SA092_Sargans_MaxVogt_20240721_142910.jpg) | CC BY-SA 4.0 | Moritz Twente | 2024-07-21 | – |
| platform | [SA092 Sargans MaxVogt 20240721 142943.jpg](https://commons.wikimedia.org/wiki/File:SA092_Sargans_MaxVogt_20240721_142943.jpg) | CC BY-SA 4.0 | Moritz Twente | 2024-07-21 | – |
| platform | [SA092 Sargans MaxVogt 20240721 143122.jpg](https://commons.wikimedia.org/wiki/File:SA092_Sargans_MaxVogt_20240721_143122.jpg) | CC BY-SA 4.0 | Moritz Twente | 2024-07-21 | – |
| street | [Sonntagabend in Sargans - Railroad disruption (8241606099).jpg](https://commons.wikimedia.org/wiki/File:Sonntagabend_in_Sargans_-_Railroad_disruption_(8241606099).jpg) | CC BY 2.0 | Kecko | 2012-12-02 | 48 m |
| street | [SBB Historic - F 122 00938 006 - Sargans Bahnhofgebaeude Strassenseite.jpg](https://commons.wikimedia.org/wiki/File:SBB_Historic_-_F_122_00938_006_-_Sargans_Bahnhofgebaeude_Strassenseite.jpg) | CC BY-SA 4.0 | Hans-Rudolf Berner | 2002 | – |
| street | [Stazione di Sargans piazzale 6-7 Gonzen 20250813.jpg](https://commons.wikimedia.org/wiki/File:Stazione_di_Sargans_piazzale_6-7_Gonzen_20250813.jpg) | CC BY-SA 4.0 | Moliva | 2025-08-13 | – |
| aerial | [Sargans - Swisstopo colour aerial photograph 104407.tif](https://commons.wikimedia.org/wiki/File:Sargans_-_Swisstopo_colour_aerial_photograph_104407.tif) | Attribution-Swisstopo | Federal Office of Topography | 1 April 19 | – |
| aerial | [Sargans - Swisstopo colour aerial photograph 295950.tif](https://commons.wikimedia.org/wiki/File:Sargans_-_Swisstopo_colour_aerial_photograph_295950.tif) | Attribution-Swisstopo | Federal Office of Topography | 21 June 20 | – |
| skyline | [2008-05-19 Sargans Schloss 5529.jpg](https://commons.wikimedia.org/wiki/File:2008-05-19_Sargans_Schloss_5529.jpg) | CC BY 3.0 | Norbert Aepli, Switzerland ( User:Noebu ) | 2008-05-19 | 799 m |
| skyline | [Sargans SBB - BSO Bunker (48396991186).jpg](https://commons.wikimedia.org/wiki/File:Sargans_SBB_-_BSO_Bunker_(48396991186).jpg) | CC BY 2.0 | Kecko from Eastern Switzerland | 2019-07-16 | – |
| landmark | [Gonzen im Herbst - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Gonzen_im_Herbst_-_panoramio.jpg) | CC BY-SA 3.0 | karico | Taken on 2 | 309 m |
| landmark | [Gonzen im Winter - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Gonzen_im_Winter_-_panoramio.jpg) | CC BY-SA 3.0 | karico | Taken on 1 | 312 m |
| landmark | [Pizolgebiet - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Pizolgebiet_-_panoramio.jpg) | CC BY-SA 3.0 | karico | Taken on 4 | 314 m |
| landmark | [Schloss Sargans - panoramio (1).jpg](https://commons.wikimedia.org/wiki/File:Schloss_Sargans_-_panoramio_(1).jpg) | CC BY-SA 3.0 | karico | Taken on 4 | 321 m |
| landmark | [SMJ 2021-06-06 P5 Finals Horizontal bar (Norman Seibert) - QH3A5273.jpg](https://commons.wikimedia.org/wiki/File:SMJ_2021-06-06_P5_Finals_Horizontal_bar_(Norman_Seibert)_-_QH3A5273.jpg) | CC BY-SA 4.0 | Norman Seibert | 2021-06-06 | 321 m |
| landmark | [SMJ 2021-06-06 P5 Finals Vault (Norman Seibert) - QH3A5397.jpg](https://commons.wikimedia.org/wiki/File:SMJ_2021-06-06_P5_Finals_Vault_(Norman_Seibert)_-_QH3A5397.jpg) | CC BY-SA 4.0 | Norman Seibert | 2021-06-06 | 321 m |
| landmark | [SMJ 2021-06-06 P6 Finals Pommel horse (Norman Seibert) - QH3A3104.jpg](https://commons.wikimedia.org/wiki/File:SMJ_2021-06-06_P6_Finals_Pommel_horse_(Norman_Seibert)_-_QH3A3104.jpg) | CC BY-SA 4.0 | Norman Seibert | 2021-06-06 | 321 m |
| landmark | [SMJ 2021-06-06 P6 Finals Pommel horse (Norman Seibert) - QH3A3115.jpg](https://commons.wikimedia.org/wiki/File:SMJ_2021-06-06_P6_Finals_Pommel_horse_(Norman_Seibert)_-_QH3A3115.jpg) | CC BY-SA 4.0 | Norman Seibert | 2021-06-06 | 321 m |
| area | [Sersa USP-1 Schotterplaniermaschine (50397160421).jpg](https://commons.wikimedia.org/wiki/File:Sersa_USP-1_Schotterplaniermaschine_(50397160421).jpg) | CC BY 2.0 | Kecko from Eastern Switzerland | 2020-09-28 | 228 m |
| area | [Sersa USP-1 Schotterplaniermaschine (50397160276).jpg](https://commons.wikimedia.org/wiki/File:Sersa_USP-1_Schotterplaniermaschine_(50397160276).jpg) | CC BY 2.0 | Kecko from Eastern Switzerland | 2020-09-28 | 244 m |
| area | [Sersa USP-1 Schotterplaniermaschine (50397319257).jpg](https://commons.wikimedia.org/wiki/File:Sersa_USP-1_Schotterplaniermaschine_(50397319257).jpg) | CC BY 2.0 | Kecko from Eastern Switzerland | 2020-09-28 | 254 m |
| rolling-stock | [SBB Tm II 631 (7661321368).jpg](https://commons.wikimedia.org/wiki/File:SBB_Tm_II_631_(7661321368).jpg) | CC BY 2.0 | Kecko from Rural area, Eastern Switzerland | 2012-07-27 | 612 m |
| rolling-stock | [SBB Bautraktor Tm II Nr. 631 mit Schneeräumschilden.jpg](https://commons.wikimedia.org/wiki/File:SBB_Bautraktor_Tm_II_Nr._631_mit_Schneer%C3%A4umschilden.jpg) | CC BY-SA 4.0 | JoachimKohler-HB | 2018-06-17 | 636 m |
| rolling-stock | [Tabellone Sargans Wiener Walzer 210414.jpg](https://commons.wikimedia.org/wiki/File:Tabellone_Sargans_Wiener_Walzer_210414.jpg) | CC BY-SA 4.0 | NAC | 2014-04-21 | 26 m |

### Street level

| Source | Image | Licence | Date | Heading | 360° | Distance / shows |
| --- | --- | --- | --- | --- | --- | --- |
| panoramax | [3106a668](https://api.panoramax.xyz/#focus=pic&pic=3106a668-4825-4869-8190-bd0febaf705d) | CC-BY-SA-4.0 | 2019-02-24 | 34 | – | 15 m |
| panoramax | [1cce554d](https://api.panoramax.xyz/#focus=pic&pic=1cce554d-16f5-479e-a6f0-ba90bff75bac) | CC-BY-SA-4.0 | 2019-02-24 | 291 | – | 19 m |

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| cab-ride | [★ 4K 🇨🇭St. Margrethen - Buchs - Sargans cab ride Switzerland [01.2023] Führerstandsmitfahrt Rheintal](https://www.youtube.com/watch?v=q6XCQ6fATWM) | [1:06](https://www.youtube.com/watch?v=q6XCQ6fATWM&t=66s) chapter: St. Margrethen - Buchs - Sargans; [40:12](https://www.youtube.com/watch?v=q6XCQ6fATWM&t=2412s) chapter: Sargans 1482m | 41:51 | YouTube standard licence (link only) | 3y ago |
| cab-ride | [[4K] Rear Cab Ride: SBB CFF FFS \| IR13: St. Gallen → Sargans \| Stadler KISS (RABe 511)](https://www.youtube.com/watch?v=zl-sLUebje8) | [50:39](https://www.youtube.com/watch?v=zl-sLUebje8&t=3039s) chapter: Sargans | 59:57 | YouTube standard licence (link only) | 1y ago |
| walking | [Sargans in Bloom \| A Peaceful 4K Walk Through Swiss Heritage](https://www.youtube.com/watch?v=Rhj3nPjCLek) | [0:00](https://www.youtube.com/watch?v=Rhj3nPjCLek&t=0s) whole video (no chapter names the station) | 7:27 | YouTube standard licence (link only) | 1y ago |
| walking | [Sargans, Switzerland 🇨🇭 Panoramic view from the mountain #travel #trip #tour #schweiz](https://www.youtube.com/watch?v=7xfYSj8DqVI) | [0:00](https://www.youtube.com/watch?v=7xfYSj8DqVI&t=0s) whole video (no chapter names the station) | 0:52 | YouTube standard licence (link only) | 1y ago |
| drone | [Sargans Castle in the Middle Ages – Sunny Autumn  (DJI Mini 5 Pro) \| Cinematic Drone 4K](https://www.youtube.com/watch?v=5f4u7_BQKEc) | [0:00](https://www.youtube.com/watch?v=5f4u7_BQKEc&t=0s) whole video (no chapter names the station) | 2:54 | YouTube standard licence (link only) | 1y ago |
| drone | [Flying over Gonzen mountain \|\| Sargans \|\| Mels \|\| Drone Video \|\|](https://www.youtube.com/watch?v=fEqwnyEhyaU) | [0:00](https://www.youtube.com/watch?v=fEqwnyEhyaU&t=0s) whole video (no chapter names the station) | 1:37 | YouTube standard licence (link only) | 7y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [swisstopo swissBUILDINGS3D 3.0 (Beta)](https://www.swisstopo.admin.ch/en/landscape-model-swissbuildings3d-3-0-beta) | swisstopo open government data terms (free use with source attribution) | LoD2-like roofs and facades | geometry may be used with attribution |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Schloss Sargans](https://sketchfab.com/3d-models/none-eefc6ba545b64d79b0bed67aea241015) | Standard (view only; no licence label) | 2020-12-25 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [3D-Modell Schloss Sargans - Castle Sargans](https://sketchfab.com/3d-models/none-451dad6cb1a34b22b1be0e7e1b0d9808) | Standard (view only; no licence label) | 2017-05-21 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [3D-Modell Schloss Sargans](https://sketchfab.com/3d-models/none-5554eba94f33466aa9ecebdb3e3c1346) | Standard (view only; no licence label) | 2018-11-15 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Milestone Sargans- Walenstadt 14 Km](https://sketchfab.com/3d-models/none-35730cec6341414b9e0c89c8dad0236c) | CC Attribution-NonCommercial-ShareAlike | 2026-04-29 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [3D-Modell ARA Sargans](https://sketchfab.com/3d-models/none-6bf5da28684645f3b4214378b167a4e1) | Standard (view only; no licence label) | 2018-11-21 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Burgruine Wartenstein obere Burg](https://sketchfab.com/3d-models/none-31903b099659429abc3f336b65a98e83) | Standard (view only; no licence label) | 2020-12-26 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Burgruine Wartenstein untere Burg](https://sketchfab.com/3d-models/none-f0e7e33a44c543ea946ff52463047ced) | Standard (view only; no licence label) | 2020-12-26 | reference only unless the licence is CC |
| Sketchfab model | [Römischer Gutshof Sargans - Grabungsfeld 2](https://sketchfab.com/3d-models/none-26f154d8b797482bb8f42adeee46e419) | Standard (view only; no licence label) | 2020-12-26 | reference only unless the licence is CC |
| Sketchfab model | [Römischer Gutshof Sargans - Grabungsfeld 4](https://sketchfab.com/3d-models/none-2722a18ecc6a4f40a454794b9c44d5be) | Standard (view only; no licence label) | 2020-12-26 | reference only unless the licence is CC |
| Sketchfab model | [Römischer Gutshof Sargans - Grabungsfeld 6](https://sketchfab.com/3d-models/none-823b8f8a6e3746ccb5b0ada07fa01fae) | Standard (view only; no licence label) | 2020-12-26 | reference only unless the licence is CC |

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/sargans.json](osm/sargans.json), [ring B massing](osm/sargans.massing.json.gz).
