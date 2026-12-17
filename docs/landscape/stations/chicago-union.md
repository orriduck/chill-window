# 150 · Chicago Union Station

USA · region `great-lakes` · tier hub · style `na-brick-hub` · platform right in game · travel bearing 357.7° (osm main-line axis within 450 m)

OSM station: [Chicago Union Station (node/5073776567)](https://www.openstreetmap.org/node/5073776567) at 41.878641, -87.639093; name-match, 169 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.878641/-87.639093)

![2 km OSM map of Chicago Union Station](maps/chicago-union.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 10 m along): about 118 m along the track × 94 m deep, footprint 10,719 m², 8 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 46 platform features within 800 m (14 tagged covered or sheltered), 66 roof or canopy outlines within 600 m (roof shapes: flat, round, hipped). In game the platform is on the right.
- **First row (within 150 m)**: left: 10 buildings, median 5 m (roof, train_station); right: 13 buildings, median 5 m (roof, service).
- **Road pattern**: 31.4 km of road per km² (dense urban grid); main roads near the station: West Jackson Boulevard, West Adams Street, West Monroe Street, West Washington Street, West Madison Street.
- **Landmarks**: Chicago Union Station (building:train_station, 9 m); Chicago Union Station (building, 66 m); Chicago Union Station (building, 107 m); 200 South Wacker (building:commercial, 132 m).
- **Water**: Crown Fountain, North Branch Chicago River, Chicago River.
- **Far ring (2–5 km)**: 0.4 % of its buildings are seen from the track (75 of 796 tiles); the far skyline rises above the near one in 14 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 4 of 175 buildings of 40 m and taller are seen from the track; landmarks Park Place Tower (356°, 8.4 km), The Powhatan (151°, 9.4 km), Belden Stratford Apartments (2°, 5.1 km), Nichols Tower (261°, 6.0 km); flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,468 (224) |
| Building cover | 31.3 % |
| Height or levels tagged | 49.1 % (median 3 levels, median 9.6 m, max 442 m) |
| Height spread | 0-6 m: 245, 6-12 m: 1170, 12-20 m: 583, 20-40 m: 270, 40-80 m: 194, 80+ m: 222 |
| Roof shapes (3 % tagged) | flat 87.7 %, gabled 2.5 %, hipped 2.5 %, pyramidal 2.5 %, round 2.5 %, sawtooth 0.6 % |
| Building types | yes 44.5 %, house 12.6 %, apartments 7.4 %, office 7.1 %, roof 7 %, retail 2.8 %, residential 2.6 %, commercial 2.5 % |
| Materials / colours | brick (237), glass (36), concrete (29), stone (8), metal (7), tan (14), brown (14), grey (5), lightgrey (4), black (2) |
| Roads | 394.2 km, 31.4 km/km² (main roads 14.59 km/km²) |
| Rail | rail 64.78 km, subway 36.29 km, rail:yard 33.86 km, rail:crossover 4.88 km, disused:spur 3.39 km |
| Land use | commercial 24 %, unmapped 20.8 %, residential 14.9 %, park 13.1 %, parking 6.6 %, railway 4.9 %, civic 4.7 % |
| Platforms / canopies / landmarks | 46 / 66 / 1217 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 224 | 0.34 | 50.9 % | 25 % | 3,940 | 12 |
| B 0.5–2 km massing | 5,244 | 3.72 | 49 % | 5.7 % | 65,052 | 16 |
| C 2–5 km tiles (seen tiles only) | 51,391 | 12.27 | 48.2 % | 0.4 % | 2,980 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 175 | 0.25 | 100 % | 2.3 % | 40 | 1 |
| **Total** | | | | | **72,012** (11.8 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 187.8 km of main road and 426.4 km of main line within 10 km; land use water 41.6 %, residential 27.4 %, unmapped 7.3 %, industrial 7 %, park 5.3 %.

Far landmarks: 875 N Michigan (building:commercial, 2.6 km); 400 Lake Shore - North Tower (building:residential, 2.4 km); Four Seasons Hotel Chicago (hotel, 2.6 km); Park Tower (building:apartments, 2.4 km); Olympia Centre (building:apartments, 2.3 km); Waldorf Astoria Chicago (hotel, 2.5 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 3 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only chicago-union`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/chicago-union.json](osm/chicago-union.json), [ring B massing](osm/chicago-union.massing.json.gz).
