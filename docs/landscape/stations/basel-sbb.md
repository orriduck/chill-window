# 191 · Basel SBB

Switzerland · region `alps` · tier hub · style `swiss-gleishalle` · platform right in game · travel bearing 108° (osm main-line axis within 450 m)

OSM station: [Basel SBB (node/3080746011)](https://www.openstreetmap.org/node/3080746011) at 47.547623, 7.589642; name-match, 266 m from the route-table point. The stop sits on the nearest open-air track, 42.5 m to the right (way/1329759722). Views: [OSM](https://www.openstreetmap.org/#map=16/47.547623/7.589642), [Google Earth 3D](https://earth.google.com/web/@47.547623,7.589642,277a,1500d,35y,108h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/47.547623/7.589642), [Mapillary](https://www.mapillary.com/app/?lat=47.547623&lng=7.589642&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/47.547623/7.589642)

![2 km OSM map of Basel SBB](maps/basel-sbb.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -5 m along): about 319 m along the track × 77 m deep, footprint 9,381 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 69 platform features within 800 m (46 tagged covered or sheltered), 27 roof or canopy outlines within 600 m (roof shapes: flat). In game the platform is on the right.
- **First row (within 150 m)**: left: 29 buildings, median 8 m (yes, roof); right: 21 buildings, median 2.4 m (yes, roof).
- **Road pattern**: 19.2 km of road per km² (dense urban grid); main roads near the station: Nauenstrasse, Margarethenstrasse, Hochstrasse, Markthallenbrücke, Margarethenbrücke.
- **Landmarks**:  (building:hotel, 112 m);  (building:hotel, 122 m); Gaia (hotel, 126 m);  (building:hotel, 128 m).
- **Water**: Birsig, St. Alban-See, Quellsee.
- **Far ring (2–5 km)**: 1.5 % of its buildings are seen from the track (111 of 960 tiles); the far skyline rises above the near one in 5 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 3 of 10 buildings of 40 m and taller are seen from the track; landmarks Fernsehturm St. Chrischona (70°, 7.8 km), Gempenturm (151°, 8.8 km), building:retail (110°, 7.3 km), Mittlere Wartenberg (123°, 5.8 km); highest terrain silhouette 3.13° at bearing 148°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 14,714 (642) |
| Building cover | 25.9 % |
| Height or levels tagged | 12.9 % (median 4 levels, median 12.8 m, max 205 m) |
| Height spread | 0-6 m: 111, 6-12 m: 665, 12-20 m: 995, 20-40 m: 106, 40-80 m: 16, 80+ m: 4 |
| Roof shapes (4.3 % tagged) | gabled 37.7 %, flat 33.8 %, hipped 7.4 %, mansard 5 %, side_hipped 3.8 %, gambrel 3.2 % |
| Building types | yes 38.1 %, apartments 37.7 %, house 6.8 %, terrace 4.3 %, allotment_house 2.1 %, office 1.8 %, garage 1.3 %, retail 0.8 % |
| Materials / colours | copper_cladding (1), concrete (1), brick (1), metal (1), glass (1), tan (3), green (1), yellow (1), white (1), #ffe0a0 (1) |
| Roads | 241.1 km, 19.2 km/km² (main roads 4.5 km/km²) |
| Rail | tram 60.66 km, rail:yard 42.84 km, rail:siding 23.25 km, rail 22.85 km, disused:spur 3.14 km |
| Land use | residential 46 %, unmapped 21.2 %, railway 5.4 %, park 5.3 %, farmland 4.8 %, water 4.3 %, commercial 3.7 % |
| Platforms / canopies / landmarks | 69 / 27 / 1061 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 642 | 0.33 | 23.5 % | 9.7 % | 13,564 | 12 |
| B 0.5–2 km massing | 14,072 | 2.93 | 12.4 % | 4.4 % | 173,549 | 16 |
| C 2–5 km tiles (seen tiles only) | 40,908 | 8.00 | 17.2 % | 1.5 % | 4,110 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 10 | 0.01 | 100 % | 30 % | 30 | 1 |
| **Total** | | | | | **191,253** (31.4 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, 0, 1000, 2000 m along the track (no surface track at -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 199.7 km of main road and 193.1 km of main line within 10 km; land use farmland 31.1 %, forest 23.8 %, residential 18.4 %, unmapped 11.9 %, park 4 %.

Far landmarks: building:office (building:office, 2.1 km); Uni Basel Biozentrum Neubau (building:university, 2.0 km); St. Jakob-Turm (building:yes, 2.5 km); WSJ-188 (building:yes, 2.9 km); Wasserturm Allschwil (water_tower, 3.8 km); building:apartments (building:apartments, 2.5 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 13 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 4 % of buildings.

## References

Collected 2026-12-17. Sources: wikidata ok, commons ok (43), panoramax empty (0), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (6), manual none (0). Links only; nothing is copied into the repo.

Wikidata [Q667201](https://www.wikidata.org/wiki/Q667201), [Wikipedia](https://en.wikipedia.org/wiki/Basel_SBB_railway_station).

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [Basel Bahnhof SBB 03.jpg](https://commons.wikimedia.org/wiki/File:Basel_Bahnhof_SBB_03.jpg) | CC BY 2.0 de | User:Mattes | Taken on 2 | 66 m |
| exterior | [Basel Bahnhof SBB 04.jpg](https://commons.wikimedia.org/wiki/File:Basel_Bahnhof_SBB_04.jpg) | CC BY 2.0 de | User:Mattes | Taken on 2 | 66 m |
| exterior | [Basel Bahnhof SBB 05.jpg](https://commons.wikimedia.org/wiki/File:Basel_Bahnhof_SBB_05.jpg) | CC BY 2.0 de | User:Mattes | Taken on 2 | 66 m |
| exterior | [Basel Bahnhof SBB 06.jpg](https://commons.wikimedia.org/wiki/File:Basel_Bahnhof_SBB_06.jpg) | CC BY 2.0 de | User:Mattes | Taken on 2 | 66 m |
| exterior | [Basel Bahnhof SBB 07.jpg](https://commons.wikimedia.org/wiki/File:Basel_Bahnhof_SBB_07.jpg) | CC BY 2.0 de | User:Mattes | Taken on 2 | 110 m |
| exterior | [Basel Bahnhof SBB 09.jpg](https://commons.wikimedia.org/wiki/File:Basel_Bahnhof_SBB_09.jpg) | CC BY 2.0 de | User:Mattes | 2012-08-25 | 110 m |
| platform | [Basel SBB, Perron in 2016 (27287757235).jpg](https://commons.wikimedia.org/wiki/File:Basel_SBB,_Perron_in_2016_(27287757235).jpg) | CC BY-SA 2.0 | Thomas Woodtli from Zürich, Switzerland | 2016-05-26 | – |
| platform | [Display Error, Basel SBB Track 19.jpg](https://commons.wikimedia.org/wiki/File:Display_Error,_Basel_SBB_Track_19.jpg) | CC BY-SA 4.0 | OpenCatMap | 1 February | – |
| platform | [Bahnsteige Basel SBB (2026-08-01)-2.jpg](https://commons.wikimedia.org/wiki/File:Bahnsteige_Basel_SBB_(2026-08-01)-2.jpg) | CC BY-SA 4.0 | Sneeuwvlakte | 2026-08-01 | – |
| platform | [SBB Historic - F 116 00001 044 - Basel SBB.tif](https://commons.wikimedia.org/wiki/File:SBB_Historic_-_F_116_00001_044_-_Basel_SBB.tif) | CC BY-SA 4.0 | unbekannt | 9 April 19 | – |
| platform | [L03 339 Systemtrennstelle Bf Basel SBB-SNCF.jpg](https://commons.wikimedia.org/wiki/File:L03_339_Systemtrennstelle_Bf_Basel_SBB-SNCF.jpg) | CC BY-SA 4.0 | Falk2 | 2024-04-10 | – |
| platform | [L03 340 Bf Basel SBB, Signum-Magnete.jpg](https://commons.wikimedia.org/wiki/File:L03_340_Bf_Basel_SBB,_Signum-Magnete.jpg) | CC BY-SA 4.0 | Falk2 | 2024-04-10 | – |
| interior | [ETH-BIB-Basel-Markthalle-Inlandflüge-LBS MH01-007553.tif](https://commons.wikimedia.org/wiki/File:ETH-BIB-Basel-Markthalle-Inlandfl%C3%BCge-LBS_MH01-007553.tif) | Public domain | Walter Mittelholzer | 11.9.1933 | – |
| interior | [Ernst Hodel junior (1881–1955) Vierwaldstättersee Panorama, Wandbild von 1927. In der SBB Bahnhofshalle, Basel. 2015 denkmalpflegegerecht renoviert.jpg](https://commons.wikimedia.org/wiki/File:Ernst_Hodel_junior_(1881%E2%80%931955)_Vierwaldst%C3%A4ttersee_Panorama,_Wandbild_von_1927._In_der_SBB_Bahnhofshalle,_Basel._2015_denkmalpflegegerecht_renoviert.jpg) | CC BY-SA 4.0 | EinDao | 2019-05-12 | – |
| interior | [Ernst Hodel junior (1881–1955) Vierwaldstättersee Panorama, Wandgemälde von 1927. In der SBB Bahnhofshalle, Basel.jpg](https://commons.wikimedia.org/wiki/File:Ernst_Hodel_junior_(1881%E2%80%931955)_Vierwaldst%C3%A4ttersee_Panorama,_Wandgem%C3%A4lde_von_1927._In_der_SBB_Bahnhofshalle,_Basel.jpg) | CC BY-SA 4.0 | EinDao | 2019-05-12 | – |
| interior | [Wartesaal Basel SBB.jpg](https://commons.wikimedia.org/wiki/File:Wartesaal_Basel_SBB.jpg) | CC BY-SA 4.0 | Andreas Schwarzkopf | 2017-08-13 | – |
| interior | [3 Basel SBB Tango 290617.jpg](https://commons.wikimedia.org/wiki/File:3_Basel_SBB_Tango_290617.jpg) | CC BY-SA 4.0 | NAC | 2017-06-29 | – |
| interior | [11-11-24-basel-by-ralfr-280.jpg](https://commons.wikimedia.org/wiki/File:11-11-24-basel-by-ralfr-280.jpg) | FAL | Ralf Roletschek ( talk ) - Infos über Fahrräder auf fahrradmonteur.de | 2012-09-20 | 6 m |
| street | [Basel SBB.jpg](https://commons.wikimedia.org/wiki/File:Basel_SBB.jpg) | CC BY-SA 4.0 | Chiccodoro | 2008-02-06 | – |
| street | [Lijn 50 naar EuroAirport in Bazel SBB.jpg](https://commons.wikimedia.org/wiki/File:Lijn_50_naar_EuroAirport_in_Bazel_SBB.jpg) | CC BY-SA 4.0 | Smiley.toerist | 2016-06-20 | – |
| street | [L03 362 Bf Basel SBB West, Systemtrennstelle.jpg](https://commons.wikimedia.org/wiki/File:L03_362_Bf_Basel_SBB_West,_Systemtrennstelle.jpg) | CC BY-SA 4.0 | Falk2 | 2024-04-11 | – |
| street | [Train station exit to Centralbahnstrasse, SBB Basel, Basel, Switzerland julesvernex2.jpg](https://commons.wikimedia.org/wiki/File:Train_station_exit_to_Centralbahnstrasse,_SBB_Basel,_Basel,_Switzerland_julesvernex2.jpg) | CC BY-SA 4.0 | Jules Verne Times Two | 2024-02-11 | – |
| street | [Train station exit to Centralbahnstrasse, SBB Basel, Basel, Switzerland julesvernex2-2.jpg](https://commons.wikimedia.org/wiki/File:Train_station_exit_to_Centralbahnstrasse,_SBB_Basel,_Basel,_Switzerland_julesvernex2-2.jpg) | CC BY-SA 4.0 | Jules Verne Times Two | 2024-02-11 | – |
| street | [Basel SBB - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Basel_SBB_-_panoramio.jpg) | CC BY-SA 3.0 | urskalberer | Taken on 9 | 177 m |
| aerial | [Basel - Luftbild Lonza Hochhaus und BIZ-Turm.jpg](https://commons.wikimedia.org/wiki/File:Basel_-_Luftbild_Lonza_Hochhaus_und_BIZ-Turm.jpg) | CC BY 4.0 | Fotograf: Zwyssig, Thomas, Bestand des ETH-Bilderarchivs Zürich | 1988-06 | – |
| aerial | [Luftbild Basel Bahnhof SBB.jpg](https://commons.wikimedia.org/wiki/File:Luftbild_Basel_Bahnhof_SBB.jpg) | CC BY 4.0 | Fotograf: Zwyssig, Thomas, Bestand des ETH-Bilderarchivs Zürich | 1988-06 | – |
| aerial | [Luftbild BIZ-Basel.jpg](https://commons.wikimedia.org/wiki/File:Luftbild_BIZ-Basel.jpg) | CC BY 4.0 | Fotograf: Krebs, Hans, Bestand des ETH-Bilderarchivs Zürich | 1978-08 | – |
| skyline | [Tram Basel Switzerland.jpg](https://commons.wikimedia.org/wiki/File:Tram_Basel_Switzerland.jpg) | CC BY 2.0 | hrs51 | 2012-07-22 | – |
| skyline | [Tram Basel Switzerland 2012 - 8082736567.jpg](https://commons.wikimedia.org/wiki/File:Tram_Basel_Switzerland_2012_-_8082736567.jpg) | CC BY 2.0 | hrs51 | 2012-07-22 | – |
| skyline | [Tram Basel Switzerland 2012 - 8082781900.jpg](https://commons.wikimedia.org/wiki/File:Tram_Basel_Switzerland_2012_-_8082781900.jpg) | CC BY 2.0 | hrs51 | 2012-07-22 | – |
| landmark | [Bâle - panoramio (9).jpg](https://commons.wikimedia.org/wiki/File:B%C3%A2le_-_panoramio_(9).jpg) | CC BY-SA 3.0 | Patrick Nouhailler's… | Taken on 1 | – |
| landmark | [Elisabethenanlage, Das Strassburgerdenkmal, Basel, Switzerland - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Elisabethenanlage,_Das_Strassburgerdenkmal,_Basel,_Switzerland_-_panoramio.jpg) | CC BY-SA 3.0 | M.Strīķis | Taken on 1 | – |
| landmark | [Berna, Suiza - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Berna,_Suiza_-_panoramio.jpg) | CC BY-SA 3.0 | Nelson Pérez | Taken on 2 | – |
| landmark | [Elisabethenanlage, Das Strassburgerdenkmal, Basel, Switzerland - panoramio (1).jpg](https://commons.wikimedia.org/wiki/File:Elisabethenanlage,_Das_Strassburgerdenkmal,_Basel,_Switzerland_-_panoramio_(1).jpg) | CC BY-SA 3.0 | M.Strīķis | Taken on 1 | – |
| landmark | [Basel, Strassburger Denkmal IMG 1586 2022-05-15 12.49.jpg](https://commons.wikimedia.org/wiki/File:Basel,_Strassburger_Denkmal_IMG_1586_2022-05-15_12.49.jpg) | CC BY-SA 4.0 | Michielverbeek | 2022-05-15 | – |
| landmark | [Strassburger Denkmal - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Strassburger_Denkmal_-_panoramio.jpg) | CC BY 3.0 | Mister No | Taken on 2 | – |
| landmark | [Basel strassburger-denkmal 0d sculptor signature DSC 6046.jpg](https://commons.wikimedia.org/wiki/File:Basel_strassburger-denkmal_0d_sculptor_signature_DSC_6046.jpg) | Public domain | Seauton , 27 April 2023 | 1895 | – |
| area | [14-06-30-basel-fahrrad-by-RalfR-28.jpg](https://commons.wikimedia.org/wiki/File:14-06-30-basel-fahrrad-by-RalfR-28.jpg) | GFDL 1.2 | Ralf Roletschek | 2014-06-30 | 15 m |
| area | [14-06-30-basel-fahrrad-by-RalfR-29.jpg](https://commons.wikimedia.org/wiki/File:14-06-30-basel-fahrrad-by-RalfR-29.jpg) | GFDL 1.2 | Ralf Roletschek | 2014-06-30 | 17 m |
| area | [Basel 2012-08 Mattes 1 (264).JPG](https://commons.wikimedia.org/wiki/File:Basel_2012-08_Mattes_1_(264).JPG) | CC BY 2.0 de | User:Mattes | Taken on 2 | 110 m |
| rolling-stock | [DB ICE departing Basel, Switzerland.jpg](https://commons.wikimedia.org/wiki/File:DB_ICE_departing_Basel,_Switzerland.jpg) | CC BY 2.0 | kitmasterbloke | 2008-12-30 | – |
| rolling-stock | [Basel SBB Train to Italy.JPG](https://commons.wikimedia.org/wiki/File:Basel_SBB_Train_to_Italy.JPG) | CC BY-SA 3.0 | Nils Öberg | 2012-05-18 | – |
| rolling-stock | [11.05.13 Basel SBB 460.068 (8764476258).jpg](https://commons.wikimedia.org/wiki/File:11.05.13_Basel_SBB_460.068_(8764476258).jpg) | CC BY-SA 2.0 | Phil Richards from London, UK | 2013-05-11 | 195 m |

### Street level

_No open street-level imagery found near the station._

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| cab-ride | [🚆 4K Beautiful morning ride on the "Airtrain" to the airport (Cab Ride IR36 Basel - Zurich Airport)](https://www.youtube.com/watch?v=j9xfCByvUz0) | [1:13:18](https://www.youtube.com/watch?v=j9xfCByvUz0&t=4398s) arrival: last 5 minutes into the station (inferred from the title) | 1:18:18 | YouTube standard licence (link only) | 3y ago |
| cab-ride | [🚆 On board the "Airtrain" through Switzerland (Cab Ride \| IR36 Zurich Airport - Basel SBB)](https://www.youtube.com/watch?v=mMbQo4K2jSE) | [1:17:49](https://www.youtube.com/watch?v=mMbQo4K2jSE&t=4669s) arrival: last 5 minutes into the station (inferred from the title) | 1:22:49 | YouTube standard licence (link only) | 5y ago |
| walking | [Basel Switzerland Train Station tour](https://www.youtube.com/watch?v=B4ZsuRrenuM) | [0:00](https://www.youtube.com/watch?v=B4ZsuRrenuM&t=0s) whole video (no chapter names the station) | 3:36 | YouTube standard licence (link only) | 3y ago |
| walking | [Basel SBB Station Tour](https://www.youtube.com/watch?v=bNBT-9bFKR8) | [0:00](https://www.youtube.com/watch?v=bNBT-9bFKR8&t=0s) whole video (no chapter names the station) | 4:15 | YouTube standard licence (link only) | 4y ago |
| drone | [Dronelapse: Arriving at SBB-Trainstation Basel at night](https://www.youtube.com/watch?v=6ngciYsLh-g) | [0:00](https://www.youtube.com/watch?v=6ngciYsLh-g&t=0s) whole video (no chapter names the station) | 0:19 | YouTube standard licence (link only) | 9y ago |
| drone | [Basel Aerial Views 4K \| Stunning Drone Footage \| Vues Aériennes de Bâle](https://www.youtube.com/watch?v=yN7SU8sxQZY) | [0:00](https://www.youtube.com/watch?v=yN7SU8sxQZY&t=0s) whole video (no chapter names the station) | 26:32 | YouTube standard licence (link only) | 5mo ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [swisstopo swissBUILDINGS3D 3.0 (Beta)](https://www.swisstopo.admin.ch/en/landscape-model-swissbuildings3d-3-0-beta) | swisstopo open government data terms (free use with source attribution) | LoD2-like roofs and facades | geometry may be used with attribution |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Switzerland Landscape by Train](https://sketchfab.com/3d-models/none-38e27e3712504962897769b57cb1b44b) | Standard (view only; no licence label) | 2015-04-22 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [L’ange protecteur – Niki de Saint Phalle](https://sketchfab.com/3d-models/none-35e5a7c5104f4ec691c5a63a02e4b9d9) | Standard (view only; no licence label) | 2019-06-03 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Restored River - Basel, Switzerland](https://sketchfab.com/3d-models/none-1d6f9533b5ff49b481e8a153dfaafa1f) | CC Attribution | 2015-08-26 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Los burgueses de Rodin (Basel)](https://sketchfab.com/3d-models/none-679074d9ee0d4de2ad0ae6c3c31bbff8) | CC Attribution | 2021-01-11 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Fountain Basel Flames](https://sketchfab.com/3d-models/none-4e6b4a5f5b49481e9023fce98879b279) | CC Attribution-NonCommercial-ShareAlike | 2021-08-01 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Basiliskenbrunnen](https://sketchfab.com/3d-models/none-e0790765c0244aaab267c7a80ba57615) | CC Attribution-NonCommercial | 2023-03-13 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Pauluskirche freistehend Basel, Switzerland](https://sketchfab.com/3d-models/none-4c2365eb1d86480d96653960b3b6f25c) | Standard (view only; no licence label) | 2018-10-12 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Veranda Pelicanó Basel urban art](https://sketchfab.com/3d-models/none-327e35fa48ce43238417d6eb7efafdbf) | CC Attribution-NonCommercial-ShareAlike | 2021-02-23 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Basel VI Model](https://sketchfab.com/3d-models/none-9535fc1502894f4894a0d42b6ae735b3) | CC Attribution | 2018-11-05 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Rodin-  Les Bourgeois de Calais](https://sketchfab.com/3d-models/none-a9c7faeeb58e435aaa66ab3b18eb3ea2) | Editorial | 2018-05-30 | reference only unless the licence is CC |

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/basel-sbb.json](osm/basel-sbb.json), [ring B massing](osm/basel-sbb.massing.json.gz).
