# 028 · Baku Central

Azerbaijan · region `caucasus` · tier hub · style `granite-terminal` · platform right in game · travel bearing 43.9° (osm main-line axis within 450 m)

OSM station: [Bakı Dəmiryol Stansiyası (node/3950438053)](https://www.openstreetmap.org/node/3950438053) at 40.380514, 49.849845; name-match, 59 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.380514/49.849845)

![2 km OSM map of Baku Central](maps/baku-central.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -41 m along): about 98 m along the track × 142 m deep, footprint 6,212 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (2 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 10 buildings, median 8 m (yes, retail); right: 8 buildings, median 8 m (yes, train_station).
- **Road pattern**: 19.5 km of road per km² (dense urban grid); main roads near the station: Füzuli küçəsi, Dilarə Əliyeva küçəsi, Təbriz küçəsi, Salatın Əsgərova küçəsi, Xətai prospekti.
- **Landmarks**: Azərbaycan Dəmiryol Muzeyi (museum, 177 m); Azərbaycan Dəmiryol Muzeyi (museum, 197 m); Cəfər Cabbarlı heykəli (monument, 209 m); Nikola Tesla (monument, 209 m).
- **Water**: Kiçik Venesiya, Hazar deňzi / Xəzər dənizi / Каспий теңізі / Каспийское море / دریای خزر / دریای مازندران.
- **Far ring (2–5 km)**: 3.2 % of its buildings are seen from the track (73 of 715 tiles); the far skyline rises above the near one in 31 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 6 of 341 buildings of 40 m and taller are seen from the track; landmarks building:yes (48°, 5.5 km), Su İdmanı Sarayı (194°, 5.2 km), Alov Plant (310°, 5.2 km), Milli Gimnastika Arenası (53°, 7.1 km); highest terrain silhouette 8.64° at bearing 352°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 2,362 (186) |
| Building cover | 18.8 % |
| Height or levels tagged | 63.7 % (median 3 levels, median 9.6 m, max 210 m) |
| Height spread | 0-6 m: 342, 6-12 m: 431, 12-20 m: 273, 20-40 m: 219, 40-80 m: 232, 80+ m: 7 |
| Roof shapes (0.8 % tagged) | flat 61.1 %, many 16.7 %, hipped 11.1 %, gabled 5.6 %, double_saltbox 5.6 % |
| Building types | yes 84.6 %, apartments 5.9 %, garages 1.5 %, retail 1.1 %, residential 1 %, commercial 0.6 %, school 0.6 %, office 0.6 % |
| Materials / colours | glass (2), brick (1), cement_block;glass (1), beige (1), #587aa7 (1), #3d3846 (1) |
| Roads | 245.5 km, 19.5 km/km² (main roads 5.97 km/km²) |
| Rail | rail:yard 19.49 km, subway 15.33 km, rail 10.39 km, rail:crossover 0.81 km, disused:yard 0.19 km |
| Land use | unmapped 55.5 %, park 13.8 %, water 13.7 %, residential 9.3 %, forest 2.8 %, construction 2.6 %, civic 1.1 % |
| Platforms / canopies / landmarks | 2 / 0 / 350 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 186 | 0.21 | 68.8 % | 38.7 % | 3,293 | 12 |
| B 0.5–2 km massing | 2,176 | 2.14 | 63.2 % | 13.7 % | 35,692 | 15 |
| C 2–5 km tiles (seen tiles only) | 7,160 | 6.63 | 65.1 % | 3.2 % | 2,720 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 341 | 0.47 | 100 % | 1.8 % | 60 | 1 |
| **Total** | | | | | **41,765** (6.8 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 306.9 km of main road and 87 km of main line within 10 km; land use unmapped 35 %, water 29.4 %, residential 20.9 %, industrial 6.4 %, park 2.2 %.

Far landmarks: Bakı Televiziya Qülləsi (communications_tower, 3.9 km); Milli Bayraq Meydanı (flagpole, 4.0 km); Azərbaycan Memarlıq və İnşaat Universiteti (worship:?, 3.4 km); Four Seasons (hotel, 2.2 km); Prezident Aparatı (building:yes, 2.5 km); Mərkəzi Gömrük Hospitalı (worship:?, 2.6 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 1 % of buildings.
- 55.5 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only baku-central`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/baku-central.json](osm/baku-central.json), [ring B massing](osm/baku-central.massing.json.gz).
