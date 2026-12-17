# 184 · London St Pancras

UK · region `britain` · tier hub · style `victorian-iron` · platform right in game · travel bearing 166.7° (osm main-line axis within 450 m)

OSM station: [London St. Pancras International (node/3662847634)](https://www.openstreetmap.org/node/3662847634) at 51.53272, -0.127003; name-match, 367 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/51.53272/-0.127003)

![2 km OSM map of London St Pancras](maps/london-st-pancras.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 79 m along): about 456 m along the track × 184 m deep, footprint 45,294 m², 30.5 m high, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 58 platform features within 800 m (46 tagged covered or sheltered), 8 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 6 buildings, median 28.8 m (commercial, sports_hall); right: 7 buildings, median 8 m (yes, apartments).
- **Road pattern**: 23.7 km of road per km² (dense urban grid); main roads near the station: Copenhagen Street, Pentonville Road, Bidborough Street, Midland Road, York Way.
- **Landmarks**: St Pancras International Station (railway_station, 80 m); Paradigm (artwork, 105 m); St Pancras International Station (railway_station, 117 m); German Gymnasium (building:sports_hall, 123 m).
- **Water**: City Road Basin, Islington Tunnel (Regent's Canal), Regent's Canal.
- **Far ring (2–5 km)**: 0.3 % of its buildings are seen from the track (62 of 1101 tiles); the far skyline rises above the near one in 11 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 5 of 470 buildings of 40 m and taller are seen from the track; landmarks building:apartments (115°, 7.8 km), One Canada Square (113°, 8.1 km), Hampton Tower (115°, 8.4 km), One Park Drive (114°, 8.5 km); highest terrain silhouette 1.41° at bearing 104°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 19,005 (499) |
| Building cover | 32.8 % |
| Height or levels tagged | 33.6 % (median 4 levels, median 12.8 m, max 188.4 m) |
| Height spread | 0-6 m: 347, 6-12 m: 2437, 12-20 m: 3328, 20-40 m: 230, 40-80 m: 30, 80+ m: 5 |
| Roof shapes (3.9 % tagged) | flat 35.8 %, gabled 22 %, gambrel 16.4 %, hipped 7.1 %, mansard 5.4 %, quadruple_saltbox 2.8 % |
| Building types | yes 52.2 %, house 22.9 %, apartments 5.6 %, residential 5 %, retail 2.9 %, semidetached_house 2.6 %, commercial 2.3 %, office 1.6 % |
| Materials / colours | brick (1546), plaster (221), stone (41), glass (13), concrete (11), brown (691), white (280), light_brown (90), grey (40), lightgrey (17) |
| Roads | 297.4 km, 23.7 km/km² (main roads 6.01 km/km²) |
| Rail | rail 73.02 km, subway 50.99 km, rail:siding 5.46 km, disused 5.35 km, rail:crossover 3.03 km |
| Land use | unmapped 37.1 %, residential 29.2 %, park 11.7 %, commercial 8.8 %, civic 3.9 %, railway 2.3 %, industrial 1.6 % |
| Platforms / canopies / landmarks | 58 / 8 / 1709 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 499 | 0.32 | 33.5 % | 11.6 % | 9,863 | 12 |
| B 0.5–2 km massing | 18,506 | 3.87 | 33.6 % | 3.4 % | 222,293 | 16 |
| C 2–5 km tiles (seen tiles only) | 79,258 | 18.90 | 39.6 % | 0.3 % | 2,410 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 470 | 0.60 | 100 % | 1.1 % | 50 | 1 |
| **Total** | | | | | **234,616** (38.5 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0 m along the track (no surface track at 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 730.4 km of main road and 961.7 km of main line within 10 km; land use residential 46.7 %, unmapped 14.8 %, park 12.2 %, water 5.5 %, commercial 3.9 %.

Far landmarks: The Shard (attraction, 4.2 km); 22 Bishopsgate Tower (building:yes, 3.7 km); Heron Tower (yes, 3.7 km); The Leadenhall Building (building:commercial, 3.7 km); building:yes (building:yes, 3.9 km); Tower 42 (building:yes, 3.6 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 4 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only london-st-pancras`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/london-st-pancras.json](osm/london-st-pancras.json), [ring B massing](osm/london-st-pancras.massing.json.gz).
