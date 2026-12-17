# 008 · Budapest-Keleti

Hungary · region `danube` · tier hub · style `swiss-gleishalle` · platform right in game · travel bearing 90.1° (osm main-line axis within 450 m)

OSM station: [Budapest-Keleti (node/3141893115)](https://www.openstreetmap.org/node/3141893115) at 47.500412, 19.08398; name-match, 302 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.500412/19.08398)

![2 km OSM map of Budapest-Keleti](maps/budapest-keleti.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -1 m along): about 185 m along the track × 104 m deep, footprint 16,075 m², height not in OSM, roof many.
- **Platforms and canopies**: 16 platform features within 800 m (14 tagged covered or sheltered), 10 roof or canopy outlines within 600 m (roof shapes: flat, skillion). In game the platform is on the right.
- **First row (within 150 m)**: left: 8 buildings, median 9 m (transportation, yes); right: 8 buildings, median 8 m (yes, apartments).
- **Road pattern**: 19.8 km of road per km² (dense urban grid); main roads near the station: Fiumei út, Baross téri felüljáró, Rottenbiller utca, Baross tér, Kerepesi út.
- **Landmarks**: Budapest-Keleti (attraction, 0 m); Keleti pályaudvar (building, 4 m); Baross Hotel (hotel, 214 m); Baross Hotel (hotel, 224 m).
- **Water**: Nagytó, Műjégpálya / Csónakázó-tó, Városligeti-tó.
- **Far ring (2–5 km)**: 0.5 % of its buildings are seen from the track (55 of 1073 tiles); the far skyline rises above the near one in 28 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 3 of 50 buildings of 40 m and taller are seen from the track; landmarks Széchenyi-hegyi TV-torony (263°, 7.9 km), Pál-völgyi-barlang (305°, 6.2 km), Víztoronyház (41°, 6.5 km), Szemlő-hegyi-barlang (306°, 5.4 km); highest terrain silhouette 2.52° at bearing 264°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,823 (415) |
| Building cover | 35.1 % |
| Height or levels tagged | 35.6 % (median 4 levels, median 12.8 m, max 54.4 m) |
| Height spread | 0-6 m: 170, 6-12 m: 698, 12-20 m: 1329, 20-40 m: 219, 40-80 m: 15, 80+ m: 0 |
| Roof shapes (7.3 % tagged) | gabled 47.2 %, hipped 20.5 %, flat 20.3 %, quadruple_saltbox 3 %, many 2 %, double_saltbox 1.2 % |
| Building types | apartments 43.7 %, yes 37.2 %, residential 4.1 %, office 2.1 %, school 1.1 %, hospital 1 %, retail 0.9 %, university 0.9 % |
| Materials / colours | plaster (21), brick (19), concrete (4), glass (2), stone (2), white (13), yellow (13), grey (7), red (6), #ffe0a0 (4) |
| Roads | 248.8 km, 19.8 km/km² (main roads 4.3 km/km²) |
| Rail | rail:yard 25.51 km, tram 24.62 km, subway 20.65 km, rail 15.31 km, tram:yard 6.29 km |
| Land use | residential 55.7 %, park 13.1 %, unmapped 9.5 %, cemetery 5 %, civic 4.5 %, commercial 3 %, railway 2.6 % |
| Platforms / canopies / landmarks | 16 / 10 / 883 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 415 | 0.29 | 25.8 % | 25.8 % | 10,253 | 12 |
| B 0.5–2 km massing | 6,408 | 4.12 | 36.3 % | 4.2 % | 109,626 | 16 |
| C 2–5 km tiles (seen tiles only) | 32,046 | 13.80 | 34.4 % | 0.5 % | 2,190 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 50 | 0.04 | 100 % | 6 % | 30 | 1 |
| **Total** | | | | | **122,099** (20 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 191.8 km of main road and 260.9 km of main line within 10 km; land use residential 45.5 %, forest 12.6 %, industrial 9.2 %, farmland 8 %, park 6.4 %.

Far landmarks: Száva utcai adótorony (communications_tower, 4.7 km); Szent László-templom (attraction, 3.9 km); Nagyvárad téri Elméleti Tömb (building:university, 2.4 km); Expo Tower (hotel, 2.9 km); Novotel (hotel, 4.7 km); Schönherz Kollégium (building:dormitory, 3.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no material or colour tags.
- Roof shape tagged on only 7 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only budapest-keleti`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/budapest-keleti.json](osm/budapest-keleti.json), [ring B massing](osm/budapest-keleti.massing.json.gz).
