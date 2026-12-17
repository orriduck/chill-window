# 012 · Sofia Central

Bulgaria · region `balkans` · tier regional · style `granite-terminal` · platform right in game · travel bearing 116.1° (osm main-line axis within 450 m)

OSM station: [Централна гара София (node/13254223964)](https://www.openstreetmap.org/node/13254223964) at 42.712228, 23.320773; name-match, 256 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.712228/23.320773)

![2 km OSM map of Sofia Central](maps/sofia-central.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 297 m along): about 134 m along the track × 94 m deep, footprint 4,695 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 26 platform features within 800 m (18 tagged covered or sheltered), 26 roof or canopy outlines within 600 m (roof shapes: round). In game the platform is on the right.
- **First row (within 150 m)**: left: 3 buildings, median 3.2 m (roof); right: 32 buildings, median 5 m (retail, roof).
- **Road pattern**: 23.7 km of road per km² (dense urban grid); main roads near the station: бул. Христо Ботев, бул. Княгиня Мария Луиза, Опълченска, бул. История Славянобългарска, бул. Ген. Столетов.
- **Landmarks**: Майка (monument, 77 m); Майка (monument, 77 m); НМТБ „Цар Борис III“ (building:hospital, 263 m); Синдикален дом на транспортните работници (artwork, 281 m).
- **Water**: Владайска река, Суходолска река.
- **Far ring (2–5 km)**: 1.6 % of its buildings are seen from the track (133 of 942 tiles); the far skyline rises above the near one in 51 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 30 of 243 buildings of 40 m and taller are seen from the track; landmarks building:office (142°, 5.2 km), Метрополитън Хотел София (140°, 8.0 km), Интерпред - Световен търговски център София (152°, 5.3 km), building:office (141°, 5.7 km); highest terrain silhouette 4.17° at bearing 202°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 9,196 (245) |
| Building cover | 22.7 % |
| Height or levels tagged | 18.5 % (median 4 levels, median 12.8 m, max 76.8 m) |
| Height spread | 0-6 m: 313, 6-12 m: 535, 12-20 m: 458, 20-40 m: 354, 40-80 m: 42, 80+ m: 0 |
| Roof shapes (1.6 % tagged) | flat 48.3 %, hipped 28.2 %, gabled 14.1 %, round 4.7 %, gambrel 2 %, mansard 1.3 % |
| Building types | yes 42.2 %, apartments 29.6 %, detached 4.3 %, semidetached_house 3.7 %, office 3.4 %, retail 3.3 %, house 3 %, industrial 1.8 % |
| Materials / colours | glass (6), brick (4), plaster (2), metal (1), mirror (1), tan (1) |
| Roads | 298.4 km, 23.7 km/km² (main roads 5.27 km/km²) |
| Rail | rail:yard 35.44 km, tram 34.32 km, rail 19.54 km, subway 13.34 km, rail:spur 9.41 km |
| Land use | residential 34.1 %, unmapped 24.6 %, industrial 12.9 %, cemetery 6.6 %, scrub 4.1 %, commercial 3.9 %, park 3.9 % |
| Platforms / canopies / landmarks | 26 / 26 / 386 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 245 | 0.15 | 15.5 % | 41.2 % | 3,734 | 12 |
| B 0.5–2 km massing | 8,951 | 2.72 | 18.6 % | 6.9 % | 107,057 | 16 |
| C 2–5 km tiles (seen tiles only) | 33,136 | 9.41 | 20.1 % | 1.6 % | 5,200 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 243 | 0.19 | 100 % | 12.3 % | 300 | 1 |
| **Total** | | | | | **116,291** (19.1 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 286 km of main road and 106.6 km of main line within 10 km; land use farmland 31.2 %, residential 20.2 %, unmapped 13.1 %, park 8.6 %, scrub 6.4 %.

Far landmarks: Телевизионна кула „София“ (tower, 4.3 km); Златен век (building:construction, 4.6 km); Национален дворец на културата (worship:?, 3.0 km); Българска национална телевизия (worship:?, 2.7 km); Hilton Sofia (hotel, 3.4 km); Kitchen 59 (building:hotel, 4.2 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 19 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 2 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only sofia-central`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/sofia-central.json](osm/sofia-central.json), [ring B massing](osm/sofia-central.massing.json.gz).
