# 143 · Fort Morgan

USA · region `great-plains` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 87.2° (stop track under the platform (-290 to 60 m along)

OSM station: [Fort Morgan (node/1539006510)](https://www.openstreetmap.org/node/1539006510) at 40.24708, -103.802865; name-match, 406 m from the route-table point. The stop sits on the nearest open-air track, 14.9 m to the right (way/48987964). Views: [OSM](https://www.openstreetmap.org/#map=16/40.24708/-103.802865), [Google Earth 3D](https://earth.google.com/web/@40.24708,-103.802865,1318a,1500d,35y,87h,60t,0r), [Overture](https://explore.overturemaps.org/#16.5/40.24708/-103.802865), [Mapillary](https://www.mapillary.com/app/?lat=40.24708&lng=-103.802865&z=17), [Commons map](https://commons.wikimedia.org/wiki/Special:Map/16/40.24708/-103.802865)

![2 km OSM map of Fort Morgan](maps/fort-morgan.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 6 m along): about 39 m along the track × 15 m deep, footprint 476 m², 3.6 m high, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 11 buildings, median 5.8 m (yes); right: 14 buildings, median 5 m (yes).
- **Road pattern**: 12.7 km of road per km² (town streets); main roads near the station: South Main Street, Main Street, Gateway Avenue, State Street, West Kiowa Avenue.
- **Landmarks**: Cover 4 (building:yes, 426 m); Cover 4 (building:yes, 428 m).
- **Water**: Upper Platte and Beaver Canal, Fort Morgan Canal.
- **Far ring (2–5 km)**: 21.1 % of its buildings are seen from the track (136 of 316 tiles); the far skyline rises above the near one in 5 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,597 (494) |
| Building cover | 8.7 % |
| Height or levels tagged | 78.2 % (median 1 levels, median 3.5 m, max 32.6 m) |
| Height spread | 0-6 m: 4275, 6-12 m: 89, 12-20 m: 8, 20-40 m: 7, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 97.1 %, house 2.1 %, retail 0.2 %, garage 0.2 %, school 0.1 %, roof 0.1 %, church 0.1 %, commercial 0 % |
| Materials / colours | – |
| Roads | 160 km, 12.7 km/km² (main roads 3.46 km/km²) |
| Rail | rail:spur 8.18 km, rail 4 km, rail:siding 2.15 km, rail:crossover 0.19 km |
| Land use | residential 52 %, unmapped 30.7 %, farmland 8.2 %, civic 2.4 %, industrial 2.4 %, park 1.6 %, cemetery 1.1 % |
| Platforms / canopies / landmarks | 1 / 0 / 15 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 494 | 0.12 | 67 % | 34.4 % | 6,893 | 12 |
| B 0.5–2 km massing | 5,103 | 0.98 | 79.3 % | 20 % | 63,870 | 16 |
| C 2–5 km tiles (seen tiles only) | 2,071 | 0.51 | 66.3 % | 21.1 % | 4,520 | 8 |
| **Total** | | | | | **75,283** (12.3 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 59.3 km of main road and 20.1 km of main line within 10 km; land use unmapped 69.6 %, farmland 18.7 %, park 9.3 %, water 1.4 %, forest 0.8 %.

Far landmarks: Rainbow Arch Bridge (yes, 2.5 km); tower (tower, 2.2 km); tower (tower, 2.2 km); tower (tower, 3.6 km); KFTM-AM (Fort Morgan) (tower, 3.9 km); KBRU-FM (Fort Morgan) (tower, 3.9 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Roof shape tagged on only 0 % of buildings.

## References

Collected 2026-12-27. Sources: wikidata ok, commons ok (1), panoramax empty (0), mapillary needs-token, kartaview empty (0), sketchfab ok (2), youtube ok (4), manual none (0). Links only; nothing is copied into the repo.

Wikidata [Q5471709](https://www.wikidata.org/wiki/Q5471709), [Wikipedia](https://en.wikipedia.org/wiki/Fort_Morgan_station).

### Photos (Wikimedia Commons)

| Shows (auto) | Photo | Licence | Author | Date | Distance |
| --- | --- | --- | --- | --- | --- |
| exterior | [Amtrak Station (Fort Morgan, Colorado).JPG](https://commons.wikimedia.org/wiki/File:Amtrak_Station_(Fort_Morgan,_Colorado).JPG) | CC BY-SA 3.0 | Jeffrey Beall | 2012-03-05 | 41 m |

### Street level

_No open street-level imagery found near the station._

### Videos

| Kind | Video | Station timestamps | Length | Licence | Published |
| --- | --- | --- | --- | --- | --- |
| walking | [6 months after Hometown Takeover, Ft Morgan seeing jump in tourism](https://www.youtube.com/watch?v=lsdMXE9Yg7c) | [0:00](https://www.youtube.com/watch?v=lsdMXE9Yg7c&t=0s) whole video (no chapter names the station) | 2:22 | YouTube standard licence (link only) | 3y ago |
| walking | [Walking tour of the east platform in Ft. Morgan on 29JULY2025](https://www.youtube.com/watch?v=MfHogX2iGDo) | [0:00](https://www.youtube.com/watch?v=MfHogX2iGDo&t=0s) whole video (no chapter names the station) | 4:58 | YouTube standard licence (link only) | 1y ago |
| drone | [Fort Morgan, AL View of the beach and peninsula from above (Drone)](https://www.youtube.com/watch?v=VW4KGKhnntg) | [0:00](https://www.youtube.com/watch?v=VW4KGKhnntg&t=0s) whole video (no chapter names the station) | 3:12 | YouTube standard licence (link only) | 2mo ago |
| drone | [Fort Morgan Construction: Monitor Progress with Drone Technology (303-Drones)](https://www.youtube.com/watch?v=1E97NvVtQAw) | [0:00](https://www.youtube.com/watch?v=1E97NvVtQAw&t=0s) whole video (no chapter names the station) | 8:00 | YouTube standard licence (link only) | 1y ago |
_Timestamps come from chapter titles or, for cab rides, from where the station sits in the title (start or end); check them before use._

### 3D data, photogrammetry and splats

| Kind | Source | Licence | LOD / date | Use |
| --- | --- | --- | --- | --- |
| open data | [USGS 3D Elevation Program (lidar point clouds and DEMs)](https://www.usgs.gov/3d-elevation-program) | US public domain | lidar point clouds | may be used freely |
| open data | [Overture Maps buildings (global; OSM + ML footprints, heights where known)](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 | footprints + height/levels | may be used offline with ODbL attribution via --buildings-supplement overture; fills gaps where OSM has few buildings and backfills heights onto OSM ways |
| open data | [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | ODbL 1.0 | footprints, some heights | footprints may be used with attribution (also inside Overture) |
| Sketchfab photogrammetry | [Siebe Gorman 6 Bolt Diving Helmet](https://sketchfab.com/3d-models/none-3587a511a11e470ca0cfd0fb85d887a6) | Standard (view only; no licence label) | 2018-02-12 | reference only unless the licence is CC |
| Sketchfab model | [Fort Morgan](https://sketchfab.com/3d-models/none-9c7ea32c5b3c457ea1cd680639848bb2) | CC Attribution | 2024-09-08 | reference only unless the licence is CC |

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-26T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/fort-morgan.json](osm/fort-morgan.json), [ring B massing](osm/fort-morgan.massing.json.gz).
