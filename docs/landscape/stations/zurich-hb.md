# 001 · Zürich HB

Switzerland · region `alps` · tier hub · style `swiss-gleishalle` · platform left in game · travel bearing 111.8° (osm main-line axis within 450 m)

OSM station: [Zürich Hauptbahnhof (node/1236383343)](https://www.openstreetmap.org/node/1236383343) at 47.378101, 8.539364; name-match, 217 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.378101/8.539364), [Google Earth 3D](https://earth.google.com/web/@47.378101,8.539364,408a,1500d,35y,112h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/47.378101/8.539364), [Mapillary](https://www.mapillary.com/app/?lat=47.378101&lng=8.539364&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/47.378101/8.539364)

![2 km OSM map of Zürich HB](maps/zurich-hb.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 87 m along): about 165 m along the track × 145 m deep, footprint 19,115 m², 20 m high, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 60 platform features within 800 m (55 tagged covered or sheltered), 40 roof or canopy outlines within 600 m (roof shapes: flat). In game the platform is on the left.
- **First row (within 150 m)**: left: 5 buildings, median 3.2 m (kiosk, commercial); right: 19 buildings, median 15 m (commercial, roof).
- **Road pattern**: 26.1 km of road per km² (dense urban grid); main roads near the station: Gessnerbrücke, Bahnhofquai, Museumstrasse, Sihlquai, Bahnhofbrücke.
- **Landmarks**: Bahnhofkirche (worship:christian, 70 m); Alfred Escher-Statue (memorial, 117 m); Landesmuseum (museum, 129 m); Hotel Schweizerhof (building:hotel, 142 m).
- **Water**: Schanzengraben, Oberwasserkanal, Resiweiher.
- **Far ring (2–5 km)**: 3.2 % of its buildings are seen from the track (146 of 868 tiles); the far skyline rises above the near one in 40 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 43 buildings of 40 m and taller are seen from the track; landmarks Jabee Tower (63°, 5.1 km), Kirche Zollikon (149°, 5.2 km), Aussichtsturm Hardwald (35°, 7.9 km), Katholische Kirche Adliswil (190°, 7.3 km); highest terrain silhouette 7.94° at bearing 56°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 12,873 (561) |
| Building cover | 26.8 % |
| Height or levels tagged | 26.2 % (median 4 levels, median 14.4 m, max 126 m) |
| Height spread | 0-6 m: 167, 6-12 m: 771, 12-20 m: 2192, 20-40 m: 230, 40-80 m: 17, 80+ m: 2 |
| Roof shapes (8.5 % tagged) | gabled 31.3 %, flat 28.9 %, hipped 14.2 %, quadruple_saltbox 8.9 %, mansard 5.7 %, gambrel 2.6 % |
| Building types | yes 46.4 %, apartments 30.7 %, residential 4.7 %, commercial 3.2 %, roof 3 %, office 2.5 %, retail 1.1 %, school 1 % |
| Materials / colours | brick (11), plaster (8), concrete (6), sandstone (2), wood (2), grey (11), #ffe0a0 (5), beige (4), #757A78 (3), #d14836 (3) |
| Roads | 328.5 km, 26.1 km/km² (main roads 6.21 km/km²) |
| Rail | rail 67 km, tram 64.72 km, rail:yard 35.24 km, tram:yard 6.02 km, tram:siding 3.84 km |
| Land use | residential 59.1 %, unmapped 10.3 %, water 6.6 %, park 5.4 %, civic 4.1 %, railway 3.9 %, commercial 3.4 % |
| Platforms / canopies / landmarks | 60 / 40 / 778 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 561 | 0.28 | 47.1 % | 20.9 % | 11,198 | 12 |
| B 0.5–2 km massing | 12,312 | 3.11 | 25.3 % | 7.7 % | 150,933 | 16 |
| C 2–5 km tiles (seen tiles only) | 33,007 | 8.02 | 38.1 % | 3.2 % | 5,330 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 43 | 0.05 | 100 % | 2.3 % | 10 | 1 |
| **Total** | | | | | **167,471** (27.5 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0 m along the track (no surface track at 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 252.1 km of main road and 352.8 km of main line within 10 km; land use forest 24 %, farmland 22.4 %, residential 20 %, unmapped 13.8 %, water 8.9 %.

Far landmarks: Fernsehturm Uetliberg (tower, 4.7 km); Quadro Tower (building:commercial, 4.1 km); Uetliberg-Turm (tower, 4.8 km); building:apartments (building:apartments, 3.5 km); building:office (building:office, 4.3 km); Aussichtsturm Oerlikon (Blauer Turm) (tower, 4.1 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 26 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 8 % of buildings.

## References

Collected 2026-12-15. Sources: wikidata ok, commons ok (37), panoramax ok (10), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (6), manual ok (0). Links only; nothing is copied into the repo.

Wikidata [Q224494](https://www.wikidata.org/wiki/Q224494), [Wikipedia](https://en.wikipedia.org/wiki/Z%C3%BCrich_Hauptbahnhof), opened 1847.

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [Zuerich Hauptbahnhof-2.jpg](https://commons.wikimedia.org/wiki/File:Zuerich_Hauptbahnhof-2.jpg) | CC BY-SA 3.0 | Ikiwaner | 2005-07-05 | – |
| exterior | [Bahnhof- railway station Zurich by Night - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Bahnhof-_railway_station_Zurich_by_Night_-_panoramio.jpg) | CC BY-SA 3.0 | Tony Badwy | Taken on 6 | 9 m |
| exterior | [Hauptbahnhof Zürich - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Hauptbahnhof_Z%C3%BCrich_-_panoramio.jpg) | CC BY-SA 3.0 | gertrudis2010 | 4 May 2015 | 29 m |
| exterior | [Bahnhof Apotheke - Railway pharmacy - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Bahnhof_Apotheke_-_Railway_pharmacy_-_panoramio.jpg) | CC BY-SA 3.0 | Tony Badwy | 9 October  | 67 m |
| exterior | [Hauptbahnhof Zürich Zurich Dach Walk.jpg](https://commons.wikimedia.org/wiki/File:Hauptbahnhof_Z%C3%BCrich_Zurich_Dach_Walk.jpg) | CC BY-SA 4.0 | FreeclimbZurich | 2015-06-22 | 85 m |
| exterior | [It's all double Dutch to me. (14632816869).jpg](https://commons.wikimedia.org/wiki/File:It%27s_all_double_Dutch_to_me._(14632816869).jpg) | CC BY 2.0 | Thomas8047 | 2014-08-03 | 167 m |
| platform | [Feel Old (33402401).jpeg](https://commons.wikimedia.org/wiki/File:Feel_Old_(33402401).jpeg) | CC BY 3.0 | Liliana | 8 April 20 | 1051 m |
| platform | [SBB Gleise Zürich.jpg](https://commons.wikimedia.org/wiki/File:SBB_Gleise_Z%C3%BCrich.jpg) | CC BY-SA 4.0 | Johannfrankbodo | 2020-09-26 | – |
| platform | [Gleishalle und einen Teil des Vorbahnhofs.jpg](https://commons.wikimedia.org/wiki/File:Gleishalle_und_einen_Teil_des_Vorbahnhofs.jpg) | CC BY-SA 4.0 | Reustli | 2023-03-16 | – |
| platform | [IC8 to Brig, on Zürich HB Track 32C.jpg](https://commons.wikimedia.org/wiki/File:IC8_to_Brig,_on_Z%C3%BCrich_HB_Track_32C.jpg) | CC BY-SA 4.0 | OpenCatMap | Taken on 2 | – |
| platform | [20190415BrunnenHB Gleis4westlSihl.jpg](https://commons.wikimedia.org/wiki/File:20190415BrunnenHB_Gleis4westlSihl.jpg) | CC BY-SA 4.0 | Ralfhauser | 2019-04-15 | – |
| platform | [20190415 Brunnen HB Zuerich Gleis16 17oestlich Sihl.jpg](https://commons.wikimedia.org/wiki/File:20190415_Brunnen_HB_Zuerich_Gleis16_17oestlich_Sihl.jpg) | CC BY-SA 4.0 | Ralfhauser | 2019-04-15 | – |
| interior | [Curych, 2017 (42).jpg](https://commons.wikimedia.org/wiki/File:Curych,_2017_(42).jpg) | CC BY-SA 4.0 | Draceane | 2017-08-24 | – |
| interior | [Exhibition view – “Swiss Story” by Honys Torres at ARTBOX.PROJECT Zürich 5.0 (2023).jpg](https://commons.wikimedia.org/wiki/File:Exhibition_view_%E2%80%93_%E2%80%9CSwiss_Story%E2%80%9D_by_Honys_Torres_at_ARTBOX.PROJECT_Z%C3%BCrich_5.0_(2023).jpg) | CC BY 4.0 | HonysTorresArt | 2023-09-06 | – |
| interior | [Exhibition view – ARTBOX.PROJECT Zürich 5.0 (2023).jpg](https://commons.wikimedia.org/wiki/File:Exhibition_view_%E2%80%93_ARTBOX.PROJECT_Z%C3%BCrich_5.0_(2023).jpg) | CC BY 4.0 | HonysTorresArt | 2023-09-09 | – |
| interior | [Hauptbahnhof Zürich - Haupthalle 2018-09-05 14-22-48.jpg](https://commons.wikimedia.org/wiki/File:Hauptbahnhof_Z%C3%BCrich_-_Haupthalle_2018-09-05_14-22-48.jpg) | CC BY-SA 4.0 | Roland zh | 2018-09-05 | 23 m |
| interior | [Hauptbahnhof Zürich - l'ange protecteur (Niki de Saint Phalle) 2012-08-26 18-31-06 ShiftN.jpg](https://commons.wikimedia.org/wiki/File:Hauptbahnhof_Z%C3%BCrich_-_l%27ange_protecteur_(Niki_de_Saint_Phalle)_2012-08-26_18-31-06_ShiftN.jpg) | CC BY-SA 3.0 | Niki de Saint Phalle | 26 August  | 53 m |
| interior | [10 Jahre SRZ - Schutz & Rettung Zürich - HB Haupthalle 2011-05-14 17-14-44 ShiftN.jpg](https://commons.wikimedia.org/wiki/File:10_Jahre_SRZ_-_Schutz_%26_Rettung_Z%C3%BCrich_-_HB_Haupthalle_2011-05-14_17-14-44_ShiftN.jpg) | CC BY-SA 3.0 | Roland zh | 2011-05-14 | 88 m |
| street | [Bahnhof Zurich EINGANG - Railway station Entrance Direction Bahnhofstrasse - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Bahnhof_Zurich_EINGANG_-_Railway_station_Entrance_Direction_Bahnhofstrasse_-_panoramio.jpg) | CC BY-SA 3.0 | Tony Badwy | 9 October  | 72 m |
| street | [Bahnhofstrasse Hauptbahnhof Dach.jpg](https://commons.wikimedia.org/wiki/File:Bahnhofstrasse_Hauptbahnhof_Dach.jpg) | CC BY-SA 4.0 | FreeclimbZurich | 2016-10-06 | – |
| street | [Sandi Morris 20260826 162916 (1) Sandi Morris.jpg](https://commons.wikimedia.org/wiki/File:Sandi_Morris_20260826_162916_(1)_Sandi_Morris.jpg) | CC BY-SA 4.0 | Peter Arnold | 2026-08-26 | – |
| street | [Zentralbibliothek Zürich - Alfred-Escher-Denkmal am Bahnhofplatz in Zürich - 991113782629705501.jpg](https://commons.wikimedia.org/wiki/File:Zentralbibliothek_Z%C3%BCrich_-_Alfred-Escher-Denkmal_am_Bahnhofplatz_in_Z%C3%BCrich_-_991113782629705501.jpg) | Public domain | placeholder for "somevalue" | 1891 | – |
| street | [Sandi Morris (USA) 20260826 160658 Sandi Morris.jpg](https://commons.wikimedia.org/wiki/File:Sandi_Morris_(USA)_20260826_160658_Sandi_Morris.jpg) | CC BY-SA 4.0 | Peter Arnold | 2026-08-26 | – |
| street | [Alfred Escher - Hauptbahnhof-Bahnhofplatz - Bahnhofstrasse Zürich 2010-12-04 17-13-28 ShiftN.jpg](https://commons.wikimedia.org/wiki/File:Alfred_Escher_-_Hauptbahnhof-Bahnhofplatz_-_Bahnhofstrasse_Z%C3%BCrich_2010-12-04_17-13-28_ShiftN.jpg) | CC BY-SA 3.0 | Roland zh | 2010-12-04 | 131 m |
| aerial | [Aerial photograph of Zürich 05.jpg](https://commons.wikimedia.org/wiki/File:Aerial_photograph_of_Z%C3%BCrich_05.jpg) | CC BY 4.0 | Olivier Cleynen | 2020-12-28 | – |
| aerial | [CH-NB Photoglob-Wehrli EAD-WEHR-32024-A.tiff](https://commons.wikimedia.org/wiki/File:CH-NB_Photoglob-Wehrli_EAD-WEHR-32024-A.tiff) | Public domain | Eduard Spelterini | from 1893  | – |
| aerial | [ETH-BIB-Zürich-LBS H1-022102.tif](https://commons.wikimedia.org/wiki/File:ETH-BIB-Z%C3%BCrich-LBS_H1-022102.tif) | CC BY-SA 4.0 | Werner Friedli | 19 June 19 | – |
| aerial | [ETH-BIB-Zürich-LBS H1-022103.tif](https://commons.wikimedia.org/wiki/File:ETH-BIB-Z%C3%BCrich-LBS_H1-022103.tif) | CC BY-SA 4.0 | Werner Friedli | 19 June 19 | – |
| aerial | [ETH-BIB Com FC24-8004-0049 Zuerich HB Sihlpost 181090.jpg](https://commons.wikimedia.org/wiki/File:ETH-BIB_Com_FC24-8004-0049_Zuerich_HB_Sihlpost_181090.jpg) | CC BY-SA 4.0 | Comet Photo AG (Zürich) | 1990-10-18 | – |
| aerial | [CH-NB Photoglob-Wehrli EAD-WEHR-32026-A.tiff](https://commons.wikimedia.org/wiki/File:CH-NB_Photoglob-Wehrli_EAD-WEHR-32026-A.tiff) | Public domain | Eduard Spelterini | 1903 date  | – |
| skyline | [View from Hardbrücke.jpg](https://commons.wikimedia.org/wiki/File:View_from_Hardbr%C3%BCcke.jpg) | CC BY-SA 4.0 | Shootzurich | 2017-08-15 | – |
| area | [2011 news kiosk Zurich 5696004915.jpg](https://commons.wikimedia.org/wiki/File:2011_news_kiosk_Zurich_5696004915.jpg) | CC BY 2.0 | Thomas Leuthard from Zug, Switzerland | 2011-05-06 | 32 m |
| area | [SBB Giruno by Stadler (46959789505).jpg](https://commons.wikimedia.org/wiki/File:SBB_Giruno_by_Stadler_(46959789505).jpg) | CC BY 2.0 | Kecko from Rural area of Eastern Switzerland | 2019-05-08 | 37 m |
| area | [Christmas is approaching. (15836714672).jpg](https://commons.wikimedia.org/wiki/File:Christmas_is_approaching._(15836714672).jpg) | CC BY 2.0 | Thomas8047 | 2014-11-20 | 44 m |
| rolling-stock | [TGV and ICE (1).jpg](https://commons.wikimedia.org/wiki/File:TGV_and_ICE_(1).jpg) | CC BY 2.0 | ForsterFoto | 2007-09-08 | 31 m |
| rolling-stock | [1 FFS BDt 50 85 82-33 921-6 Zuerich HB 090417 ICE 4 Zue-Ffm.jpg](https://commons.wikimedia.org/wiki/File:1_FFS_BDt_50_85_82-33_921-6_Zuerich_HB_090417_ICE_4_Zue-Ffm.jpg) | CC BY-SA 4.0 | NAC | 2017-04-09 | – |
| rolling-stock | [2008-07-26 Locomotive at Zürich Hauptbahnhof.jpg](https://commons.wikimedia.org/wiki/File:2008-07-26_Locomotive_at_Z%C3%BCrich_Hauptbahnhof.jpg) | CC BY-SA 4.0 | Maksym Kozlenko | 2008-07-25 | – |

### Street level

| Source | Image | Licence | Date | Heading | 360° | Distance / shows |
| --- | --- | --- | --- | --- | --- | --- |
| panoramax | [c30a6e9e](https://api.panoramax.xyz/#focus=pic&pic=c30a6e9e-1af4-43b2-a58d-60cd1f99c2dd) | CC-BY-SA-4.0 | 2026-08-30 | 284 | yes | 73 m |
| panoramax | [b16554ed](https://api.panoramax.xyz/#focus=pic&pic=b16554ed-3d12-4864-a2f5-29f076210f8d) | CC-BY-SA-4.0 | 2026-08-30 | 282 | yes | 73 m |
| panoramax | [58269fe2](https://api.panoramax.xyz/#focus=pic&pic=58269fe2-1686-4539-9fc6-3f50bc0b7d73) | CC-BY-SA-4.0 | 2016-01-14 | 114 | – | 123 m |
| panoramax | [1be94c4f](https://api.panoramax.xyz/#focus=pic&pic=1be94c4f-00d9-4faa-b953-ae7c3b0a85e7) | CC-BY-SA-4.0 | 2016-01-14 | 114 | – | 128 m |
| panoramax | [3183f856](https://api.panoramax.xyz/#focus=pic&pic=3183f856-b609-495a-a93f-51f0cfe52c28) | CC-BY-SA-4.0 | 2016-01-14 | 289 | – | 140 m |
| panoramax | [75e221a3](https://api.panoramax.xyz/#focus=pic&pic=75e221a3-76fc-4ffc-8dc9-bd626fb8a675) | CC-BY-SA-4.0 | 2016-01-14 | 282 | – | 143 m |
| panoramax | [41095384](https://api.panoramax.xyz/#focus=pic&pic=41095384-7f8c-446b-bbdd-d5e9ca8493e3) | CC-BY-SA-4.0 | 2025-05-23 | 225 | – | 193 m |
| panoramax | [ba6f7220](https://api.panoramax.xyz/#focus=pic&pic=ba6f7220-0889-4c40-9739-3595e8f2cbf4) | CC-BY-SA-4.0 | 2025-05-23 | 270 | – | 193 m |
| panoramax | [0765175e](https://api.panoramax.xyz/#focus=pic&pic=0765175e-934f-4345-9b7b-15716d95d33e) | CC-BY-SA-4.0 | 2025-05-23 | 26 | – | 196 m |
| panoramax | [5813bc5e](https://api.panoramax.xyz/#focus=pic&pic=5813bc5e-b76d-4719-bece-a82528ee2ae9) | CC-BY-SA-4.0 | 2025-05-23 | 33 | – | 197 m |

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| cab-ride | [Freight Train Cab Ride \| Muttenz (Basel) → Glattbrugg (Zürich) (Switzerland, 2026) Driver's View 4K](https://www.youtube.com/watch?v=F1JZouhy7F4) | [1:44:35](https://www.youtube.com/watch?v=F1JZouhy7F4&t=6275s) arrival: last 5 minutes into the station (inferred from the title) | 1:49:35 | YouTube standard licence (link only) | 3mo ago |
| cab-ride | [Cab Ride Zürich HB→ Luzern via Thalwil (Switzerland, October 2025) driver's view 4K](https://www.youtube.com/watch?v=lPZwxU0pVd4) | [1:11](https://www.youtube.com/watch?v=lPZwxU0pVd4&t=71s) chapter: ZÜRICH HB | 40:29 | YouTube standard licence (link only) | 1y ago |
| walking | [Zürich Main Train Station 🇨🇭 \| Walking Tour Inside & Outside \| Switzerland 4K](https://www.youtube.com/watch?v=C6EP_BfKlyE) | [0:00](https://www.youtube.com/watch?v=C6EP_BfKlyE&t=0s) whole video (no chapter names the station) | 15:57 | YouTube standard licence (link only) | 3mo ago |
| walking | [Zürich Central Station 🇨🇭Walking Tour in 4K I Exploring the complete station 🚉](https://www.youtube.com/watch?v=REVSUiVArNc) | [0:00](https://www.youtube.com/watch?v=REVSUiVArNc&t=0s) whole video (no chapter names the station) | 52:11 | YouTube standard licence (link only) | 9mo ago |
| drone | [Zürich HB 🇨🇭 Zürich Hauptbahnhof / SBB Trainspotting Drone Station 🚉 Suisse Schweiz Switzerland 4K](https://www.youtube.com/watch?v=pPF-P_FLccM) | [0:00](https://www.youtube.com/watch?v=pPF-P_FLccM&t=0s) whole video (no chapter names the station) | 12:28 | YouTube standard licence (link only) | 1y ago |
| drone | [Zürich from above: a 15-minute flight](https://www.youtube.com/watch?v=UCinLEbWhIM) | [0:00](https://www.youtube.com/watch?v=UCinLEbWhIM&t=0s) whole video (no chapter names the station) | 14:58 | YouTube standard licence (link only) | 1y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [Stadt Zürich 3D roof model LoD2 (Bauten - Dachmodell 3D, CityGML)](https://ckan.opendata.swiss/dataset/bauten-dachmodell-3d) | Open Data Zürich (opendata.swiss: commercial use allowed, reference not required; city default CC0) | LoD2 | geometry may be used and derived from |
| open data | [swisstopo swissBUILDINGS3D 3.0 (Beta)](https://www.swisstopo.admin.ch/en/landscape-model-swissbuildings3d-3-0-beta) | swisstopo open government data terms (free use with source attribution) | LoD2-like roofs and facades | geometry may be used with attribution |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Wiedikon Bahnhof Graffiti](https://sketchfab.com/3d-models/none-ab5e5296832c409b9e1f005fea352030) | Standard (view only; no licence label) | 2015-04-16 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Stadionbrache Hardturm, Skatepark \| Sommer 2019](https://sketchfab.com/3d-models/none-1eb72be720b049489260486c676c95f8) | Standard (view only; no licence label) | 2020-03-31 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Stadionbrache Hardturm, Übersicht \| Sommer 2019](https://sketchfab.com/3d-models/none-d3d88f3e12fe44ed83a3ce23afd69f14) | Standard (view only; no licence label) | 2020-03-30 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Stadionbrache, Hardturm, Garten \| Sommer 2019](https://sketchfab.com/3d-models/none-7b0f762ee1b24cfa97620bd394e684c5) | Standard (view only; no licence label) | 2020-03-30 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Stadionbrache Hardturm \| Sommer 2019](https://sketchfab.com/3d-models/none-53d428d2b14742d3b29eaa1a5cfc8001) | Standard (view only; no licence label) | 2020-03-30 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Town Hall in Zurich, Switzerland](https://sketchfab.com/3d-models/none-dd766ebe92d240daa0bf4401e6785fd0) | CC Attribution | 2015-04-25 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Rathaus Zurich - No Mask](https://sketchfab.com/3d-models/none-50a89fa2878d47babc23b8e0cba174e9) | Standard (view only; no licence label) | 2015-04-24 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Spiegelgasse, Zürich](https://sketchfab.com/3d-models/none-9e7818c875b349ccb32ef146085d8ef8) | CC Attribution | 2020-12-07 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Augustinergasse, Zürich (CH)](https://sketchfab.com/3d-models/none-c0fce0a234074a09acac4ebe8cb872c9) | CC Attribution-NonCommercial-ShareAlike | 2023-05-02 | reference only unless the licence is CC |
| Sketchfab model | [Urban Garden in Opfikon (design proposal)](https://sketchfab.com/3d-models/none-3f1d17f2b9e84647ae3f9d6266e8d222) | Standard (view only; no licence label) | 2016-08-12 | reference only unless the licence is CC |


Splat search (2026-12-15): web search for public Gaussian splats or NeRFs of this station and its 10 km surroundings found none; only professional laser-scan projects, which are not open. Recheck Polycam, Luma and Sketchfab by hand before the art pass.

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/zurich-hb.json](osm/zurich-hb.json), [ring B massing](osm/zurich-hb.massing.json.gz).
