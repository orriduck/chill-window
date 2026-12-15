# 120 · Vancouver Pacific Central

Canada · region `pacific-northwest` · tier hub · style `na-brick-hub` · platform right in game · travel bearing 104.4° (osm main-line axis within 450 m)

OSM station: [Vancouver Pacific Central (node/7012109787)](https://www.openstreetmap.org/node/7012109787) at 49.273746, -123.097863; name-match, 444 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/49.273746/-123.097863)

![2 km OSM map of Vancouver Pacific Central](maps/vancouver-pacific.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -1 m along): about 63 m along the track × 102 m deep, footprint 4,234 m², 5 levels, roof flat, roof colour #d7d4cf stone.
- **Platforms and canopies**: 6 platform features within 800 m (4 tagged covered or sheltered), 11 roof or canopy outlines within 600 m (roof shapes: skillion, flat, gabled). In game the platform is on the right.
- **First row (within 150 m)**: left: 1 buildings, median 3 m (shed); right: 3 buildings, median 4 m (roof, service).
- **Road pattern**: 24.3 km of road per km² (dense urban grid); main roads near the station: Georgia Viaduct, Terminal Avenue, Quebec Street, Dunsmuir Viaduct, Expo Boulevard.
- **Landmarks**: Pacific Central Station (building:train_station, 2 m); Pacific Central Station (building:train_station, 48 m); Marker of Change (artwork, 77 m); Columbia College (building:college, 317 m).
- **Water**: Big Leaf Pond.
- **Far ring (2–5 km)**: 0.9 % of its buildings are seen from the track (54 of 847 tiles); the far skyline rises above the near one in 44 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 21 of 218 buildings of 40 m and taller are seen from the track; landmarks Sovereign (125°, 8.3 km), Holiday Inn Vancouver Airport - Richmond (183°, 10.0 km), Sandman Hotel Vancouver Airport (187°, 9.2 km), North Vancouver City Library (18°, 5.6 km); highest terrain silhouette 4.12° at bearing 14°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 7,154 (216) |
| Building cover | 26.7 % |
| Height or levels tagged | 30.2 % (median 2 levels, median 9.6 m, max 138 m) |
| Height spread | 0-6 m: 346, 6-12 m: 1169, 12-20 m: 383, 20-40 m: 173, 40-80 m: 66, 80+ m: 27 |
| Roof shapes (14 % tagged) | flat 75.1 %, gabled 16.1 %, hipped 6.8 %, skillion 1 %, pyramidal 0.4 %, half-hipped 0.2 % |
| Building types | yes 48.1 %, apartments 11.2 %, detached 8.7 %, residential 8.6 %, retail 5 %, commercial 3.5 %, house 3.1 %, industrial 2.9 % |
| Materials / colours | brick (104), glass (42), masonry (18), stone (11), concrete (9), red (2), black (1), #9A9482 (1), #C58E64 (1), #996256 (1) |
| Roads | 305.8 km, 24.3 km/km² (main roads 5.87 km/km²) |
| Rail | rail:yard 53.36 km, subway 24.33 km, rail 12.38 km, rail:spur 10.54 km, disused 1.29 km |
| Land use | unmapped 30.3 %, residential 22.2 %, commercial 20.4 %, industrial 8.8 %, park 5.7 %, parking 4.4 %, railway 3.1 % |
| Platforms / canopies / landmarks | 6 / 11 / 525 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 216 | 0.16 | 36.1 % | 27.3 % | 3,603 | 12 |
| B 0.5–2 km massing | 6,938 | 3.25 | 30.1 % | 7.9 % | 89,795 | 16 |
| C 2–5 km tiles (seen tiles only) | 57,595 | 10.73 | 14.9 % | 0.9 % | 2,140 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 218 | 0.21 | 100 % | 9.6 % | 210 | 1 |
| **Total** | | | | | **95,748** (15.7 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000 m along the track (no surface track at -2000, -1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 317.9 km of main road and 93.2 km of main line within 10 km; land use residential 37.4 %, unmapped 24.7 %, forest 11.1 %, park 7.3 %, water 4.8 %.

Far landmarks: Hyatt Vancouver Downtown Alberni (hotel, 2.3 km); One Wall Centre (building:hotel, 2.1 km); MNP Tower (building:office, 2.1 km); Royal Bank Tower (building:office, 2.1 km); Hyatt Regency Vancouver (hotel, 2.1 km); Carmana Hotel (hotel, 2.4 km).

## Gaps in OSM

- Roof shape tagged on only 14 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only vancouver-pacific`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/vancouver-pacific.json](osm/vancouver-pacific.json), [ring B massing](osm/vancouver-pacific.massing.json.gz).
