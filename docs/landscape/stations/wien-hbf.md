# 006 · Wien Hauptbahnhof (Wien Hbf)

Austria · region `danube` · tier hub · style `swiss-gleishalle` · platform right in game · travel bearing 92.7° (osm main-line axis within 450 m)

OSM station: [Wien Hauptbahnhof (node/1839787470)](https://www.openstreetmap.org/node/1839787470) at 48.184988, 16.377939; name-match, 578 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/48.184988/16.377939), [Google Earth 3D](https://earth.google.com/web/@48.184988,16.377939,206a,1500d,35y,93h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/48.184988/16.377939), [Mapillary](https://www.mapillary.com/app/?lat=48.184988&lng=16.377939&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/48.184988/16.377939)

![2 km OSM map of Wien Hauptbahnhof](maps/wien-hbf.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -43 m along): about 423 m along the track × 211 m deep, footprint 50,777 m², 1 levels, roof many.
- **Platforms and canopies**: 58 platform features within 800 m (50 tagged covered or sheltered), 59 roof or canopy outlines within 600 m (roof shapes: flat, gabled, skillion). In game the platform is on the right.
- **First row (within 150 m)**: left: 15 buildings, median 21.5 m (roof, hotel); right: 12 buildings, median 21.5 m (roof, office).
- **Road pattern**: 22.3 km of road per km² (dense urban grid); main roads near the station: Südtiroler Platz, Wiedner Gürtel, Laxenburger Straße, Unterfahrung Südtiroler Platz, Prinz-Eugen-Straße.
- **Landmarks**: 12 Töne (artwork, 14 m); 12 Töne (artwork, 60 m); Ibis Wien Hauptbahnhof (hotel, 96 m); Novotel Wien Hauptbahnhof (hotel, 121 m).
- **Water**: Wien, Butterteich, Hochstrahlbrunnen.
- **Far ring (2–5 km)**: 0.2 % of its buildings are seen from the track (28 of 1050 tiles); the far skyline rises above the near one in 15 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 11 of 69 buildings of 40 m and taller are seen from the track; landmarks DC Tower 1 (26°, 5.8 km), Donauturm (21°, 6.6 km), Millennium Tower (6°, 6.2 km), DC Tower 2 (27°, 5.8 km); highest terrain silhouette 1.58° at bearing 302°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 8,946 (410) |
| Building cover | 35.3 % |
| Height or levels tagged | 69.9 % (median 5 levels, median 16 m, max 137 m) |
| Height spread | 0-6 m: 360, 6-12 m: 586, 12-20 m: 3767, 20-40 m: 1519, 40-80 m: 16, 80+ m: 2 |
| Roof shapes (18.7 % tagged) | gabled 54.4 %, flat 25.2 %, hipped 8 %, double_saltbox 3.7 %, gambrel 1.7 %, skillion 1.4 % |
| Building types | apartments 60.8 %, yes 26.8 %, roof 1.6 %, retail 1.5 %, office 1 %, service 0.9 %, residential 0.8 %, industrial 0.6 % |
| Materials / colours | brick (44), glass (17), plaster (4), wood (2), concrete (1), white (9), grey (8), lightyellow (8), teal (3), beige (3) |
| Roads | 280.8 km, 22.3 km/km² (main roads 6.18 km/km²) |
| Rail | tram 48.86 km, rail 26.55 km, rail:yard 25.53 km, subway 17.7 km, rail:siding 7.92 km |
| Land use | residential 60.1 %, park 13.8 %, unmapped 7.1 %, commercial 4.6 %, civic 3.2 %, industrial 2.9 %, railway 2.9 % |
| Platforms / canopies / landmarks | 58 / 59 / 2227 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 410 | 0.34 | 80.2 % | 12.9 % | 12,725 | 12 |
| B 0.5–2 km massing | 8,536 | 4.15 | 69.4 % | 2.8 % | 156,934 | 16 |
| C 2–5 km tiles (seen tiles only) | 50,551 | 17.15 | 44.9 % | 0.2 % | 1,050 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 69 | 0.14 | 100 % | 15.9 % | 110 | 1 |
| **Total** | | | | | **170,819** (28 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 2000 m along the track (no surface track at -2000, 1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 390.4 km of main road and 359.2 km of main line within 10 km; land use residential 31.5 %, farmland 23.5 %, park 9.1 %, forest 8.2 %, unmapped 6.6 %.

Far landmarks: the one (building:apartments, 2.7 km); Praterturm (tower, 3.7 km); HELIO TOWER (building:apartments, 2.6 km); Delugan-Meissl-Tower (building:apartments, 3.1 km); Hoch Zwei (OMV) (building:commercial, 4.2 km); Uniqa Tower (building:office, 3.1 km).

## Gaps in OSM

- Station building has no material or colour tags.
- Roof shape tagged on only 19 % of buildings.

## References

Collected 2026-12-15. Sources: wikidata ok, commons ok (38), panoramax ok (10), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (6), manual ok (0). Links only; nothing is copied into the repo.

Wikidata [Q697300](https://www.wikidata.org/wiki/Q697300), [Wikipedia](https://en.wikipedia.org/wiki/Wien_Hauptbahnhof), opened 2015.

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [Wien - Favoriten - Hauptbahnhof - 2025 05 07-1.jpg](https://commons.wikimedia.org/wiki/File:Wien_-_Favoriten_-_Hauptbahnhof_-_2025_05_07-1.jpg) | CC BY-SA 4.0 | Eweht | 2025-05-07 | – |
| exterior | [D 40147 "Hortobágy" Wien - Lviv (46169694052).jpg](https://commons.wikimedia.org/wiki/File:D_40147_%22Hortob%C3%A1gy%22_Wien_-_Lviv_(46169694052).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-12-06 | 51 m |
| exterior | [D 40147 "Hortobágy" Wien - Lviv (45912417942).jpg](https://commons.wikimedia.org/wiki/File:D_40147_%22Hortob%C3%A1gy%22_Wien_-_Lviv_(45912417942).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-11-16 | 90 m |
| exterior | [D 40147 "Hortobágy" Wien - Lviv (31022764027).jpg](https://commons.wikimedia.org/wiki/File:D_40147_%22Hortob%C3%A1gy%22_Wien_-_Lviv_(31022764027).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-11-16 | 90 m |
| exterior | [D 40147 "Hortobágy" Wien - Lviv (44145178980).jpg](https://commons.wikimedia.org/wiki/File:D_40147_%22Hortob%C3%A1gy%22_Wien_-_Lviv_(44145178980).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-11-16 | 90 m |
| exterior | [D 40147 "Hortobágy" Wien - Lviv (44403203880).jpg](https://commons.wikimedia.org/wiki/File:D_40147_%22Hortob%C3%A1gy%22_Wien_-_Lviv_(44403203880).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-12-06 | 94 m |
| platform | [Wien-Hauptbahnhof-Bahnsteig-Entwerter.jpg](https://commons.wikimedia.org/wiki/File:Wien-Hauptbahnhof-Bahnsteig-Entwerter.jpg) | CC BY-SA 4.0 | Asurnipal | 2018-05-11 | 135 m |
| platform | [Gleisplan Wien Hauptbahnhof.png](https://commons.wikimedia.org/wiki/File:Gleisplan_Wien_Hauptbahnhof.png) | CC BY-SA 4.0 | Domser ; Daten: OpenStreetMap.org | 2019-06-24 | – |
| platform | [Gleisplan Wien Meidling Hauptbahnhof.png](https://commons.wikimedia.org/wiki/File:Gleisplan_Wien_Meidling_Hauptbahnhof.png) | CC BY-SA 4.0 | Domser | 2023-12-19 | – |
| platform | [Platform 7 at Wien Hauptbahnhof November 2024.jpg](https://commons.wikimedia.org/wiki/File:Platform_7_at_Wien_Hauptbahnhof_November_2024.jpg) | CC0 | Nick-D | 2024-11-01 | – |
| platform | [Wien Hbf Wartebereich.JPG](https://commons.wikimedia.org/wiki/File:Wien_Hbf_Wartebereich.JPG) | CC BY-SA 3.0 | ÖBB399 | 2012-12-27 | – |
| platform | [Arsenaltunnel Neu Ostportal.jpg](https://commons.wikimedia.org/wiki/File:Arsenaltunnel_Neu_Ostportal.jpg) | CC BY-SA 4.0 | Linie29 | Taken on 2 | 1337 m |
| interior | [Interior of Wien Hauptbahnhof.jpg](https://commons.wikimedia.org/wiki/File:Interior_of_Wien_Hauptbahnhof.jpg) | CC BY-SA 4.0 | JIP | 2016-06-30 | – |
| interior | [Tunnel inside the Südtiroler Platz underground station.jpg](https://commons.wikimedia.org/wiki/File:Tunnel_inside_the_S%C3%BCdtiroler_Platz_underground_station.jpg) | CC BY-SA 4.0 | MarinaBaranova | 2024-04-01 | – |
| interior | [D 40147 "Hortobágy" Wien - Lviv (45961718091).jpg](https://commons.wikimedia.org/wiki/File:D_40147_%22Hortob%C3%A1gy%22_Wien_-_Lviv_(45961718091).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-11-16 | 61 m |
| interior | [D 40147 "Hortobágy" Wien - Lviv (31281389817).jpg](https://commons.wikimedia.org/wiki/File:D_40147_%22Hortob%C3%A1gy%22_Wien_-_Lviv_(31281389817).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-12-06 | 122 m |
| interior | [Aspangbahn 17 20 35 070000.jpeg](https://commons.wikimedia.org/wiki/File:Aspangbahn_17_20_35_070000.jpeg) | CC BY-SA 4.0 | Robot8A | 2022-08-06 | – |
| interior | [Sleeping cabin interior Siemens Viaggio Next Level ÖBB nightjet 2023-12 - 16.jpg](https://commons.wikimedia.org/wiki/File:Sleeping_cabin_interior_Siemens_Viaggio_Next_Level_%C3%96BB_nightjet_2023-12_-_16.jpg) | CC0 | TheFrog001 | 2023-12-16 | – |
| street | [Wien-wiener-linien-sl-d-950619.jpg](https://commons.wikimedia.org/wiki/File:Wien-wiener-linien-sl-d-950619.jpg) | Attribution | Kurt Rasmussen | 2016-03-20 | 575 m |
| street | [Wien-wiener-linien-sl-d-969034.jpg](https://commons.wikimedia.org/wiki/File:Wien-wiener-linien-sl-d-969034.jpg) | Attribution | Kurt Rasmussen | 2016-07-27 | 575 m |
| street | [Wien-wiener-linien-sl-d-969033.jpg](https://commons.wikimedia.org/wiki/File:Wien-wiener-linien-sl-d-969033.jpg) | Attribution | Kurt Rasmussen | 2016-07-27 | 575 m |
| street | [Escalators at Südtiroler Platz-Hauptbahnhof metro station Flickr - d26b73.jpg](https://commons.wikimedia.org/wiki/File:Escalators_at_S%C3%BCdtiroler_Platz-Hauptbahnhof_metro_station_Flickr_-_d26b73.jpg) | CC BY 2.0 | d26b73 from Vienna, Austria | Taken on 1 | – |
| street | [Leaving the frame - Flickr - d26b73.jpg](https://commons.wikimedia.org/wiki/File:Leaving_the_frame_-_Flickr_-_d26b73.jpg) | CC BY 2.0 | d26b73 from Vienna, Austria | Taken on 2 | – |
| street | [Wiedner Gürtel, Vienna.jpg](https://commons.wikimedia.org/wiki/File:Wiedner_G%C3%BCrtel,_Vienna.jpg) | CC BY-SA 4.0 | Herzi Pinki | 2022-07-13 | – |
| aerial | [Vienna aerial new Hauptbahnhof 2aug14 - 3 (15102397411).jpg](https://commons.wikimedia.org/wiki/File:Vienna_aerial_new_Hauptbahnhof_2aug14_-_3_(15102397411).jpg) | CC BY-SA 2.0 | Andrew Nash from Vienna, Austria | 2014-08-02 | 121 m |
| aerial | [Vienna aerial Arsenal 2aug14 - 3 (15105028512).jpg](https://commons.wikimedia.org/wiki/File:Vienna_aerial_Arsenal_2aug14_-_3_(15105028512).jpg) | CC BY-SA 2.0 | Andrew Nash from Vienna, Austria | 2014-08-02 | 1056 m |
| aerial | [Arsenalsteg from Arsenal.jpg](https://commons.wikimedia.org/wiki/File:Arsenalsteg_from_Arsenal.jpg) | CC BY 3.0 | Herbert Ortner | 2012-01-21 | 1099 m |
| aerial | [Vienna aerial Belvedere 2aug14 - 3 (14918711879).jpg](https://commons.wikimedia.org/wiki/File:Vienna_aerial_Belvedere_2aug14_-_3_(14918711879).jpg) | CC BY-SA 2.0 | Andrew Nash from Vienna, Austria | 2014-08-02 | – |
| aerial | [Vienna - aerial photograph 07.jpg](https://commons.wikimedia.org/wiki/File:Vienna_-_aerial_photograph_07.jpg) | CC BY-SA 4.0 | Remi Mathis | 2019-09-11 | – |
| aerial | [Arsenal Vienna 2013 (1).JPG](https://commons.wikimedia.org/wiki/File:Arsenal_Vienna_2013_(1).JPG) | CC BY-SA 3.0 | Gryffindor | 2013-08-23 | 1824 m |
| landmark | [Erste Campus 2014 001.jpg](https://commons.wikimedia.org/wiki/File:Erste_Campus_2014_001.jpg) | CC BY-SA 4.0 | Linie29 | 2014-09-29 | 95 m |
| landmark | [Erste Campus 2014 002.jpg](https://commons.wikimedia.org/wiki/File:Erste_Campus_2014_002.jpg) | CC BY-SA 4.0 | Linie29 | 2014-09-29 | 126 m |
| area | [RJ 78 Wien - Breclav (29752910887).jpg](https://commons.wikimedia.org/wiki/File:RJ_78_Wien_-_Breclav_(29752910887).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-09-14 | 67 m |
| area | [RJ 78 Wien - Breclav (29752905417).jpg](https://commons.wikimedia.org/wiki/File:RJ_78_Wien_-_Breclav_(29752905417).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-09-14 | 67 m |
| area | [EC 147 D 40147 "Hortobágy" Wien - Lviv (44689663581).jpg](https://commons.wikimedia.org/wiki/File:EC_147_D_40147_%22Hortob%C3%A1gy%22_Wien_-_Lviv_(44689663581).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-09-05 | 118 m |
| rolling-stock | [Screen showing EC 149 Wien-Záhony + D 40149 Wien-Kyiv, image 2.jpg](https://commons.wikimedia.org/wiki/File:Screen_showing_EC_149_Wien-Z%C3%A1hony_%2B_D_40149_Wien-Kyiv,_image_2.jpg) | CC BY-SA 4.0 | Robot8A | 2022-06-17 | – |
| rolling-stock | [Screen showing EC 149 Wien-Záhony + D 40149 Wien-Kyiv, image 1.jpg](https://commons.wikimedia.org/wiki/File:Screen_showing_EC_149_Wien-Z%C3%A1hony_%2B_D_40149_Wien-Kyiv,_image_1.jpg) | CC BY-SA 4.0 | Robot8A | 2022-06-17 | – |
| rolling-stock | [21.09.22 Wien Hbf 383104 (52436762329).jpg](https://commons.wikimedia.org/wiki/File:21.09.22_Wien_Hbf_383104_(52436762329).jpg) | CC BY-SA 2.0 | Phil Richards from London, UK | 2022-09-21 | – |

### Street level

| Source | Image | Licence | Date | Heading | 360° | Distance / shows |
| --- | --- | --- | --- | --- | --- | --- |
| panoramax | [98d4c4d2](https://api.panoramax.xyz/#focus=pic&pic=98d4c4d2-63d4-4297-b512-f57abe9a178a) | CC-BY-SA-4.0 | 2025-07-01 | 50 | yes | 14 m |
| panoramax | [62a538c8](https://api.panoramax.xyz/#focus=pic&pic=62a538c8-9ecf-4495-9f57-875269f50ad9) | CC-BY-SA-4.0 | 2025-07-01 | 15 | yes | 26 m |
| panoramax | [ba80bba6](https://api.panoramax.xyz/#focus=pic&pic=ba80bba6-a1fb-448e-b6fb-3b0417fb7387) | CC-BY-SA-4.0 | 2025-04-16 | 36 | yes | 50 m |
| panoramax | [c2c6805f](https://api.panoramax.xyz/#focus=pic&pic=c2c6805f-0272-4f85-a2d4-4268509e4d43) | CC-BY-SA-4.0 | 2022-06-17 | 279 | – | 55 m |
| panoramax | [b0be42aa](https://api.panoramax.xyz/#focus=pic&pic=b0be42aa-d677-47dc-b529-ce5fba6b8ad1) | CC-BY-SA-4.0 | 2022-06-17 | 275 | – | 56 m |
| panoramax | [0aea6e8e](https://api.panoramax.xyz/#focus=pic&pic=0aea6e8e-b008-4989-8a76-a649e65858ec) | CC-BY-SA-4.0 | 2025-04-16 | 36 | yes | 58 m |
| panoramax | [44408776](https://api.panoramax.xyz/#focus=pic&pic=44408776-465c-439e-8ce5-f8e9a7b7198e) | CC-BY-SA-4.0 | 2025-09-11 | 0 | yes | 59 m |
| panoramax | [8bc49bbc](https://api.panoramax.xyz/#focus=pic&pic=8bc49bbc-ca5f-4e4b-9842-d15b37fd6c35) | CC-BY-SA-4.0 | 2025-09-11 | 156 | yes | 59 m |
| panoramax | [4bb2ef60](https://api.panoramax.xyz/#focus=pic&pic=4bb2ef60-4e1c-4b61-ba56-70f28f42f183) | CC-BY-SA-4.0 | 2025-09-11 | 156 | yes | 61 m |
| panoramax | [1eb0a84d](https://api.panoramax.xyz/#focus=pic&pic=1eb0a84d-578b-4ed3-a194-5faf137e0e1e) | CC-BY-SA-4.0 | 2025-03-18 | 189 | yes | 62 m |

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| cab-ride | [Cab Ride Wien (Vienna) - Salzburg (part of ÖBB-Westbahn, Austria) train driver's view in 4K](https://www.youtube.com/watch?v=unAOJiEviCo) | [1:23](https://www.youtube.com/watch?v=unAOJiEviCo&t=83s) chapter: WIEN (VIENNA) HBF; [3:42](https://www.youtube.com/watch?v=unAOJiEviCo&t=222s) chapter: WIEN MATZEINDORFER PLATZ STATION; [5:00](https://www.youtube.com/watch?v=unAOJiEviCo&t=300s) chapter: WIEN MEIDLING | 2:28:24 | YouTube standard licence (link only) | 2y ago |
| cab-ride | [Führerstandsmitfahrt / Cab Ride Neusiedl am See - Wien Hauptbahnhof 4124 [Österreich, Austria]](https://www.youtube.com/watch?v=RHFSeNrqvLs) | [34:43](https://www.youtube.com/watch?v=RHFSeNrqvLs&t=2083s) arrival: last 5 minutes into the station (inferred from the title) | 39:43 | YouTube standard licence (link only) | 6y ago |
| walking | [Vienna Main Station (Wien Hbf), Walking Tour \| 4k](https://www.youtube.com/watch?v=g-5wz6-vt4I) | [0:00](https://www.youtube.com/watch?v=g-5wz6-vt4I&t=0s) whole video (no chapter names the station) | 15:04 | YouTube standard licence (link only) | 5y ago |
| walking | [Wien Hauptbahnhof, Vienna Central Station Walk 🇦🇹 Austria ](https://www.youtube.com/watch?v=-YGcE1Xt5JE) | [0:00](https://www.youtube.com/watch?v=-YGcE1Xt5JE&t=0s) whole video (no chapter names the station) | 6:09 | YouTube standard licence (link only) | 8mo ago |
| drone | [[4K] Best of VIENNA 2026 🇦🇹 WIEN Drone Drohne \| 1 Hour Aerial of the capital of AUSTRIA Österreich](https://www.youtube.com/watch?v=sVJxcUEGe9s) | [0:00](https://www.youtube.com/watch?v=sVJxcUEGe9s&t=0s) whole video (no chapter names the station) | 1:00:01 | YouTube standard licence (link only) | 2y ago |
| drone | [VIENNA WIEN 🇦🇹 4K Drone Drohne \| AUSTRIA Österreich \| Extended Version](https://www.youtube.com/watch?v=wIpQXZg5sio) | [0:00](https://www.youtube.com/watch?v=wIpQXZg5sio&t=0s) whole video (no chapter names the station) | 10:04 | YouTube standard licence (link only) | 5y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [Wien Dachmodell LOD2 (Stadt Wien 3D city model)](https://www.wien.gv.at/stadtentwicklung/stadtvermessung/geodaten/dachmodell/produkt-lod2.html) | CC BY 4.0, Stadt Wien | LOD2.1 generalised roofs (the Baukörpermodell is LOD1.4) | geometry may be used with attribution |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Franz Viehböck's Sokol Space Suit](https://sketchfab.com/3d-models/none-a2d679620a254660b12c7274de9bfc07) | CC Attribution-NonCommercial | 2021-09-02 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Ernst-Happel-Stadion](https://sketchfab.com/3d-models/none-01f6467aef2c4eec9cce2c9b943e5d06) | CC Attribution | 2025-12-31 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Mozart Burggarten Wien](https://sketchfab.com/3d-models/none-2070f9b6eb174c87b95edb9bd4149b91) | Editorial | 2017-08-07 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Greif Wien](https://sketchfab.com/3d-models/none-547fa36afd59448dadc1553c2d27bca4) | CC Attribution | 2024-02-03 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Wien AR - FestSaal room](https://sketchfab.com/3d-models/none-ac51cd0c6c4749989b70101a9ad5c0ed) | Standard (view only; no licence label) | 2020-09-18 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Wien_Twin Towers](https://sketchfab.com/3d-models/none-70235192424a432d9755da7c4097f2b4) | CC Attribution | 2017-08-30 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Armor - Kostümharnisch - KHM Wien (***)](https://sketchfab.com/3d-models/none-405532d6206a441a93f366c407a62638) | Standard (view only; no licence label) | 2022-09-28 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Helmet - Fuchshelm - KHM Wien (***)](https://sketchfab.com/3d-models/none-36a35e40bdc54bf38b40d67f6aa0c1f3) | Standard (view only; no licence label) | 2022-09-27 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Terror Bird (NHMW-GEO-2012/0007/0001)](https://sketchfab.com/3d-models/none-5847cc0ce8584b26a40056491bc618ca) | CC Attribution-NonCommercial | 2021-04-16 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Plateosaurus Skeleton](https://sketchfab.com/3d-models/none-80683eb568cc46caac0649e395fa5a1b) | CC Attribution-NonCommercial | 2022-07-15 | reference only unless the licence is CC |


Splat search (2026-12-15): web search for public Gaussian splats or NeRFs of this station and its 10 km surroundings found none; only professional laser-scan projects, which are not open. Recheck Polycam, Luma and Sketchfab by hand before the art pass.

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/wien-hbf.json](osm/wien-hbf.json), [ring B massing](osm/wien-hbf.massing.json.gz).
