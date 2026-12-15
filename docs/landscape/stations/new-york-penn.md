# 160 · New York Moynihan / Penn

USA · region `us-northeast` · tier hub · style `na-brick-hub` · platform right in game · travel bearing 118.4° (osm main-line axis within 450 m)

OSM station: [New York Penn Station (node/895371274)](https://www.openstreetmap.org/node/895371274) at 40.750238, -73.992811; name-match, 238 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.750238/-73.992811), [Google Earth 3D](https://earth.google.com/web/@40.750238,-73.992811,10a,1500d,35y,118h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/40.750238/-73.992811), [Mapillary](https://www.mapillary.com/app/?lat=40.750238&lng=-73.992811&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/40.750238/-73.992811)

![2 km OSM map of New York Moynihan / Penn](maps/new-york-penn.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 391 m along): about 150 m along the track × 392 m deep, footprint 16,290 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 40 platform features within 800 m (21 tagged covered or sheltered), 10 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 8 buildings, median 8 m (yes, roof); right: 16 buildings, median 22.4 m (yes, office).
- **Road pattern**: 18.5 km of road per km² (dense urban grid); main roads near the station: Dyer Avenue, West 34th Street, 7th Avenue, West 37th Street, Lincoln Tunnel Expressway.
- **Landmarks**: Madison Square Garden (attraction, 19 m); Madison Square Garden (attraction, 62 m); PENN 1 (building:office, 124 m); Church of St. John the Baptist (worship:christian, 133 m).
- **Water**: The Pond, Hudson River, Pulitzer Fountain.
- **Far ring (2–5 km)**: 0.2 % of its buildings are seen from the track (24 of 892 tiles); the far skyline rises above the near one in 3 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 20 of 1109 buildings of 40 m and taller are seen from the track; landmarks 50 West Street (202°, 5.1 km), 161 Maiden Lane (192°, 5.1 km), One New York Plaza (197°, 5.6 km), building:apartments (174°, 6.7 km); highest terrain silhouette 0.89° at bearing 292°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 10,341 (637) |
| Building cover | 42.4 % |
| Height or levels tagged | 94.3 % (median 9 levels, median 17.5 m, max 443.2 m) |
| Height spread | 0-6 m: 312, 6-12 m: 1066, 12-20 m: 4934, 20-40 m: 1847, 40-80 m: 1309, 80+ m: 281 |
| Roof shapes (10.3 % tagged) | flat 98.3 %, gabled 0.8 %, dome 0.3 %, skillion 0.2 %, pyramidal 0.2 %, quadruple_saltbox 0.1 % |
| Building types | yes 76 %, apartments 15.6 %, commercial 1.7 %, office 1.3 %, hotel 1.1 %, retail 0.7 %, roof 0.6 %, church 0.5 % |
| Materials / colours | brick (500), glass (88), plaster (29), concrete (7), stone (2), black (19), beige (11), #9A8E80 (11), #9C8272 (11), white (8) |
| Roads | 232.8 km, 18.5 km/km² (main roads 8.56 km/km²) |
| Rail | subway 98.05 km, rail 54.91 km, rail:yard 32.08 km, disused 1.95 km, rail:crossover 1.85 km |
| Land use | unmapped 70.2 %, water 15.5 %, commercial 4.7 %, park 4.2 %, construction 1.5 %, civic 1.5 %, residential 1.2 % |
| Platforms / canopies / landmarks | 40 / 10 / 2789 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 637 | 0.44 | 92.5 % | 11.8 % | 10,416 | 12 |
| B 0.5–2 km massing | 9,704 | 5.05 | 94.4 % | 1 % | 124,211 | 15 |
| C 2–5 km tiles (seen tiles only) | 53,417 | 16.17 | 53.2 % | 0.2 % | 880 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 1,109 | 1.59 | 100 % | 1.8 % | 200 | 1 |
| **Total** | | | | | **135,707** (22.2 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0 m along the track (no surface track at -2000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 651.1 km of main road and 373.5 km of main line within 10 km; land use unmapped 54 %, water 10.9 %, park 7.3 %, industrial 6.6 %, scrub 5.6 %.

Far landmarks: Central Park Tower (building:apartments, 2.0 km); building:apartments (building:apartments, 2.1 km); 432 Park Avenue (building:residential, 2.2 km); One World Trade Center (attraction, 4.5 km); 2 World Trade Center (building:construction, 4.5 km); 3 World Trade Center (building:commercial, 4.6 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 10 % of buildings.
- 70.2 % of the circle has no land-use polygon.

## References

Collected 2026-12-15. Sources: wikidata ok, commons ok (32), panoramax ok (3), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (6), manual ok (0). Links only; nothing is copied into the repo.

Wikidata [Q54451](https://www.wikidata.org/wiki/Q54451), [Wikipedia](https://en.wikipedia.org/wiki/New_York_Penn_Station), opened 1910.

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [PennStation.jpg](https://commons.wikimedia.org/wiki/File:PennStation.jpg) | CC BY-SA 3.0 | Arturoramos | 2009-11-12 | 1629 m |
| exterior | [19670630 36 NH 373 @ Penn Station.jpg](https://commons.wikimedia.org/wiki/File:19670630_36_NH_373_@_Penn_Station.jpg) | CC BY 2.0 | David Wilson | 2013-09-20 | – |
| exterior | [Penn Station Entrance by Traindude.jpg](https://commons.wikimedia.org/wiki/File:Penn_Station_Entrance_by_Traindude.jpg) | CC BY-SA 4.0 | TraindudeOfficial | 2026-11-25 | – |
| exterior | [Penn. R.R. Station when Sunday arrived LOC 16992371469.jpg](https://commons.wikimedia.org/wiki/File:Penn._R.R._Station_when_Sunday_arrived_LOC_16992371469.jpg) | Public domain | The Library of Congress | 2011-01-01 | – |
| exterior | [Samuel Rea Pennsta jeh.jpg](https://commons.wikimedia.org/wiki/File:Samuel_Rea_Pennsta_jeh.jpg) | Public domain | Jim.henderson | 2009-05-16 | 98 m |
| exterior | [MTA Police Attend Maya Leggat's Graduation from Hunter College (17985329560).jpg](https://commons.wikimedia.org/wiki/File:MTA_Police_Attend_Maya_Leggat%27s_Graduation_from_Hunter_College_(17985329560).jpg) | CC BY 2.0 | Metropolitan Transportation Authority of the State of New York | 2015-05-27 | 101 m |
| platform | [2016-07-07 Penn-Existing-Conditions-Track-Diagram B-Small-01 haubui.jpg](https://commons.wikimedia.org/wiki/File:2016-07-07_Penn-Existing-Conditions-Track-Diagram_B-Small-01_haubui.jpg) | CC BY-SA 4.0 | Rethinkstudio | 2016-08-01 | – |
| platform | [2016-07-07 Penn-Existing-Conditions-Track-Diagram B-Small-02 ldd3oz.jpg](https://commons.wikimedia.org/wiki/File:2016-07-07_Penn-Existing-Conditions-Track-Diagram_B-Small-02_ldd3oz.jpg) | CC BY-SA 4.0 | Rethinkstudio | 2016-08-01 | – |
| platform | [34St7AvSouthbound.jpg](https://commons.wikimedia.org/wiki/File:34St7AvSouthbound.jpg) | CC0 | AZacharyZ | 2025-05-07 | – |
| platform | [2026-11-18 14 58 41 Sign on one of the NJ Transit platforms within Pennsylvania Station in Manhattan, New York City, New York.jpg](https://commons.wikimedia.org/wiki/File:2026-11-18_14_58_41_Sign_on_one_of_the_NJ_Transit_platforms_within_Pennsylvania_Station_in_Manhattan,_New_York_City,_New_York.jpg) | CC BY-SA 4.0 | Famartin | 2026-11-18 | – |
| platform | [LIRR 3319 (8819165998).jpg](https://commons.wikimedia.org/wiki/File:LIRR_3319_(8819165998).jpg) | CC BY 2.0 | Metropolitan Transportation Authority of the State of New York | 2013-05-24 | – |
| platform | [LIRR 3293 (8819166206).jpg](https://commons.wikimedia.org/wiki/File:LIRR_3293_(8819166206).jpg) | CC BY 2.0 | Metropolitan Transportation Authority of the State of New York | 2013-05-24 | – |
| interior | [Penn NY original floor.jpg](https://commons.wikimedia.org/wiki/File:Penn_NY_original_floor.jpg) | CC BY-SA 3.0 | Zfish118 ( talk ) ( Uploads ) | – | – |
| interior | [LIRR 7462 (8617391992).jpg](https://commons.wikimedia.org/wiki/File:LIRR_7462_(8617391992).jpg) | CC BY 2.0 | Metropolitan Transportation Authority of the State of New York | 2013-04-03 | 34 m |
| interior | [LIRR 7441 (8617392076).jpg](https://commons.wikimedia.org/wiki/File:LIRR_7441_(8617392076).jpg) | CC BY 2.0 | Metropolitan Transportation Authority of the State of New York | 2013-04-03 | 34 m |
| interior | [LIRR 7417 (8616285943).jpg](https://commons.wikimedia.org/wiki/File:LIRR_7417_(8616285943).jpg) | CC BY 2.0 | Metropolitan Transportation Authority of the State of New York | 2013-04-03 | 34 m |
| interior | [LIRR 7421 (8616285867).jpg](https://commons.wikimedia.org/wiki/File:LIRR_7421_(8616285867).jpg) | CC BY 2.0 | Metropolitan Transportation Authority of the State of New York | 2013-04-03 | 34 m |
| interior | [LIRR 7399 (8617392418).jpg](https://commons.wikimedia.org/wiki/File:LIRR_7399_(8617392418).jpg) | CC BY 2.0 | Metropolitan Transportation Authority of the State of New York | 2013-04-03 | 34 m |
| street | [Hotel Pennsylvania (6352703804).jpg](https://commons.wikimedia.org/wiki/File:Hotel_Pennsylvania_(6352703804).jpg) | CC BY-SA 2.0 | InSapphoWeTrust from Los Angeles, California, USA | 2011-10-30 | 30 m |
| street | [Entrance to Madison Square Garden and Penn Station (6351960257).jpg](https://commons.wikimedia.org/wiki/File:Entrance_to_Madison_Square_Garden_and_Penn_Station_(6351960257).jpg) | CC BY-SA 2.0 | InSapphoWeTrust from Los Angeles, California, USA | 2011-10-30 | 30 m |
| street | [PENN STATION 34th STREET NEW YORK (14412585040).jpg](https://commons.wikimedia.org/wiki/File:PENN_STATION_34th_STREET_NEW_YORK_(14412585040).jpg) | CC BY-SA 2.0 | Eric Salard | 2014-06-14 | 50 m |
| street | [Empire States, Street View.jpg](https://commons.wikimedia.org/wiki/File:Empire_States,_Street_View.jpg) | CC BY-SA 3.0 | Yuvraj Singh Babrah | Taken on 2 | 57 m |
| street | [Pennsylvania Station, New York Terminal Service Plant, 250 West Thirty-first Street, New York, New York County, NY HABS NY,31-NEYO,78A-1.tif](https://commons.wikimedia.org/wiki/File:Pennsylvania_Station,_New_York_Terminal_Service_Plant,_250_West_Thirty-first_Street,_New_York,_New_York_County,_NY_HABS_NY,31-NEYO,78A-1.tif) | Public domain |  | – | 61 m |
| street | [Pennsylvania Station, New York Terminal Service Plant, 250 West Thirty-first Street, New York, New York County, NY HABS NY,31-NEYO,78A-13.tif](https://commons.wikimedia.org/wiki/File:Pennsylvania_Station,_New_York_Terminal_Service_Plant,_250_West_Thirty-first_Street,_New_York,_New_York_County,_NY_HABS_NY,31-NEYO,78A-13.tif) | Public domain |  | – | 65 m |
| aerial | [NYC Penn Station aerial vc.jpg](https://commons.wikimedia.org/wiki/File:NYC_Penn_Station_aerial_vc.jpg) | CC BY-SA 2.0 | William John Gauthier | 2015-08-12 | – |
| landmark | [New York - panoramio (59).jpg](https://commons.wikimedia.org/wiki/File:New_York_-_panoramio_(59).jpg) | CC BY-SA 3.0 | Patrick Nouhailler's… | Taken on 1 | – |
| area | [New York - panoramio (57).jpg](https://commons.wikimedia.org/wiki/File:New_York_-_panoramio_(57).jpg) | CC BY-SA 3.0 | Patrick Nouhailler's… | Taken on 1 | 42 m |
| area | [Ben Stiller at the NY Knicks vs Miami Heat game.jpg](https://commons.wikimedia.org/wiki/File:Ben_Stiller_at_the_NY_Knicks_vs_Miami_Heat_game.jpg) | CC BY-SA 3.0 | Daniela Farrera | 2012-05-03 | 73 m |
| area | [Matthew Modine at the NY Knicks vs Miami Heat game (May 2012).jpg](https://commons.wikimedia.org/wiki/File:Matthew_Modine_at_the_NY_Knicks_vs_Miami_Heat_game_(May_2012).jpg) | CC BY-SA 3.0 | Daniela Farrera | 2012-05-03 | 73 m |
| rolling-stock | [NHL officials at MSG.jpg](https://commons.wikimedia.org/wiki/File:NHL_officials_at_MSG.jpg) | CC BY 2.0 | Lia from Memphis, TN | 2007-02-05 | 66 m |
| rolling-stock | [Acela at Penn Station 2001.jpg](https://commons.wikimedia.org/wiki/File:Acela_at_Penn_Station_2001.jpg) | CC BY-SA 4.0 | Michael Barera | Taken on 7 | 73 m |
| rolling-stock | [P42C 9704.jpg](https://commons.wikimedia.org/wiki/File:P42C_9704.jpg) | CC BY 4.0 | TriStateGuy | 2026-06-06 | – |

### Street level

| Source | Image | Licence | Date | Heading | 360° | Distance / shows |
| --- | --- | --- | --- | --- | --- | --- |
| panoramax | [666e8d34](https://api.panoramax.xyz/#focus=pic&pic=666e8d34-ca45-46d1-b6ab-be16c1d10612) | etalab-2.0 | 2018-09-11 | – | – | 157 m |
| panoramax | [d3c04d8a](https://api.panoramax.xyz/#focus=pic&pic=d3c04d8a-e03d-48fd-b013-6f61204fe300) | etalab-2.0 | 2018-09-11 | 180 | – | 173 m |
| panoramax | [78e789b0](https://api.panoramax.xyz/#focus=pic&pic=78e789b0-ba19-4400-a8a4-f9c8ebde3bc6) | etalab-2.0 | 2018-09-11 | 180 | – | 201 m |

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| cab-ride | [LIRR Budd M3 nighttime cab ride New York Penn Station to Lindenhurst. Train #192. 6/9/26](https://www.youtube.com/watch?v=IKj_VQFpKrA) | [0:00](https://www.youtube.com/watch?v=IKj_VQFpKrA&t=0s) departure: platform, station throat and first kilometres (inferred from the title) | 1:02:08 | YouTube standard licence (link only) | 6mo ago |
| cab-ride | [Amtrak Avelia Liberty Cab Ride #2165 from New York Penn Station to Philadelphia 30th Street Station!](https://www.youtube.com/watch?v=fsLocqH2SJM) | [0:00](https://www.youtube.com/watch?v=fsLocqH2SJM&t=0s) departure: platform, station throat and first kilometres (inferred from the title) | 1:06:22 | YouTube standard licence (link only) | 9mo ago |
| walking | [NEW YORK CITY WALKING TOUR MANHATTAN Union Square, Broadway, 6th Avenue, 7th Avenue, Times Square](https://www.youtube.com/watch?v=qHvC6KTW93E) | [0:00](https://www.youtube.com/watch?v=qHvC6KTW93E&t=0s) whole video (no chapter names the station) | 3:42:16 | YouTube standard licence (link only) | 5mo ago |
| walking | [NEW YORK CITY Walking Tour [4K] - GRAND CENTRAL TERMINAL](https://www.youtube.com/watch?v=GeB5mjjNNa0) | [0:00](https://www.youtube.com/watch?v=GeB5mjjNNa0&t=0s) whole video (no chapter names the station) | 48:57 | YouTube standard licence (link only) | 1y ago |
| drone | [New York City 4K Drone Video \| Manhattan, Central Park Aerials](https://www.youtube.com/watch?v=ZxurMK4g1TA) | [0:00](https://www.youtube.com/watch?v=ZxurMK4g1TA&t=0s) whole video (no chapter names the station) | 8:16 | YouTube standard licence (link only) | 10mo ago |
| drone | [New York City Skyline 2025 \| "WOW" Manhattan Drone Footage in 4K](https://www.youtube.com/watch?v=7dnLjw9dBCk) | [0:00](https://www.youtube.com/watch?v=7dnLjw9dBCk&t=0s) whole video (no chapter names the station) | 9:18 | YouTube standard licence (link only) | 1y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [NYC 3-D Building Model (NYC Open Data)](https://data.cityofnewyork.us/d/tnru-abg2) | NYC Open Data terms of use (public, no fee) | LOD1.5 hybrid CityGML (pitched roofs and domes not modelled) | geometry may be used |
| open data | [TUM New York City 3D (CityGML LoD2 buildings and street space)](https://www.asg.ed.tum.de/gis/projekte/new-york-city-3d/) | Open data; copyright stays with the original NYC providers | LoD2 | geometry may be used; credit TUM and NYC |
| open data | [USGS 3D Elevation Program (lidar point clouds and DEMs)](https://www.usgs.gov/3d-elevation-program) | US public domain | lidar point clouds | may be used freely |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Penn Station](https://sketchfab.com/3d-models/none-aee7c1431f64499bb07e36467c6f2100) | CC Attribution | 2021-07-11 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Broadway Station, Subway G Train, Brooklyn](https://sketchfab.com/3d-models/none-cd87f2ad57ca41b6acbcca9a2f343c7e) | Standard (view only; no licence label) | 2021-06-01 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Grand Central Terminal, New York - Vault](https://sketchfab.com/3d-models/none-d9be382209094dd59e211937c2eab53c) | Editorial | 2020-02-19 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Wall Street Subway Station - Real Virtual Zone](https://sketchfab.com/3d-models/none-f9fcbdb048c1441eb24358201409c8a1) | Standard (view only; no licence label) | 2016-01-30 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Aerial Scan Radar Station Camp Hero, Montauk NY](https://sketchfab.com/3d-models/none-cfcc5b989fa5450999ec1126e786a51d) | CC Attribution | 2016-08-19 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Central Park Water Fountain](https://sketchfab.com/3d-models/none-514007eed6af4992ba47cd523b4f4f6e) | Standard | 2022-08-15 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [New York City. Manhattan](https://sketchfab.com/3d-models/none-372bc495b3a941308f4a3198bc45e17b) | CC Attribution | 2020-10-27 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [New York downtown](https://sketchfab.com/3d-models/none-dd11841bba9e449f93a1bca38688753c) | Standard (view only; no licence label) | 2022-10-15 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [New York blvd.](https://sketchfab.com/3d-models/none-ed0701bcb94c4b1692bd97a54df19ad7) | CC Attribution | 2021-02-17 | reference only unless the licence is CC |
| Sketchfab model | [35 Hudson Yards - New York](https://sketchfab.com/3d-models/none-c791ae8ff9b74800859884f33a2a0e33) | Standard | 2019-03-28 | reference only unless the licence is CC |


Splat search (2026-12-15): web search for public Gaussian splats or NeRFs of this station and its 10 km surroundings found none; only professional laser-scan projects, which are not open. Recheck Polycam, Luma and Sketchfab by hand before the art pass.

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/new-york-penn.json](osm/new-york-penn.json), [ring B massing](osm/new-york-penn.massing.json.gz).
