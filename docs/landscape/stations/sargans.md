# 002 · Sargans

Switzerland · region `alps` · tier regional · style `swiss-gleishalle` · platform right in game · travel bearing 128.2° (osm main-line axis within 450 m)

OSM station: [Sargans (node/1333665650)](https://www.openstreetmap.org/node/1333665650) at 47.045386, 9.445369; name-match, 655 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.045386/9.445369)

![2 km OSM map of Sargans](maps/sargans.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 15 m along): about 81 m along the track × 46 m deep, footprint 2,141 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 5 platform features within 800 m (5 tagged covered or sheltered), 23 roof or canopy outlines within 600 m (roof shapes: flat). In game the platform is on the right.
- **First row (within 150 m)**: left: 11 buildings, median 5 m (roof, yes); right: 22 buildings, median 8 m (yes, apartments).
- **Road pattern**: 13.8 km of road per km² (town streets); main roads near the station: Grossfeldstrasse, Neue Wangserstrasse, Pizolstrasse, Zürcherstrasse, Ragazerstrasse.
- **Landmarks**:  (building:service, 63 m);  (building:service, 67 m);  (building:service, 77 m);  (building:service, 100 m).
- **Water**: Kiesfang Vilters, Kiesfang.
- **Far ring (2–5 km)**: 34.9 % of its buildings are seen from the track (304 of 525 tiles); the far skyline rises above the near one in 121 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Evangelisch-reformierte Kirche Bad Ragaz (137°, 6.6 km), Hotel Garni Torkelbündte (135°, 6.3 km), building:apartments (120°, 9.8 km), Weite-Wartau (40°, 6.7 km); highest terrain silhouette 25.27° at bearing 342°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,757 (423) |
| Building cover | 7 % |
| Height or levels tagged | 1.3 % (median 2 levels, median 6.4 m, max 19.2 m) |
| Height spread | 0-6 m: 20, 6-12 m: 26, 12-20 m: 17, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.4 % tagged) | flat 52.6 %, gabled 42.1 %, half-hipped 5.3 % |
| Building types | yes 78.9 %, roof 9.4 %, garage 2.9 %, house 2.4 %, carport 1.4 %, apartments 0.9 %, residential 0.6 %, semidetached_house 0.4 % |
| Materials / colours | red (2) |
| Roads | 173.3 km, 13.8 km/km² (main roads 2.92 km/km²) |
| Rail | rail 16.92 km, rail:siding 4.34 km, rail:yard 2.38 km, rail:spur 0.91 km, disused:spur 0.57 km |
| Land use | farmland 32.7 %, unmapped 25.1 %, residential 19.7 %, forest 11.2 %, industrial 2.7 %, commercial 2.2 %, railway 1.6 % |
| Platforms / canopies / landmarks | 5 / 23 / 77 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 423 | 0.13 | 7.6 % | 28.8 % | 5,717 | 12 |
| B 0.5–2 km massing | 4,334 | 0.76 | 0.7 % | 42.4 % | 49,226 | 16 |
| C 2–5 km tiles (seen tiles only) | 6,041 | 0.94 | 0.4 % | 34.9 % | 9,240 | 8 |
| **Total** | | | | | **64,183** (10.5 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 99.6 km of main road and 64.8 km of main line within 10 km; land use unmapped 49.7 %, forest 33 %, farmland 5.9 %, water 4.2 %, residential 2.2 %.

Far landmarks: Schlössli Nidberg (building:residential, 2.2 km); building:apartments (building:apartments, 2.3 km); Kapelle Hl. Kreuz (worship:christian, 2.3 km); alte Mühle Vilters (attraction, 2.4 km); Katholische Kirche St. Medardus (worship:christian, 2.5 km); Prähistorische-mittelalterliche Höhensiedlung (archaeological_site, 2.6 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only sargans`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/sargans.json](osm/sargans.json), [ring B massing](osm/sargans.massing.json.gz).
