# 032 · Aral

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform right in game · travel bearing 97.7° (stop track under the platform, -290 to +60 m along)

OSM station: [Арал теңізі (node/1802312886)](https://www.openstreetmap.org/node/1802312886) at 46.80118, 61.675161; name-match, 414 m from the route-table point. The stop sits on the nearest open-air track, 3.8 m to the left (way/1468604927). Views: [OSM](https://www.openstreetmap.org/#map=16/46.801214/61.6751675), [Google Earth 3D](https://earth.google.com/web/@46.801214,61.6751675,58a,1500d,35y,98h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/46.801214/61.6751675), [Mapillary](https://www.mapillary.com/app/?lat=46.801214&lng=61.6751675&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/46.801214/61.6751675)

![2 km OSM map of Aral](maps/aral.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -6 m along): about 48 m along the track × 15 m deep, footprint 699 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 4 buildings, median 8 m (house, yes); right: 17 buildings, median 8 m (yes).
- **Road pattern**: 8.8 km of road per km² (town streets); main roads near the station: улица Нуржаубаева, улица Казыбек би, улица Бекетай би.
- **Far ring (2–5 km)**: 1.5 % of its buildings are seen from the track (26 of 176 tiles); the far skyline rises above the near one in 1 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,583 (407) |
| Building cover | 6.1 % |
| Height or levels tagged | 0.3 % (median 1 levels, median 3.2 m, max 10 m) |
| Height spread | 0-6 m: 12, 6-12 m: 3, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | gabled 100 % |
| Building types | yes 77.4 %, house 22.3 %, school 0.1 %, commercial 0 %, train_station 0 %, office 0 %, warehouse 0 %, mosque 0 % |
| Materials / colours | brick (1) |
| Roads | 111.1 km, 8.8 km/km² (main roads 1.03 km/km²) |
| Rail | rail 11 km, rail:siding 9.42 km, rail:spur 9.39 km, rail:yard 1.42 km, rail:crossover 0.31 km |
| Land use | residential 72.4 %, unmapped 8.2 %, scrub 7.7 %, construction 6 %, water 2.8 %, industrial 1.5 %, cemetery 0.8 % |
| Platforms / canopies / landmarks | 2 / 0 / 13 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 407 | 0.07 | 1 % | 30 % | 4,850 | 12 |
| B 0.5–2 km massing | 4,176 | 0.70 | 0.3 % | 12.9 % | 42,219 | 16 |
| C 2–5 km tiles (seen tiles only) | 3,174 | 0.56 | 0.1 % | 1.5 % | 760 | 8 |
| **Total** | | | | | **47,829** (7.8 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000 m along the track (no surface track at -2000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 20.9 km of main road and 52 km of main line within 10 km; land use unmapped 97.6 %, scrub 2.2 %, residential 0.1 %, industrial 0 %, cemetery 0 %.


## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Collected 2026-12-21. Sources: wikidata no-wikidata-tag, commons ok (3), panoramax empty (0), mapillary needs-token, kartaview empty (0), sketchfab ok (4), youtube empty (0), manual none (0). Links only; nothing is copied into the repo.


### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| area | [Арал IMG 20220612 201613.jpg](https://commons.wikimedia.org/wiki/File:%D0%90%D1%80%D0%B0%D0%BB_IMG_20220612_201613.jpg) | CC BY-SA 4.0 | Мағыпар | 2022-06-12 | – |
| area | [Арал IMG 20220612 201710.jpg](https://commons.wikimedia.org/wiki/File:%D0%90%D1%80%D0%B0%D0%BB_IMG_20220612_201710.jpg) | CC BY-SA 4.0 | Мағыпар | 2022-06-12 | – |
| area | [Арал MG 20220612 201634.jpg](https://commons.wikimedia.org/wiki/File:%D0%90%D1%80%D0%B0%D0%BB_MG_20220612_201634.jpg) | CC BY-SA 4.0 | Мағыпар | 2022-06-12 | – |

### Street level

_No open street-level imagery found near the station._

### Videos

_No video found. Search: [cab ride](https://www.youtube.com/results?search_query=Aral%20sea%20cab%20ride), [walking tour](https://www.youtube.com/results?search_query=Aral%20station%20walking%20tour), [drone](https://www.youtube.com/results?search_query=Aral%20sea%20drone)._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used with ODbL attribution; fills gaps where OSM has few buildings |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab model | [Fishing Rusty Boat](https://sketchfab.com/3d-models/none-52077d1271a94d1dbd2e1e4da4c7ecd8) | Standard (view only; no licence label) | 2026-01-08 | reference only unless the licence is CC |
| Sketchfab model | [Aral Tanker](https://sketchfab.com/3d-models/none-0e537aa5ce19489fb9d10abbd1907e26) | Standard (view only; no licence label) | 2016-04-23 | reference only unless the licence is CC |
| Sketchfab model | [skidstorm - aral](https://sketchfab.com/3d-models/none-46a99810522541a9a24ce3ccb47a72c7) | CC Attribution | 2026-12-14 | reference only unless the licence is CC |
| Sketchfab model | [Benzinfass Aral](https://sketchfab.com/3d-models/none-6a730738d9dc4884b51fb090e1a70bc0) | CC Attribution | 2017-03-15 | reference only unless the licence is CC |

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-19T21:20:56Z). Terrain: AWS Terrain Tiles. Data: [osm/aral.json](osm/aral.json), [ring B massing](osm/aral.massing.json.gz).
