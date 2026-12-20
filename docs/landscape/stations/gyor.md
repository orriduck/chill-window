# 007 · Győr

Hungary · region `danube` · tier regional · style `swiss-gleishalle` · platform left in game · travel bearing 62° (stop track under the platform (-290 to 60 m along)

OSM station: [Győr (node/91687004)](https://www.openstreetmap.org/node/91687004) at 47.682085, 17.634827; name-match, 429 m from the route-table point. The stop sits on the nearest open-air track, 4.7 m to the left (way/348178834). Views: [OSM](https://www.openstreetmap.org/#map=16/47.6821224/17.6347981), [Google Earth 3D](https://earth.google.com/web/@47.6821224,17.6347981,121a,1500d,35y,62h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/47.6821224/17.6347981), [Mapillary](https://www.mapillary.com/app/?lat=47.6821224&lng=17.6347981&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/47.6821224/17.6347981)

![2 km OSM map of Győr](maps/gyor.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 10 m along): about 65 m along the track × 27 m deep, footprint 1,369 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 5 platform features within 800 m (5 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 10 buildings, median 9.6 m (yes, hotel); right: 11 buildings, median 8 m (yes, retail).
- **Road pattern**: 18 km of road per km² (town streets); main roads near the station: Baross Gábor út, Tihanyi Árpád út, Újlak utca, Petőfi híd, Szent István út.
- **Landmarks**:  (building:train_station, 79 m);  (building:train_station, 109 m); Városháza (building:yes, 126 m); Városháza (building:yes, 140 m).
- **Water**: Rába, Mosoni-Duna, 3-as tó.
- **Far ring (2–5 km)**: 2 % of its buildings are seen from the track (54 of 475 tiles); the far skyline rises above the near one in 6 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks VÉDA kapu (282°, 6.5 km), Klatsmányi híd (46°, 7.0 km), tower (111°, 7.0 km), Világosvár (194°, 7.2 km); flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,733 (507) |
| Building cover | 17.4 % |
| Height or levels tagged | 19.6 % (median 3 levels, median 11.2 m, max 45 m) |
| Height spread | 0-6 m: 112, 6-12 m: 604, 12-20 m: 452, 20-40 m: 151, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (3.7 % tagged) | flat 54.6 %, gabled 26.1 %, hipped 8.4 %, pyramidal 2.8 %, half-hipped 2.4 %, many 1.6 % |
| Building types | yes 76.7 %, apartments 14.9 %, garages 0.9 %, retail 0.8 %, office 0.7 %, house 0.7 %, university 0.6 %, school 0.5 % |
| Materials / colours | plaster (6), glass (3), brick (1), white (5), yellow (2) |
| Roads | 226 km, 18 km/km² (main roads 2.9 km/km²) |
| Rail | rail:siding 23.08 km, rail 14.81 km, rail:spur 4.99 km, rail:yard 4.73 km, disused:spur 3.24 km |
| Land use | residential 49.3 %, park 12.4 %, industrial 8.3 %, forest 5.9 %, commercial 5.6 %, water 3.6 %, parking 3.6 % |
| Platforms / canopies / landmarks | 5 / 1 / 199 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 507 | 0.22 | 46.9 % | 28.6 % | 7,477 | 12 |
| B 0.5–2 km massing | 6,226 | 1.97 | 17.4 % | 12.3 % | 77,464 | 15 |
| C 2–5 km tiles (seen tiles only) | 10,407 | 3.52 | 1.3 % | 2 % | 1,770 | 8 |
| **Total** | | | | | **86,711** (14.2 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 157.7 km of main road and 82.2 km of main line within 10 km; land use farmland 66.5 %, forest 12.5 %, residential 12.2 %, water 3.5 %, industrial 2.6 %.

Far landmarks: Audi Aréna (building:yes, 3.0 km); Magvassy Mihály Sportcsarnok (building:yes, 3.1 km); building:yes (building:yes, 3.5 km); building:yes (building:yes, 3.5 km); tower (tower, 4.9 km); tower (tower, 4.2 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 20 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 4 % of buildings.

## References

Collected 2026-12-20. Sources: wikidata ok, commons ok (27), panoramax ok (6), mapillary needs-token, kartaview blocked, sketchfab ok (10), youtube ok (5), manual none (0). Links only; nothing is copied into the repo.

Wikidata [Q3096600](https://www.wikidata.org/wiki/Q3096600), [Wikipedia](https://en.wikipedia.org/wiki/Gy%C5%91r_railway_station).

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [Győr, vasútállomás, 32.jpg](https://commons.wikimedia.org/wiki/File:Gy%C5%91r,_vas%C3%BAt%C3%A1llom%C3%A1s,_32.jpg) | CC BY-SA 4.0 | Random photos 1989 | 2023-07-12 | – |
| exterior | [Főpályaudvar, szivárvány, 2020 Győr.jpg](https://commons.wikimedia.org/wiki/File:F%C5%91p%C3%A1lyaudvar,_sziv%C3%A1rv%C3%A1ny,_2020_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2020-07 | 57 m |
| exterior | [Győr, vasútállomás, 89.jpg](https://commons.wikimedia.org/wiki/File:Gy%C5%91r,_vas%C3%BAt%C3%A1llom%C3%A1s,_89.jpg) | CC0 | Random photos 1989 | 2024-07-30 | 72 m |
| exterior | [Főpályaudvar, Vontatási Telep, 2019 Győr.jpg](https://commons.wikimedia.org/wiki/File:F%C5%91p%C3%A1lyaudvar,_Vontat%C3%A1si_Telep,_2019_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2019-07 | 137 m |
| exterior | [Főpályaudvar és Baross híd, 2020 Győr.jpg](https://commons.wikimedia.org/wiki/File:F%C5%91p%C3%A1lyaudvar_%C3%A9s_Baross_h%C3%ADd,_2020_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2020-07 | 176 m |
| exterior | [Hauptbahnhof und Baross-Brücke, 2020 Győr.jpg](https://commons.wikimedia.org/wiki/File:Hauptbahnhof_und_Baross-Br%C3%BCcke,_2020_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2020-07 | 213 m |
| platform | [Single platform indicator at Győr.jpg](https://commons.wikimedia.org/wiki/File:Single_platform_indicator_at_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Metrophil | 2019-06-11 | 70 m |
| interior | [Tanácsház (4402. számú műemlék) 3.jpg](https://commons.wikimedia.org/wiki/File:Tan%C3%A1csh%C3%A1z_(4402._sz%C3%A1m%C3%BA_m%C5%B1eml%C3%A9k)_3.jpg) | CC BY-SA 2.5 hu | enpe | 2011-04-16 | 134 m |
| interior | [Town Hall ( Varoshaz) - panoramio (1).jpg](https://commons.wikimedia.org/wiki/File:Town_Hall_(_Varoshaz)_-_panoramio_(1).jpg) | CC BY 3.0 | Mister No | Taken on 5 | 188 m |
| interior | [Győr City Hall tower.jpg](https://commons.wikimedia.org/wiki/File:Gy%C5%91r_City_Hall_tower.jpg) | CC BY-SA 3.0 | MrPanyGoff | 2013-08-25 | 205 m |
| interior | [Town Hall ( Varoshaz) - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Town_Hall_(_Varoshaz)_-_panoramio.jpg) | CC BY 3.0 | Mister No | Taken on 5 | 206 m |
| interior | [Дождливой ночью - panoramio.jpg](https://commons.wikimedia.org/wiki/File:%D0%94%D0%BE%D0%B6%D0%B4%D0%BB%D0%B8%D0%B2%D0%BE%D0%B9_%D0%BD%D0%BE%D1%87%D1%8C%D1%8E_-_panoramio.jpg) | CC BY 3.0 | vivali | Taken on 2 | 115 m |
| interior | [Győr, Városháza, 19.jpg](https://commons.wikimedia.org/wiki/File:Gy%C5%91r,_V%C3%A1rosh%C3%A1za,_19.jpg) | CC0 | Christo | 2024-11-30 | – |
| street | [Plaques of the 1956 Hungarian Revolution by Szigethy Foundation, 2017 Győr.jpg](https://commons.wikimedia.org/wiki/File:Plaques_of_the_1956_Hungarian_Revolution_by_Szigethy_Foundation,_2017_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2017 | – |
| street | [Plaque-relief of the Győr victims of Holocaust by Sándor Sebestyén, 2017 Győr.jpg](https://commons.wikimedia.org/wiki/File:Plaque-relief_of_the_Gy%C5%91r_victims_of_Holocaust_by_S%C3%A1ndor_Sebesty%C3%A9n,_2017_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2017 | 80 m |
| street | [Révai Miklós high school entry, 2020 Győr.jpg](https://commons.wikimedia.org/wiki/File:R%C3%A9vai_Mikl%C3%B3s_high_school_entry,_2020_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2020-07 | 126 m |
| street | [Révai Miklós high school, CoA relief, 2020 Győr.jpg](https://commons.wikimedia.org/wiki/File:R%C3%A9vai_Mikl%C3%B3s_high_school,_CoA_relief,_2020_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2020-07 | 133 m |
| street | [Megyeháza téri szökőkút és Aradi vértanúk útja 22, 2018 Győr.jpg](https://commons.wikimedia.org/wiki/File:Megyeh%C3%A1za_t%C3%A9ri_sz%C3%B6k%C5%91k%C3%BAt_%C3%A9s_Aradi_v%C3%A9rtan%C3%BAk_%C3%BAtja_22,_2018_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2018-07 | 196 m |
| street | [Megyeháza téri szökőkút és a Szent István út 10 műemlék épülete, 2018 Győr.jpg](https://commons.wikimedia.org/wiki/File:Megyeh%C3%A1za_t%C3%A9ri_sz%C3%B6k%C5%91k%C3%BAt_%C3%A9s_a_Szent_Istv%C3%A1n_%C3%BAt_10_m%C5%B1eml%C3%A9k_%C3%A9p%C3%BClete,_2018_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2018-07 | 209 m |
| aerial | [Az egykori Frigyes Laktanya romjaiból új életre kelt negyed, a Leier City Center, Győr.jpg](https://commons.wikimedia.org/wiki/File:Az_egykori_Frigyes_Laktanya_romjaib%C3%B3l_%C3%BAj_%C3%A9letre_kelt_negyed,_a_Leier_City_Center,_Gy%C5%91r.jpg) | CC BY-SA 4.0 | Molnár Attila www.dronephoto.hu | 2017-07-19 | 480 m |
| skyline | [City view from Győr (2).jpg](https://commons.wikimedia.org/wiki/File:City_view_from_Gy%C5%91r_(2).jpg) | CC BY 4.0 | MOs810 | 2023-07-21 | – |
| area | [D 40147 "Hortobágy" Wien - Lviv (45912392202).jpg](https://commons.wikimedia.org/wiki/File:D_40147_%22Hortob%C3%A1gy%22_Wien_-_Lviv_(45912392202).jpg) | CC BY-SA 2.0 | Dining Car from Wien | 2018-11-16 | 90 m |
| area | [Flower bed, Ferdinándváros, 2018 Győr.jpg](https://commons.wikimedia.org/wiki/File:Flower_bed,_Ferdin%C3%A1ndv%C3%A1ros,_2018_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2018-07 | 91 m |
| area | [Memorial of the 1848-49 Revolution by Béla Markup, 2011-01-05 Győr, Hungary - panoramio (23).jpg](https://commons.wikimedia.org/wiki/File:Memorial_of_the_1848-49_Revolution_by_B%C3%A9la_Markup,_2011-01-05_Gy%C5%91r,_Hungary_-_panoramio_(23).jpg) | CC BY 3.0 | Mister No | Taken on 5 | 109 m |
| rolling-stock | [ÖBB 1116 221, Győr, vasútállomás, RailJet.jpg](https://commons.wikimedia.org/wiki/File:%C3%96BB_1116_221,_Gy%C5%91r,_vas%C3%BAt%C3%A1llom%C3%A1s,_RailJet.jpg) | CC0 | Random photos 1989 | 2023-12-31 | – |
| rolling-stock | [MAV M41 locomotive at Gyor, Hungary. (6689757383).jpg](https://commons.wikimedia.org/wiki/File:MAV_M41_locomotive_at_Gyor,_Hungary._(6689757383).jpg) | CC BY-SA 2.0 | photobeppus | 2006-09-01 | 77 m |
| rolling-stock | [Railjet ÖBB 9181 1116 220-5, 2020 Győr.jpg](https://commons.wikimedia.org/wiki/File:Railjet_%C3%96BB_9181_1116_220-5,_2020_Gy%C5%91r.jpg) | CC BY-SA 3.0 | Globetrotter19 | 2020-07 | 108 m |

### Street level

| Source | Image | Licence | Date | Heading | 360° | Distance / shows |
| --- | --- | --- | --- | --- | --- | --- |
| panoramax | [320da4cf](https://api.panoramax.xyz/#focus=pic&pic=320da4cf-7d01-442f-a40a-81f6b8674780) | CC-BY-SA-4.0 | 2026-07-15 | 103 | – | 160 m |
| panoramax | [c1433e9a](https://api.panoramax.xyz/#focus=pic&pic=c1433e9a-46d2-426f-9832-8f783d3d2018) | CC-BY-SA-4.0 | 2026-07-15 | 171 | – | 171 m |
| panoramax | [27eff173](https://api.panoramax.xyz/#focus=pic&pic=27eff173-eabf-473c-89bf-9169616c98de) | CC-BY-SA-4.0 | 2026-07-14 | 143 | – | 172 m |
| panoramax | [06ac0b36](https://api.panoramax.xyz/#focus=pic&pic=06ac0b36-07fd-4b50-a1ac-f3d028d2109f) | CC-BY-SA-4.0 | 2026-07-15 | 158 | – | 177 m |
| panoramax | [e39ba0a0](https://api.panoramax.xyz/#focus=pic&pic=e39ba0a0-74ed-4794-bd71-05d20f92f9e5) | CC-BY-SA-4.0 | 2026-07-14 | 128 | – | 181 m |
| panoramax | [1c2a92fa](https://api.panoramax.xyz/#focus=pic&pic=1c2a92fa-aea2-4a6b-a387-a0ea03928c8e) | CC-BY-SA-4.0 | 2026-07-15 | 171 | – | 184 m |

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| cab-ride | [Cab Ride Győr  - Celldömölk (MÁV Line 10 , Hungary) train driver's view in 4K](https://www.youtube.com/watch?v=6nBkb9WudUs) | [0:53](https://www.youtube.com/watch?v=6nBkb9WudUs&t=53s) chapter: Győr; [3:35](https://www.youtube.com/watch?v=6nBkb9WudUs&t=215s) chapter: Győr-Gyárváros; [5:57](https://www.youtube.com/watch?v=6nBkb9WudUs&t=357s) chapter: LINE #10 (GYŐR–CELLDÖMÖLK) | 1:12:07 | YouTube standard licence (link only) | 3y ago |
| walking | [【4K】Győr Railway Station Tour: Exterior to Interior Walk (Virtual Walk) - With Captions【CC】](https://www.youtube.com/watch?v=kqonoId8qXo) | [0:00](https://www.youtube.com/watch?v=kqonoId8qXo&t=0s) whole video (no chapter names the station) | 7:31 | YouTube standard licence (link only) | 1y ago |
| walking | [Győr 🇭🇺 Hungary 🇭🇺 Autumn Walking Tour 2025【4K 60FPS】](https://www.youtube.com/watch?v=dLo02cA1enc) | [3:21](https://www.youtube.com/watch?v=dLo02cA1enc&t=201s) chapter: Káptalandomb / Basilica of Győr; [23:42](https://www.youtube.com/watch?v=dLo02cA1enc&t=1422s) chapter: Bajcsy-Zsilinszky street / National Theater of Győr; [30:36](https://www.youtube.com/watch?v=dLo02cA1enc&t=1836s) chapter: Győr Town Hall | 33:10 | YouTube standard licence (link only) | 1y ago |
| drone | [Győr, Hungary, Old Town (aerial drone)](https://www.youtube.com/watch?v=EaRmh-d_0zQ) | [0:00](https://www.youtube.com/watch?v=EaRmh-d_0zQ&t=0s) whole video (no chapter names the station) | 1:21 | YouTube standard licence (link only) | 5y ago |
| drone | [Nighttime Magic in Győr, Hungary - Stunning Drone Footage](https://www.youtube.com/watch?v=3vfh_BTzPXk) | [0:00](https://www.youtube.com/watch?v=3vfh_BTzPXk&t=0s) whole video (no chapter names the station) | 1:42 | YouTube standard licence (link only) | 2y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [the sculpture of the Milk Dripping Kofa - Győr](https://sketchfab.com/3d-models/none-069d5f70b8754576b03f724f225a7b95) | CC Attribution | 2024-06-29 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Győr Várkazamata](https://sketchfab.com/3d-models/none-3b5a64ef7241456e89fb93644fa6f808) | CC Attribution | 2026-10-04 | reference only unless the licence is CC |
| Sketchfab photogrammetry | [Győr - Szechenyi Square  - modell](https://sketchfab.com/3d-models/none-e271ee3057a34c4893516ed5655065e2) | CC Attribution | 2023-08-23 | reference only unless the licence is CC |
| Sketchfab model | [Csarnok_Győr](https://sketchfab.com/3d-models/none-77ce04a3b13f4b94857d7a8ff8f93503) | CC Attribution | 2020-11-16 | reference only unless the licence is CC |
| Sketchfab model | [Kriegerdenkmal](https://sketchfab.com/3d-models/none-fc782802decf45a6b34470e796cd66b2) | CC Attribution-NonCommercial | 2025-11-01 | reference only unless the licence is CC |
| Sketchfab model | [Miklós Radnóti](https://sketchfab.com/3d-models/none-1031ad584c62465487fffc05723561bf) | CC Attribution-NonCommercial | 2025-11-05 | reference only unless the licence is CC |
| Sketchfab model | [Kirchenruine](https://sketchfab.com/3d-models/none-0052781922004fa5a31476e40292a52b) | CC Attribution-NonCommercial | 2025-11-01 | reference only unless the licence is CC |
| Sketchfab model | [Railroad crossing](https://sketchfab.com/3d-models/none-240a1dabbed444bc90d0120d3421d261) | Standard (view only; no licence label) | 2017-11-22 | reference only unless the licence is CC |
| Sketchfab model | [Bootsfahrerdenkmal](https://sketchfab.com/3d-models/none-c183fe92aeb9476fab258f44b11d7baf) | CC Attribution-NonCommercial | 2025-11-01 | reference only unless the licence is CC |
| Sketchfab model | [House GE](https://sketchfab.com/3d-models/none-f39403a82917489a9fb73842b3639d5d) | CC Attribution | 2021-11-11 | reference only unless the licence is CC |

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-19T21:20:56Z). Terrain: AWS Terrain Tiles. Data: [osm/gyor.json](osm/gyor.json), [ring B massing](osm/gyor.massing.json.gz).
