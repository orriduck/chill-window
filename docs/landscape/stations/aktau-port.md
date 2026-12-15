# 029 · Aktau Port

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform left in game · travel bearing 37.3° (route-bearing (no main rail line within 450 m))

OSM station: not found at 43.65, 51.16; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.65/51.16)

![2 km OSM map of Aktau Port](maps/aktau-port.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 17.2 km of road per km² (town streets); main roads near the station: Нұрсұлтан Назарбаев даңғылы, Сәтбаев көшесі, Сәтбаев Көшесі, улица Каниша Сатбаева.
- **Landmarks**: Тарасу Шевченко (memorial, 1592 m).
- **Water**: Hazar deňzi / Xəzər dənizi / Каспий теңізі / Каспийское море / دریای خزر / دریای مازندران.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (1 of 514 tiles); the far skyline rises above the near one in 4 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 2.64° at bearing 316°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,884 (79) |
| Building cover | 11.5 % |
| Height or levels tagged | 57.9 % (median 5 levels, median 16 m, max 57.6 m) |
| Height spread | 0-6 m: 227, 6-12 m: 235, 12-20 m: 464, 20-40 m: 151, 40-80 m: 13, 80+ m: 0 |
| Roof shapes (0.5 % tagged) | flat 88.9 %, onion 11.1 % |
| Building types | yes 79 %, apartments 12.5 %, house 2.9 %, retail 1.2 %, residential 1.1 %, school 1 %, commercial 0.5 %, kindergarten 0.5 % |
| Materials / colours | concrete (2), blue (1), yelow (1), 3 (1) |
| Roads | 216.5 km, 17.2 km/km² (main roads 3.97 km/km²) |
| Rail | – |
| Land use | residential 62.6 %, water 14.1 %, unmapped 10.3 %, civic 4.6 %, park 4.1 %, industrial 2.4 %, parking 0.9 % |
| Platforms / canopies / landmarks | 0 / 1 / 33 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 79 | 0.08 | 88.6 % | 73.4 % | 1,687 | 12 |
| B 0.5–2 km massing | 1,805 | 1.37 | 56.5 % | 5.2 % | 30,575 | 15 |
| C 2–5 km tiles (seen tiles only) | 10,551 | 3.82 | 17.3 % | 0 % | 40 | 8 |
| **Total** | | | | | **32,302** (5.3 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 21.6 km of main road and 23.8 km of main line within 10 km; land use water 52.5 %, unmapped 36.1 %, industrial 5.7 %, residential 5.4 %, construction 0.1 %.

Far landmarks: building:apartments (building:apartments, 2.7 km); building:apartments (building:apartments, 2.7 km); tower (tower, 3.4 km); tower (tower, 3.4 km); RC Melovoy (lighthouse, 2.3 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only aktau-port`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/aktau-port.json](osm/aktau-port.json), [ring B massing](osm/aktau-port.massing.json.gz).
