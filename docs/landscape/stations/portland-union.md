# 124 · Portland Union

USA · region `pacific-northwest` · tier hub · style `na-brick-hub` · platform right in game · travel bearing 133.3° (osm main-line axis within 450 m)

OSM station: [Portland Union Station (node/7010428404)](https://www.openstreetmap.org/node/7010428404) at 45.528969, -122.677009; name-match, 260 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/45.528969/-122.677009)

![2 km OSM map of Portland Union](maps/portland-union.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 20 m along): about 159 m along the track × 79 m deep, footprint 5,773 m², 3 levels, roof hipped, roof colour #db9093, walls #db9093.
- **Platforms and canopies**: 25 platform features within 800 m (20 tagged covered or sheltered), 15 roof or canopy outlines within 600 m (roof shapes: flat). In game the platform is on the right.
- **First row (within 150 m)**: left: 5 buildings, median 9.6 m (yes, apartments); right: 2 buildings, median 25.6 m (yes).
- **Road pattern**: 29.2 km of road per km² (dense urban grid); main roads near the station: North Larrabee Avenue, Northwest 2nd Avenue, Northwest Lovejoy Street, Northwest Broadway, Northwest Northrup Street.
- **Landmarks**: Portland Union Station (heritage, 25 m); Portland Union Station (heritage, 74 m); Cairns (artwork, 91 m); Driver's Seat (artwork, 146 m).
- **Water**: City of Portland Reservoir Number 3, Essential Forces Fountain, Willamette River.
- **Far ring (2–5 km)**: 3.3 % of its buildings are seen from the track (210 of 998 tiles); the far skyline rises above the near one in 55 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 1 buildings of 40 m and taller are seen from the track; landmarks John Mock House (332°, 5.9 km), Kenton Hotel Apartments (352°, 6.1 km), Franz Hall (321°, 6.3 km), Shiley Hall (320°, 6.2 km); highest terrain silhouette 4.92° at bearing 260°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,097 (219) |
| Building cover | 26.3 % |
| Height or levels tagged | 64.7 % (median 2 levels, median 8.4 m, max 167 m) |
| Height spread | 0-6 m: 720, 6-12 m: 1823, 12-20 m: 507, 20-40 m: 150, 40-80 m: 79, 80+ m: 21 |
| Roof shapes (2.2 % tagged) | flat 36 %, gabled 33.3 %, hipped 22.5 %, pyramidal 2.7 %, gambrel 2.7 %, round 1.8 % |
| Building types | yes 48.6 %, apartments 14.5 %, detached 10.9 %, house 8.1 %, commercial 3.8 %, garage 3.4 %, retail 2.2 %, office 1.9 % |
| Materials / colours | brick (2), red (2), #db9093 (2), #d8d9dc (1), #292f4c (1), #9c5456 (1) |
| Roads | 366.4 km, 29.2 km/km² (main roads 12.76 km/km²) |
| Rail | light_rail 19.78 km, rail 16.77 km, tram 16.71 km, rail:yard 16.65 km, rail:siding 9.78 km |
| Land use | unmapped 46.1 %, water 11 %, residential 9.9 %, industrial 8.4 %, commercial 6.3 %, parking 5.9 %, park 3.5 % |
| Platforms / canopies / landmarks | 25 / 15 / 741 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 219 | 0.20 | 91.8 % | 32.4 % | 6,043 | 12 |
| B 0.5–2 km massing | 4,878 | 3.13 | 63.5 % | 12.7 % | 64,875 | 16 |
| C 2–5 km tiles (seen tiles only) | 60,081 | 11.02 | 83.2 % | 3.3 % | 7,910 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 1 | 0.00 | 100 % | 100 % | 10 | 1 |
| **Total** | | | | | **78,838** (12.9 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 340.3 km of main road and 131.9 km of main line within 10 km; land use residential 42.2 %, unmapped 14.7 %, forest 11 %, water 8.9 %, park 6.9 %.

Far landmarks: Oregon Museum of Science and Industry (museum, 2.4 km); Doernbecher Children's Hospital (worship:?, 3.5 km); Montgomery Park (building:commercial, 2.5 km); Branford Price Millar Library (worship:?, 2.1 km); North Portland Library (worship:?, 3.7 km); Smith Memorial Student Union (building:university, 2.0 km).

## Gaps in OSM

- Roof shape tagged on only 2 % of buildings.
- 46.1 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only portland-union`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/portland-union.json](osm/portland-union.json), [ring B massing](osm/portland-union.massing.json.gz).
