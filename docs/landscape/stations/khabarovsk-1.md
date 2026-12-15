# 085 · Khabarovsk-1

Russia · region `russian-far-east` · tier hub · style `granite-terminal` · platform left in game · travel bearing 109.9° (osm main-line axis within 450 m)

OSM station: [Хабаровск I (node/5691045862)](https://www.openstreetmap.org/node/5691045862) at 48.497129, 135.0731; name-match, 825 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/48.497129/135.0731)

![2 km OSM map of Khabarovsk-1](maps/khabarovsk-1.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -4 m along): about 143 m along the track × 30 m deep, footprint 2,627 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 4 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 8 buildings, median 8 m (yes, detached); right: 4 buildings, median 8 m (roof, yes).
- **Road pattern**: 19.2 km of road per km² (dense urban grid); main roads near the station: Воронежская улица, Ленинградский переулок, Амурский бульвар, улица Некрасова, улица Дикопольцева.
- **Landmarks**: Кафедральный собор (worship:christian, 524 m); Кафедральный собор (worship:christian, 542 m); Железнодорожный техникум (building:yes, 1262 m); Железнодорожный техникум (building:yes, 1282 m).
- **Far ring (2–5 km)**: 5.9 % of its buildings are seen from the track (134 of 734 tiles); the far skyline rises above the near one in 44 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 2 of 24 buildings of 40 m and taller are seen from the track; landmarks Хабаровский государственный институт искусств и культуры (153°, 6.3 km), Музей Амурского моста (317°, 6.5 km), Амурский мост (308°, 7.0 km), Хабаровский краевой цирк (155°, 7.2 km); highest terrain silhouette 0.65° at bearing 132°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,354 (318) |
| Building cover | 15.2 % |
| Height or levels tagged | 24.1 % (median 2 levels, median 6.4 m, max 86.4 m) |
| Height spread | 0-6 m: 401, 6-12 m: 245, 12-20 m: 245, 20-40 m: 124, 40-80 m: 31, 80+ m: 4 |
| Roof shapes (0.4 % tagged) | gabled 36.8 %, hipped 26.3 %, flat 26.3 %, round 10.5 % |
| Building types | yes 69 %, detached 11.5 %, apartments 6 %, garages 3.4 %, industrial 2.5 %, house 2 %, garage 1.5 %, construction 0.9 % |
| Materials / colours | brick (1), metal (1), wood (1), grey (3), beige (1), #ff9e6b (1), white (1), lightyellow (1) |
| Roads | 241.2 km, 19.2 km/km² (main roads 3.67 km/km²) |
| Rail | rail:spur 14.99 km, rail 13.87 km, rail:siding 13.5 km, rail:yard 13.15 km, tram 8.43 km |
| Land use | residential 43.5 %, unmapped 26.2 %, industrial 9.7 %, civic 6.9 %, park 4.5 %, commercial 2.2 %, railway 2.2 % |
| Platforms / canopies / landmarks | 4 / 2 / 133 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 318 | 0.10 | 10.4 % | 42.1 % | 4,139 | 12 |
| B 0.5–2 km massing | 4,036 | 1.81 | 25.2 % | 19.9 % | 48,937 | 16 |
| C 2–5 km tiles (seen tiles only) | 12,482 | 4.86 | 13.1 % | 5.9 % | 5,220 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 24 | 0.02 | 100 % | 8.3 % | 20 | 1 |
| **Total** | | | | | **58,316** (9.6 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 112.1 km of main road and 76.4 km of main line within 10 km; land use unmapped 46.2 %, water 19.3 %, farmland 10.8 %, residential 7.8 %, forest 5.2 %.

Far landmarks: Успенский собор (worship:christian, 2.9 km); Дом Коммуны (building:yes, 2.2 km); building:yes (building:yes, 2.3 km); building:yes (building:yes, 2.6 km); building:yes (building:yes, 2.2 km); Законодательная дума Хабаровского края (worship:?, 2.4 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 24 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only khabarovsk-1`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/khabarovsk-1.json](osm/khabarovsk-1.json), [ring B massing](osm/khabarovsk-1.massing.json.gz).
