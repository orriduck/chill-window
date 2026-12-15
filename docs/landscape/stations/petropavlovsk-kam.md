# 095 · Petropavlovsk-Kamchatsky

Russia · region `subarctic-wild` · tier halt · style `alpine-halt` · platform left in game · travel bearing 18.1° (route-bearing (no main rail line within 450 m))

OSM station: not found at 53.02, 158.65; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/53.02/158.65)

![2 km OSM map of Petropavlovsk-Kamchatsky](maps/petropavlovsk-kam.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 15 buildings, median 8 m (yes, kindergarten); right: 9 buildings, median 8 m (yes, house).
- **Road pattern**: 5.5 km of road per km² (sparse, rural); main roads near the station: Набережная улица, Ленинская улица, площадь Ленина, Советская улица.
- **Landmarks**: Витусу Берингу (memorial, 225 m); памятник В.И. Ленину (memorial, 546 m); Завойко Василий Степанович (memorial, 648 m); Танк Т-34 (memorial, 1980 m).
- **Water**: Култучное.
- **Far ring (2–5 km)**: 0.5 % of its buildings are seen from the track (8 of 399 tiles); the far skyline rises above the near one in 57 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 3 buildings of 40 m and taller are seen from the track; landmarks Институт вулканологии и сейсмологии ДВО РАН (331°, 5.9 km), Синичкина (31°, 5.7 km), гора Узовская (176°, 7.0 km), Камчатский камень (132°, 7.6 km); highest terrain silhouette 17.21° at bearing 98°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 964 (152) |
| Building cover | 3.2 % |
| Height or levels tagged | 13.2 % (median 2 levels, median 6.4 m, max 44.8 m) |
| Height spread | 0-6 m: 60, 6-12 m: 43, 12-20 m: 23, 20-40 m: 0, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (1 % tagged) | flat 70 %, skillion 20 %, gabled 10 % |
| Building types | yes 81.2 %, house 9.8 %, garages 2.2 %, apartments 2.1 %, retail 1.6 %, garage 0.6 %, warehouse 0.4 %, university 0.3 % |
| Materials / colours | plaster (1), wood (1), metal (1), #099b97 (2), #f2c445 (1) |
| Roads | 68.7 km, 5.5 km/km² (main roads 1.32 km/km²) |
| Rail | – |
| Land use | unmapped 51 %, forest 31.1 %, residential 7.6 %, industrial 6.3 %, park 1.6 %, water 1.4 %, parking 0.6 % |
| Platforms / canopies / landmarks | 0 / 0 / 40 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 152 | 0.06 | 9.9 % | 26.3 % | 2,407 | 12 |
| B 0.5–2 km massing | 812 | 0.33 | 13.8 % | 3.2 % | 9,452 | 11 |
| C 2–5 km tiles (seen tiles only) | 4,982 | 2.29 | 21.8 % | 0.5 % | 270 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 3 | 0.00 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **12,129** (2 % of the 610,000 headroom) | **31** (14.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 28.7 km of main road and 0 km of main line within 10 km; land use unmapped 55.6 %, forest 33.5 %, residential 2.4 %, water 2.3 %, farmland 1.9 %.

Far landmarks: Lakihegyi Nagy Adótorony 314m (mast, 2.7 km); tower (tower, 4.2 km); Зеркальная сопка (peak, 2.6 km); tower (tower, 2.7 km); communications_tower (communications_tower, 2.7 km); communications_tower (communications_tower, 2.7 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 13 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.
- 51 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only petropavlovsk-kam`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/petropavlovsk-kam.json](osm/petropavlovsk-kam.json), [ring B massing](osm/petropavlovsk-kam.massing.json.gz).
