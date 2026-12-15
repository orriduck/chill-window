# 163 · Boston South Station

USA · region `us-northeast` · tier hub · style `na-brick-hub` · platform left in game · travel bearing 24.4° (osm main-line axis within 450 m)

OSM station: not found at 42.35, -71.06; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.35/-71.06)

![2 km OSM map of Boston South Station](maps/boston-south.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 244 m along): about 369 m along the track × 125 m deep, footprint 30,389 m², 6 levels, roof shape not in OSM (take it from photos), roof colour grey stone.
- **Platforms and canopies**: 38 platform features within 800 m (10 tagged covered or sheltered), 6 roof or canopy outlines within 600 m (roof shapes: round, flat). In game the platform is on the left.
- **First row (within 150 m)**: left: 63 buildings, median 12.8 m (yes, service); right: 6 buildings, median 28.8 m (yes, office).
- **Road pattern**: 28.2 km of road per km² (dense urban grid); main roads near the station: South Street, Purchase Street, Atlantic Avenue, Massachusetts Turnpike, Avery Street.
- **Landmarks**:  (building:office, 91 m);  (building:office, 131 m); China Trade Gate (ceremonial_gate, 133 m); China Trade Gate (ceremonial_gate, 138 m).
- **Water**: The Lagoon, Reflecting Pool, Lechmere Canal.
- **Far ring (2–5 km)**: 0.6 % of its buildings are seen from the track (41 of 848 tiles); the far skyline rises above the near one in 23 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 22 buildings of 40 m and taller are seen from the track; landmarks William James Hall (305°, 5.3 km), The Row Hotel at Assembly Row (342°, 5.1 km), Smith Campus Center (298°, 5.4 km), Harvard Science Center (302°, 5.5 km); highest terrain silhouette 1.08° at bearing 154°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 9,463 (387) |
| Building cover | 28.2 % |
| Height or levels tagged | 20.1 % (median 5 levels, median 16 m, max 240.8 m) |
| Height spread | 0-6 m: 111, 6-12 m: 361, 12-20 m: 837, 20-40 m: 403, 40-80 m: 124, 80+ m: 67 |
| Roof shapes (4.4 % tagged) | flat 72.7 %, gabled 12.5 %, quadruple_saltbox 7.4 %, pyramidal 2.9 %, hipped 2.6 %, round 0.7 % |
| Building types | yes 77.9 %, apartments 9.2 %, residential 3.4 %, commercial 2.3 %, house 1.3 %, office 1 %, retail 0.9 %, roof 0.4 % |
| Materials / colours | brick (492), stone (35), glass (24), concrete (22), wood (6), #EEEEEE (20), #DDDDAA (14), white (13), #EEEEDD (10), grey (6) |
| Roads | 354.7 km, 28.2 km/km² (main roads 13.18 km/km²) |
| Rail | rail 26.19 km, subway 21.66 km, rail:yard 12.93 km, subway:yard 12.36 km, light_rail 10.28 km |
| Land use | unmapped 67.9 %, park 7.1 %, water 5.8 %, parking 4.5 %, industrial 3.3 %, railway 2.9 %, civic 2.5 % |
| Platforms / canopies / landmarks | 38 / 6 / 1015 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 387 | 0.33 | 62.8 % | 15.2 % | 6,836 | 12 |
| B 0.5–2 km massing | 9,076 | 3.28 | 18.3 % | 2 % | 107,212 | 15 |
| C 2–5 km tiles (seen tiles only) | 39,825 | 11.09 | 18.5 % | 0.6 % | 1,640 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 22 | 0.05 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **115,688** (19 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0 m along the track (no surface track at -2000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 581.2 km of main road and 180.4 km of main line within 10 km; land use unmapped 50.5 %, residential 24.7 %, park 7.7 %, water 3 %, scrub 2.6 %.

Far landmarks: Four Seasons Hotel One Dalton (hotel, 2.0 km); Pierce Boston (building:apartments, 3.5 km); 54 Green Building (building:university, 2.7 km); Boston Marriott Cambridge (hotel, 2.6 km); building:dormitory (building:dormitory, 4.9 km); Bunker Hill Monument (viewpoint, 2.9 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- Station building has no roof:shape.
- Only 20 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 4 % of buildings.
- 67.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only boston-south`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/boston-south.json](osm/boston-south.json), [ring B massing](osm/boston-south.massing.json.gz).
