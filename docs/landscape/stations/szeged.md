# 009 · Szeged

Hungary · region `balkans` · tier regional · style `granite-terminal` · platform left in game · travel bearing 201.7° (osm main-line axis within 450 m)

OSM station: [Szeged (node/5991440733)](https://www.openstreetmap.org/node/5991440733) at 46.239594, 20.143319; name-match, 259 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/46.239594/20.143319)

![2 km OSM map of Szeged](maps/szeged.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -27 m along): about 101 m along the track × 31 m deep, footprint 2,168 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 11 platform features within 800 m (3 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 21 buildings, median 8 m (yes, garages); right: 25 buildings, median 8 m (apartments, yes).
- **Road pattern**: 13.9 km of road per km² (town streets); main roads near the station: Szent Ferenc utca, Mátyás király tér, Rákóczi utca, Boldogasszony sugárút, Bécsi körút.
- **Landmarks**: Nagyállomás (building:train_station, 31 m); Nagyállomás (building:train_station, 38 m); Szegedi Keresztény Roma Szakkollégium (building:dormitory, 145 m); Szegedi Keresztény Roma Szakkollégium (building:dormitory, 151 m).
- **Water**: Holt-Maros, Sancer-tavak, Tavirózsás-tó.
- **Far ring (2–5 km)**: 0.1 % of its buildings are seen from the track (10 of 623 tiles); the far skyline rises above the near one in 18 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Szentmihálytelek vá. (246°, 5.7 km), Szent Mihály-templom (64°, 5.2 km), building:train_station (311°, 5.3 km), Móra Ferenc híd (55°, 9.6 km); flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,700 (511) |
| Building cover | 12.8 % |
| Height or levels tagged | 5.6 % (median 3 levels, median 9.6 m, max 63 m) |
| Height spread | 0-6 m: 64, 6-12 m: 160, 12-20 m: 126, 20-40 m: 24, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (0.5 % tagged) | gabled 46.9 %, flat 31.3 %, hipped 12.5 %, cone 3.1 %, double_saltbox 3.1 %, gambrel 3.1 % |
| Building types | yes 74.4 %, apartments 10.7 %, house 4.4 %, retail 1.1 %, garages 1 %, detached 0.9 %, industrial 0.8 %, school 0.6 % |
| Materials / colours | plaster (28), brick (6), wood (2), concrete (1), marble (1), #ffe0a0 (7), yellow (6), lightyellow (6), lime (4), white (3) |
| Roads | 175.2 km, 13.9 km/km² (main roads 2.17 km/km²) |
| Rail | rail:yard 12.23 km, tram 11.92 km, rail:siding 9.65 km, rail 9.42 km, disused:yard 3.22 km |
| Land use | residential 41.9 %, farmland 15.1 %, forest 9.5 %, park 8.7 %, water 6.2 %, scrub 3.5 %, railway 3.3 % |
| Platforms / canopies / landmarks | 11 / 1 / 310 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 511 | 0.14 | 2 % | 12.1 % | 7,970 | 12 |
| B 0.5–2 km massing | 6,189 | 1.47 | 5.9 % | 1.6 % | 77,559 | 16 |
| C 2–5 km tiles (seen tiles only) | 19,835 | 3.92 | 8.2 % | 0.1 % | 300 | 8 |
| **Total** | | | | | **85,829** (14.1 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000 m along the track (no surface track at -2000, -1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 120.7 km of main road and 55.5 km of main line within 10 km; land use farmland 68.7 %, forest 7 %, water 6.7 %, residential 6 %, unmapped 3.2 %.

Far landmarks: Matáv-torony (communications_tower, 3.5 km); Szent István téri víztorony (water_tower, 2.2 km); Pick Aréna (building:public, 3.2 km); Tisza Sport Hotel (hotel, 2.2 km); Szeged Plaza (building:retail, 3.2 km); Szeged Nova bevásárlóközpont (building:retail, 2.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 6 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only szeged`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/szeged.json](osm/szeged.json), [ring B massing](osm/szeged.massing.json.gz).
