# 182 · York

UK · region `britain` · tier regional · style `victorian-iron` · platform right in game · travel bearing 195.7° (osm main-line axis within 450 m)

OSM station: [York (node/5758644802)](https://www.openstreetmap.org/node/5758644802) at 53.957704, -1.09373; name-match, 353 m from the route-table point. The stop sits on the nearest open-air track, 2.2 m to the left (way/1582056284). Views: [OSM](https://www.openstreetmap.org/#map=16/53.957704/-1.09373), [Google Earth 3D](https://earth.google.com/web/@53.957704,-1.09373,16a,1500d,35y,196h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/53.957704/-1.09373), [Mapillary](https://www.mapillary.com/app/?lat=53.957704&lng=-1.09373&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/53.957704/-1.09373)

![2 km OSM map of York](maps/york.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -51 m along): about 263 m along the track × 119 m deep, footprint 19,322 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 16 platform features within 800 m (14 tagged covered or sheltered), 7 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 32 buildings, median 8 m (yes, commercial); right: 11 buildings, median 8 m (yes, commercial).
- **Road pattern**: 20 km of road per km² (dense urban grid); main roads near the station: Station Road, Leeman Road, Station Rise, Blossom Street, Nunnery Lane.
- **Landmarks**: York (building:train_station, 57 m); York (building:train_station, 104 m); The Milner (hotel, 161 m); The Milner (hotel, 169 m).
- **Water**: River Foss, Wormald's Cut, Clifton Short Reach.
- **Far ring (2–5 km)**: 0.4 % of its buildings are seen from the track (30 of 701 tiles); the far skyline rises above the near one in 3 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Saint Giles (213°, 5.7 km), Control Tower (113°, 9.0 km), Strensall Community Library (22°, 9.9 km), monument (26°, 5.0 km); highest terrain silhouette 0.64° at bearing 268°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 10,403 (348) |
| Building cover | 19.1 % |
| Height or levels tagged | 38.3 % (median 2 levels, median 6.4 m, max 55 m) |
| Height spread | 0-6 m: 363, 6-12 m: 3538, 12-20 m: 76, 20-40 m: 5, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (7.3 % tagged) | gabled 84.5 %, hipped 6.7 %, flat 5.2 %, skillion 1.4 %, pyramidal 0.8 %, pitched 0.5 % |
| Building types | house 40.7 %, yes 20 %, terrace 10.9 %, residential 8.6 %, apartments 4.1 %, garage 3.7 %, retail 2 %, garages 1.8 % |
| Materials / colours | brick (543), steel (10), stone (3), cement_block (2), plaster (2), #964 (111), #954 (43), #643 (43), #975867 (30), #91695B (29) |
| Roads | 251.8 km, 20 km/km² (main roads 2.91 km/km²) |
| Rail | rail 24.18 km, rail:yard 19.01 km, rail:siding 4.17 km, disused:yard 3.88 km, construction 1.64 km |
| Land use | residential 36.5 %, park 20.5 %, unmapped 15.8 %, commercial 5.7 %, civic 3.5 %, water 2.9 %, railway 2.8 % |
| Platforms / canopies / landmarks | 16 / 7 / 817 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 348 | 0.21 | 18.7 % | 30.2 % | 7,833 | 12 |
| B 0.5–2 km massing | 10,055 | 2.20 | 39 % | 6 % | 146,090 | 16 |
| C 2–5 km tiles (seen tiles only) | 35,012 | 4.58 | 40.4 % | 0.4 % | 1,150 | 8 |
| **Total** | | | | | **155,073** (25.4 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 132.9 km of main road and 118.9 km of main line within 10 km; land use farmland 60.8 %, unmapped 19.7 %, forest 4.9 %, water 4.8 %, residential 4.2 %.

Far landmarks: Central Hall (building:university, 2.9 km); HYMS (Hull York Medical School) (building:university, 2.9 km); Joseph Rowntree Theatre (worship:?, 2.2 km); Spring Lane Building (building:university, 3.0 km); Middlethorpe Hall (building:hotel, 3.0 km); St Aelred's (worship:christian, 2.4 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 7 % of buildings.

## References

Collected 2026-12-17. Sources: wikidata ok, commons ok (41), panoramax ok (10), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (6), manual none (0). Links only; nothing is copied into the repo.

Wikidata [Q2269429](https://www.wikidata.org/wiki/Q2269429), [Wikipedia](https://en.wikipedia.org/wiki/York_railway_station).

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [York railway station and Royal York Hotel - April 10 2005.jpg](https://commons.wikimedia.org/wiki/File:York_railway_station_and_Royal_York_Hotel_-_April_10_2005.jpg) | CC BY-SA 3.0 | The original uploader was Tagishsimon at English Wikipedia . | 17 April 2 | – |
| exterior | [York railway station MMB 02 91128.jpg](https://commons.wikimedia.org/wiki/File:York_railway_station_MMB_02_91128.jpg) | CC BY-SA 3.0 | mattbuck ( category ) | 2011-07-08 | 91 m |
| exterior | [York railway station MMB 34.jpg](https://commons.wikimedia.org/wiki/File:York_railway_station_MMB_34.jpg) | CC BY-SA 3.0 | mattbuck ( category ) | 2011-07-08 | 97 m |
| exterior | [York railway station (4) - geograph.org.uk - 5051444.jpg](https://commons.wikimedia.org/wiki/File:York_railway_station_(4)_-_geograph.org.uk_-_5051444.jpg) | CC BY-SA 2.0 | Michael Dibb | 2016-06-20 | 103 m |
| exterior | [Refurbished subway at York station - geograph.org.uk - 3489850.jpg](https://commons.wikimedia.org/wiki/File:Refurbished_subway_at_York_station_-_geograph.org.uk_-_3489850.jpg) | CC BY-SA 2.0 | Stephen Craven | 2013-04-22 | 37 m |
| exterior | [Europcar and left luggage, York - geograph.org.uk - 4648054.jpg](https://commons.wikimedia.org/wiki/File:Europcar_and_left_luggage,_York_-_geograph.org.uk_-_4648054.jpg) | CC BY-SA 2.0 | Stephen Craven | 2015-08-31 | 115 m |
| platform | [Bench with four seats and armrests.jpg](https://commons.wikimedia.org/wiki/File:Bench_with_four_seats_and_armrests.jpg) | CC0 | Max.spicer | Taken on 1 | – |
| platform | [Curves - geograph.org.uk - 7358413.jpg](https://commons.wikimedia.org/wiki/File:Curves_-_geograph.org.uk_-_7358413.jpg) | CC BY-SA 2.0 | Bob Harvey | 2022-09-07 | – |
| platform | [WH Smith.JPG](https://commons.wikimedia.org/wiki/File:WH_Smith.JPG) | CC BY-SA 3.0 | Sean Whitton ( User:Xyrael ) | 2006-05-30 | 68 m |
| platform | [Platform Signal Box, York Station 01.JPG](https://commons.wikimedia.org/wiki/File:Platform_Signal_Box,_York_Station_01.JPG) | CC BY-SA 4.0 | Edgepedia | 2014-10-13 | – |
| platform | [Platform Signal Box, York Station 02.JPG](https://commons.wikimedia.org/wiki/File:Platform_Signal_Box,_York_Station_02.JPG) | CC BY-SA 4.0 | Edgepedia | 2014-10-13 | – |
| platform | [Platform Signal Box, York Station 03.JPG](https://commons.wikimedia.org/wiki/File:Platform_Signal_Box,_York_Station_03.JPG) | CC BY-SA 4.0 | Edgepedia | 2014-10-13 | – |
| interior | [York railway station concourse - DSC07750.JPG](https://commons.wikimedia.org/wiki/File:York_railway_station_concourse_-_DSC07750.JPG) | CC BY-SA 3.0 | Rept0n1x | 2010-08-07 | 60 m |
| interior | [BTP vans at York.JPG](https://commons.wikimedia.org/wiki/File:BTP_vans_at_York.JPG) | CC BY 3.0 | Harry Mitchell | 2013-07-16 | – |
| interior | [National Railway Museum - I.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_-_I.jpg) | CC BY-SA 2.0 | Juan Enrique Gilardi | 2014-06-06 | 37 m |
| interior | [Booking Hall, York Railway Station - geograph.org.uk - 730521.jpg](https://commons.wikimedia.org/wiki/File:Booking_Hall,_York_Railway_Station_-_geograph.org.uk_-_730521.jpg) | CC BY-SA 2.0 | Kevin Gordon | 2008-03-19 | 44 m |
| interior | [Main Concourse, York Railway Station - geograph.org.uk - 730517.jpg](https://commons.wikimedia.org/wiki/File:Main_Concourse,_York_Railway_Station_-_geograph.org.uk_-_730517.jpg) | CC BY-SA 2.0 | Kevin Gordon | 2008-03-19 | 48 m |
| interior | [National Railway Museum - I - 15392905212.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_-_I_-_15392905212.jpg) | CC BY-SA 2.0 | Juan Enrique Gilardi | 2014-06-06 | – |
| street | [Former Engine Sheds at York Railway Station, Station Road, York (July 2023) (Entrance from Car Park).jpg](https://commons.wikimedia.org/wiki/File:Former_Engine_Sheds_at_York_Railway_Station,_Station_Road,_York_(July_2023)_(Entrance_from_Car_Park).jpg) | CC0 | User:Hassocks5489 | 2023-07-10 | – |
| street | [Railway Station from bridge over Leeman Road - geograph.org.uk - 6703231.jpg](https://commons.wikimedia.org/wiki/File:Railway_Station_from_bridge_over_Leeman_Road_-_geograph.org.uk_-_6703231.jpg) | CC BY-SA 2.0 | DS Pugh | 2020-12-12 | – |
| street | [York - panoramio (29).jpg](https://commons.wikimedia.org/wiki/File:York_-_panoramio_(29).jpg) | CC BY 3.0 | Tanya Dedyukhina | 15 Februar | 173 m |
| street | [York tram shelter & Pullman bus 2011-02-10.jpg](https://commons.wikimedia.org/wiki/File:York_tram_shelter_%26_Pullman_bus_2011-02-10.jpg) | CC BY-SA 4.0 | Dan Sellers | 2011-02-10 | – |
| street | [Tea room square York railway station Nov24.jpg](https://commons.wikimedia.org/wiki/File:Tea_room_square_York_railway_station_Nov24.jpg) | CC0 | Malcolmxl5 | 2024-11-26 | – |
| street | [Tea Room Square - geograph.org.uk - 7279160.jpg](https://commons.wikimedia.org/wiki/File:Tea_Room_Square_-_geograph.org.uk_-_7279160.jpg) | CC BY-SA 2.0 | Bob Harvey | 2022-09-07 | – |
| aerial | [York Station and National Railway Museum - geograph.org.uk - 105307.jpg](https://commons.wikimedia.org/wiki/File:York_Station_and_National_Railway_Museum_-_geograph.org.uk_-_105307.jpg) | CC BY-SA 2.0 | DACP | 2005-09-12 | – |
| aerial | [Aerialyorkrailway.JPG](https://commons.wikimedia.org/wiki/File:Aerialyorkrailway.JPG) | CC BY-SA 3.0 | Mammal4 at English Wikipedia | 28 July 20 | – |
| aerial | [Flying aboard Dakota G-AMPY.jpg](https://commons.wikimedia.org/wiki/File:Flying_aboard_Dakota_G-AMPY.jpg) | CC BY 2.0 | Ian Gratton | 1987-06-21 | 2398 m |
| skyline | [National Railway Museum York 15 March 2009 outside balcony panorama 1.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_York_15_March_2009_outside_balcony_panorama_1.jpg) | Public domain | User:Ultra7 | 2009-03-15 | 272 m |
| skyline | [National Railway Museum York 15 March 2009 outside balcony panorama 3.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_York_15_March_2009_outside_balcony_panorama_3.jpg) | Public domain | User:Ultra7 | 2009-03-15 | 272 m |
| skyline | [A view from The Yorkshire Wheel, National Rail Museum, York - geograph.org.uk - 851587.jpg](https://commons.wikimedia.org/wiki/File:A_view_from_The_Yorkshire_Wheel,_National_Rail_Museum,_York_-_geograph.org.uk_-_851587.jpg) | CC BY-SA 2.0 | Brian Robert Marshall | 2008-06-16 | 287 m |
| landmark | [National Railway Museum - I - 15206486407.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_-_I_-_15206486407.jpg) | CC BY-SA 2.0 | Juan Enrique Gilardi | 2014-06-06 | 37 m |
| landmark | [National Railway Museum - I - 15389842711.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_-_I_-_15389842711.jpg) | CC BY-SA 2.0 | Juan Enrique Gilardi | 2014-06-06 | 37 m |
| landmark | [National Railway Museum - I - 15206224709.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_-_I_-_15206224709.jpg) | CC BY-SA 2.0 | Juan Enrique Gilardi | 2014-06-06 | 37 m |
| landmark | [National Railway Museum - I - 15206496417.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_-_I_-_15206496417.jpg) | CC BY-SA 2.0 | Juan Enrique Gilardi | 2014-06-06 | 37 m |
| landmark | [National Railway Museum - I - 15206499547.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_-_I_-_15206499547.jpg) | CC BY-SA 2.0 | Juan Enrique Gilardi | 2014-06-06 | 37 m |
| landmark | [National Railway Museum - I - 15392726382.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_-_I_-_15392726382.jpg) | CC BY-SA 2.0 | Juan Enrique Gilardi | 2014-06-06 | – |
| landmark | [National Railway Museum - I - 15206372140.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_-_I_-_15206372140.jpg) | CC BY-SA 2.0 | Juan Enrique Gilardi | 2014-06-06 | – |
| landmark | [National Railway Museum - I - 15392735682.jpg](https://commons.wikimedia.org/wiki/File:National_Railway_Museum_-_I_-_15392735682.jpg) | CC BY-SA 2.0 | Juan Enrique Gilardi | 2014-06-06 | – |
| rolling-stock | [Stationary passengers in front of a stationary train - geograph.org.uk - 5441082.jpg](https://commons.wikimedia.org/wiki/File:Stationary_passengers_in_front_of_a_stationary_train_-_geograph.org.uk_-_5441082.jpg) | CC BY-SA 2.0 | Ceri Thomas | 2015-09-26 | – |
| rolling-stock | [The modern railway - geograph.org.uk - 8435691.jpg](https://commons.wikimedia.org/wiki/File:The_modern_railway_-_geograph.org.uk_-_8435691.jpg) | CC BY-SA 2.0 | Jonathan Wilkins | 2026-09-28 | – |
| rolling-stock | [Train for Doncaster - geograph.org.uk - 3501018.jpg](https://commons.wikimedia.org/wiki/File:Train_for_Doncaster_-_geograph.org.uk_-_3501018.jpg) | CC BY-SA 2.0 | DS Pugh | 2013-06-08 | – |

### Street level

| Source | Image | Licence | Date | Heading | 360° | Distance / shows |
| --- | --- | --- | --- | --- | --- | --- |
| panoramax | [2db243e3](https://api.panoramax.xyz/#focus=pic&pic=2db243e3-2a5c-4300-b083-19169b0bf82a) | CC-BY-SA-4.0 | 2022-10-17 | – | yes | 41 m |
| panoramax | [f276503a](https://api.panoramax.xyz/#focus=pic&pic=f276503a-2b78-43a1-86e3-96b0fa7227dd) | CC-BY-SA-4.0 | 2025-03-12 | 181 | – | 96 m |
| panoramax | [88231527](https://api.panoramax.xyz/#focus=pic&pic=88231527-a3bf-42a3-bb06-1b55971d7007) | CC-BY-SA-4.0 | 2025-03-12 | 200 | – | 98 m |
| panoramax | [e9a51440](https://api.panoramax.xyz/#focus=pic&pic=e9a51440-b567-4da5-9cf8-4186e503ee48) | CC-BY-SA-4.0 | 2022-10-18 | – | yes | 133 m |
| panoramax | [d74a6d36](https://api.panoramax.xyz/#focus=pic&pic=d74a6d36-2966-41a1-8dea-39b4b69278f6) | CC-BY-SA-4.0 | 2022-10-18 | 290 | yes | 137 m |
| panoramax | [b0afe5d2](https://api.panoramax.xyz/#focus=pic&pic=b0afe5d2-258c-4ad3-8fb6-444d2d4b8495) | CC-BY-SA-4.0 | 2022-10-18 | 290 | yes | 146 m |
| panoramax | [4a9ded3e](https://api.panoramax.xyz/#focus=pic&pic=4a9ded3e-6204-44b7-8ed0-74d364c3325f) | CC-BY-SA-4.0 | 2022-10-26 | – | yes | 149 m |
| panoramax | [ea7cd727](https://api.panoramax.xyz/#focus=pic&pic=ea7cd727-dbb3-409b-a217-e0bb1f779e87) | CC-BY-SA-4.0 | 2022-10-18 | – | yes | 151 m |
| panoramax | [cde35b08](https://api.panoramax.xyz/#focus=pic&pic=cde35b08-3461-4765-8ed8-96cc7534d165) | CC-BY-SA-4.0 | 2022-10-18 | 260 | yes | 172 m |
| panoramax | [a7caad20](https://api.panoramax.xyz/#focus=pic&pic=a7caad20-42ec-4a58-9c4a-a58c0c4a2f76) | CC-BY-SA-4.0 | 2025-03-17 | – | yes | 181 m |

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| cab-ride | [York to Newcastle \| Real Time Cab Ride in 4K](https://www.youtube.com/watch?v=gaqZQxR1Bu0) | [0:00](https://www.youtube.com/watch?v=gaqZQxR1Bu0&t=0s) departure: platform, station throat and first kilometres (inferred from the title) | 1:03:51 | YouTube standard licence (link only) | 1y ago |
| cab-ride | [Blackpool North to York Cab Ride - Beautiful Britain through stunning countryside](https://www.youtube.com/watch?v=hG6F9xqkMCM) | [2:14:59](https://www.youtube.com/watch?v=hG6F9xqkMCM&t=8099s) arrival: last 5 minutes into the station (inferred from the title) | 2:19:59 | YouTube standard licence (link only) | 2mo ago |
| walking | [Beautiful York, Shambles to Station 4k Walking Tour \| 4K HD 60fps](https://www.youtube.com/watch?v=-EEqji8nYJM) | [0:53](https://www.youtube.com/watch?v=-EEqji8nYJM&t=53s) chapter: York Castle Museum; [14:05](https://www.youtube.com/watch?v=-EEqji8nYJM&t=845s) chapter: York Market; [16:00](https://www.youtube.com/watch?v=-EEqji8nYJM&t=960s) chapter: York Chocolate Story | 44:21 | YouTube standard licence (link only) | 8mo ago |
| walking | [A Walk Through York Railway Station, York, England](https://www.youtube.com/watch?v=IQksZSC6YIc) | [0:00](https://www.youtube.com/watch?v=IQksZSC6YIc&t=0s) whole video (no chapter names the station) | 5:04 | YouTube standard licence (link only) | 11y ago |
| drone | [York, England 🇬🇧 \| 4K Drone Footage](https://www.youtube.com/watch?v=qVIHCfd9WeA) | [0:00](https://www.youtube.com/watch?v=qVIHCfd9WeA&t=0s) whole video (no chapter names the station) | 4:44 | YouTube standard licence (link only) | 5y ago |
| drone | [York - Cinematic Drone Footage](https://www.youtube.com/watch?v=N86wysMjrnU) | [0:00](https://www.youtube.com/watch?v=N86wysMjrnU&t=0s) whole video (no chapter names the station) | 6:23 | YouTube standard licence (link only) | 4mo ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [Environment Agency LiDAR composite DSM/DTM (England)](https://environment.data.gov.uk/survey) | Open Government Licence v3 | 1 m / 50 cm surface model | surface heights may be used with attribution |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Chapter House \| York Minster](https://sketchfab.com/3d-models/none-e4d83e1383ac45138d339176d1bc7bfa) | Standard (view only; no licence label) | 2021-02-02 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [SF Street Art 26 - 24th & York Mini Park](https://sketchfab.com/3d-models/none-d978d8b9a4f44b00861d11ee8c683584) | CC Attribution-NonCommercial-ShareAlike | 2021-01-24 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [New York City. Manhattan](https://sketchfab.com/3d-models/none-372bc495b3a941308f4a3198bc45e17b) | CC Attribution | 2020-10-27 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [New York downtown](https://sketchfab.com/3d-models/none-dd11841bba9e449f93a1bca38688753c) | Standard (view only; no licence label) | 2022-10-15 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [New York blvd.](https://sketchfab.com/3d-models/none-ed0701bcb94c4b1692bd97a54df19ad7) | CC Attribution | 2021-02-17 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Penn Station](https://sketchfab.com/3d-models/none-aee7c1431f64499bb07e36467c6f2100) | CC Attribution | 2021-07-11 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Broadway Station, Subway G Train, Brooklyn](https://sketchfab.com/3d-models/none-cd87f2ad57ca41b6acbcca9a2f343c7e) | Standard (view only; no licence label) | 2021-06-01 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Aerial Scan Radar Station Camp Hero, Montauk NY](https://sketchfab.com/3d-models/none-cfcc5b989fa5450999ec1126e786a51d) | CC Attribution | 2016-08-19 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Wall Street Subway Station - Real Virtual Zone](https://sketchfab.com/3d-models/none-f9fcbdb048c1441eb24358201409c8a1) | Standard (view only; no licence label) | 2016-01-30 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Grand Central Terminal, New York - Vault](https://sketchfab.com/3d-models/none-d9be382209094dd59e211937c2eab53c) | Editorial | 2020-02-19 | reference only unless the licence is CC |

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/york.json](osm/york.json), [ring B massing](osm/york.massing.json.gz).
