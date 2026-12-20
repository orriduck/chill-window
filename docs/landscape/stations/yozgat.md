# 019 · Yozgat YHT

Türkiye · region `anatolia` · tier regional · style `granite-terminal` · platform left in game · travel bearing 72.2° (stop track under the platform (-290 to 60 m along)

OSM station: not found at 39.758201, 34.840114; override, 5460 m from the route-table point. The stop sits on the nearest open-air track, 37.1 m to the right (way/903781712). Views: [OSM](https://www.openstreetmap.org/#map=16/39.7578832/34.8402459), [Google Earth 3D](https://earth.google.com/web/@39.7578832,34.8402459,1280a,1500d,35y,72h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/39.7578832/34.8402459), [Mapillary](https://www.mapillary.com/app/?lat=39.7578832&lng=34.8402459&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/39.7578832/34.8402459)

![2 km OSM map of Yozgat YHT](maps/yozgat.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -1 m along): about 56 m along the track × 32 m deep, footprint 1,490 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 3.3 km of road per km² (sparse, rural); main roads near the station: none mapped within 600 m.
- **Far ring (2–5 km)**: 2 % of its buildings are seen from the track (1 of 21 tiles); the far skyline rises above the near one in 11 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Namazgah Cami (332°, 7.2 km), Çengeltepe Höyüğü (348°, 7.4 km), Nakıp Zade Cami (337°, 7.4 km), Kayyumzade Cami (336°, 7.6 km); highest terrain silhouette 5.5° at bearing 324°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 333 (63) |
| Building cover | 0.4 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 99.1 %, school 0.3 %, mosque 0.3 %, train_station 0.3 % |
| Materials / colours | – |
| Roads | 41.7 km, 3.3 km/km² (main roads 0.5 km/km²) |
| Rail | rail 8 km, rail:siding 3.05 km, rail:crossover 0.17 km |
| Land use | unmapped 95.4 %, residential 3.4 %, railway 0.6 %, cemetery 0.2 %, park 0.1 %, water 0.1 %, parking 0 % |
| Platforms / canopies / landmarks | 2 / 0 / 2 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 63 | 0.01 | 0 % | 71.4 % | 795 | 12 |
| B 0.5–2 km massing | 270 | 0.05 | 0 % | 14.1 % | 3,042 | 3 |
| C 2–5 km tiles (seen tiles only) | 51 | 0.11 | 3.9 % | 2 % | 10 | 8 |
| **Total** | | | | | **3,847** (0.6 % of the 610,000 headroom) | **23** (10.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 1000, 0 m along the track (no surface track at -2000, -1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 38.4 km of main road and 40.5 km of main line within 10 km; land use unmapped 86.3 %, residential 5.8 %, farmland 3.7 %, forest 3.1 %, park 0.6 %.

Far landmarks: tower (tower, 4.1 km); tower (tower, 4.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 95.4 % of the circle has no land-use polygon.

## References

Collected 2026-12-20. Sources: wikidata no-wikidata-tag, commons ok (7), panoramax empty (0), mapillary needs-token, kartaview blocked, sketchfab ok (4), youtube ok (4), manual none (0). Links only; nothing is copied into the repo.


### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| skyline | [20250928 View from aircraft in Turkey 01 (54005).jpg](https://commons.wikimedia.org/wiki/File:20250928_View_from_aircraft_in_Turkey_01_(54005).jpg) | CC BY 4.0 | Sergey A. | 28 Septemb | – |
| skyline | [20250928 View from aircraft in Turkey 01 (85298).jpg](https://commons.wikimedia.org/wiki/File:20250928_View_from_aircraft_in_Turkey_01_(85298).jpg) | CC BY 4.0 | Sergey A. | 28 Septemb | – |
| skyline | [20250928 View from aircraft in Turkey 01 (15717).jpg](https://commons.wikimedia.org/wiki/File:20250928_View_from_aircraft_in_Turkey_01_(15717).jpg) | CC BY 4.0 | Sergey A. | 28 Septemb | – |
| landmark | [SAAT KULESİ 2000 - panoramio.jpg](https://commons.wikimedia.org/wiki/File:SAAT_KULES%C4%B0_2000_-_panoramio.jpg) | CC BY-SA 3.0 | nurettingülay(from T… | Taken on 2 | 7663 m |
| landmark | [Çapanoğlu Büyük Camii - panoramio - Ömer Faruk.jpg](https://commons.wikimedia.org/wiki/File:%C3%87apano%C4%9Flu_B%C3%BCy%C3%BCk_Camii_-_panoramio_-_%C3%96mer_Faruk.jpg) | CC BY 3.0 | Ömer Faruk | 10 Septemb | 7703 m |
| landmark | [Çapanoğlu Büyük Camii - panoramio - Ömer Faruk (1).jpg](https://commons.wikimedia.org/wiki/File:%C3%87apano%C4%9Flu_B%C3%BCy%C3%BCk_Camii_-_panoramio_-_%C3%96mer_Faruk_(1).jpg) | CC BY 3.0 | Ömer Faruk | 10 Septemb | 7737 m |
| landmark | [Çapanoğlu Büyük Camii - panoramio.jpg](https://commons.wikimedia.org/wiki/File:%C3%87apano%C4%9Flu_B%C3%BCy%C3%BCk_Camii_-_panoramio.jpg) | CC BY 3.0 | Ömer Faruk | 10 Septemb | 7750 m |

### Street level

_No open street-level imagery found near the station._

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| walking | [Peaceful Winter Night Stroll in Yozgat 🌨️ \| No Talking Walking Tour (Part 3)](https://www.youtube.com/watch?v=EZkgdcPM3eM) | [0:00](https://www.youtube.com/watch?v=EZkgdcPM3eM&t=0s) whole video (no chapter names the station) | 15:12 | YouTube standard licence (link only) | 13h ago |
| walking | [Peaceful Winter Night Stroll in Yozgat 🌨️ \| No Talking Walking Tour (Part 1)](https://www.youtube.com/watch?v=E5i5heLXpd0) | [0:00](https://www.youtube.com/watch?v=E5i5heLXpd0&t=0s) whole video (no chapter names the station) | 16:46 | YouTube standard licence (link only) | 14h ago |
| drone | [YOZGAT YÜKSEK HIZLI TREN İSTASYONU DRONE GÖRÜNTÜLERİ - En son hali](https://www.youtube.com/watch?v=VKHGPyH-1KQ) | [0:00](https://www.youtube.com/watch?v=VKHGPyH-1KQ&t=0s) whole video (no chapter names the station) | 1:12 | YouTube standard licence (link only) | 4y ago |
| drone | [Yozgat Drone İle Görüntü 2019](https://www.youtube.com/watch?v=mKl1-PFT71o) | [0:00](https://www.youtube.com/watch?v=mKl1-PFT71o&t=0s) whole video (no chapter names the station) | 1:39 | YouTube standard licence (link only) | 7y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Şenerler Madencilik (Yozgat / Saraykent)](https://sketchfab.com/3d-models/none-d550b6db40fa4e9da928df3d42755f0b) | Standard (view only; no licence label) | 2019-05-22 | reference only unless the licence is CC |
| Sketchfab model | [Yozgat Kazankaya Kanyonu 3D](https://sketchfab.com/3d-models/none-ecd06d22a7304798bc78423818f2e35a) | Standard (view only; no licence label) | 2025-08-18 | reference only unless the licence is CC |
| Sketchfab model | [TOKI_YOZGAT](https://sketchfab.com/3d-models/none-df30231535d6489c98a01a37890fa8d8) | Standard (view only; no licence label) | 2025-02-24 | reference only unless the licence is CC |
| Sketchfab model | [LBA Sherd from Alisar Hoyuk](https://sketchfab.com/3d-models/none-efb11079efee4b9b95b176d4f72a0acc) | Standard (view only; no licence label) | 2016-05-12 | reference only unless the licence is CC |

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-19T21:20:56Z). Terrain: AWS Terrain Tiles. Data: [osm/yozgat.json](osm/yozgat.json), [ring B massing](osm/yozgat.massing.json.gz).
