# 024 · Akhalkalaki

Georgia · region `caucasus` · tier halt · style `alpine-halt` · platform right in game · travel bearing 46.1° (route-bearing (no main rail line within 450 m))

OSM station: [ახალქალაქი (way/1408903516)](https://www.openstreetmap.org/way/1408903516) at 41.413403, 43.483962; name-match, 630 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.413403/43.483962)

![2 km OSM map of Akhalkalaki](maps/akhalkalaki.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 3 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 18 buildings, median 8 m (yes); right: 74 buildings, median 8 m (yes).
- **Road pattern**: 8.8 km of road per km² (town streets); main roads near the station: ახალქალაქი — კარწახი, თავისუფლების ქუჩა, ბორჯომი — ბაკურიანი — ახალქალაქი, ახალციხე — ნინოწმინდა, გუსან ჰავასის ქუჩა.
- **Landmarks**: ახალქალაქის ციხე (castle, 342 m); სურპ ხაჩი ეკლესია (worship:christian, 478 m); სურპ ხაჩი ეკლესია (worship:christian, 482 m); ახალქალაქის მუნიციპალიტეტი (building:yes, 668 m).
- **Water**: ფარავანი, მურჯახეთისწყალი, აბლარი.
- **Far ring (2–5 km)**: 30.4 % of its buildings are seen from the track (31 of 89 tiles); the far skyline rises above the near one in 26 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks სამი მთა (226°, 5.9 km); highest terrain silhouette 4.54° at bearing 54°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,588 (665) |
| Building cover | 5.6 % |
| Height or levels tagged | 7.3 % (median 1 levels, median 3.2 m, max 19.2 m) |
| Height spread | 0-6 m: 162, 6-12 m: 95, 12-20 m: 4, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.1 % tagged) | hipped 75 %, gabled 25 % |
| Building types | yes 88.7 %, house 10.5 %, school 0.1 %, roof 0.1 %, construction 0.1 %, manufacture 0.1 %, residential 0.1 %, apartments 0.1 % |
| Materials / colours | – |
| Roads | 110.8 km, 8.8 km/km² (main roads 1.37 km/km²) |
| Rail | – |
| Land use | unmapped 34.7 %, residential 29.7 %, farmland 12.3 %, civic 11.7 %, forest 4.3 %, industrial 1.7 %, scrub 1.3 % |
| Platforms / canopies / landmarks | 0 / 3 / 20 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 665 | 0.12 | 16.5 % | 5.7 % | 9,197 | 12 |
| B 0.5–2 km massing | 2,923 | 0.58 | 5.2 % | 1.2 % | 34,045 | 13 |
| C 2–5 km tiles (seen tiles only) | 886 | 0.20 | 1.8 % | 30.4 % | 1,070 | 8 |
| **Total** | | | | | **44,312** (7.3 % of the 610,000 headroom) | **33** (15 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 35.1 km of main road and 38.2 km of main line within 10 km; land use unmapped 60.4 %, farmland 23.9 %, park 5.6 %, forest 3.9 %, residential 3.7 %.

Far landmarks: ბავრის ეკლესია (ruins, 2.9 km); tower (tower, 2.1 km); tower (tower, 2.2 km); tower (tower, 2.2 km); tower (tower, 2.2 km); თავშანქას მთა (peak, 2.2 km).

## Gaps in OSM

- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 7 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only akhalkalaki`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/akhalkalaki.json](osm/akhalkalaki.json), [ring B massing](osm/akhalkalaki.massing.json.gz).
