# 148 · Osceola

USA · region `great-plains` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 55.2° (osm main-line axis within 450 m)

OSM station: [Osceola Amtrak (way/498093709)](https://www.openstreetmap.org/way/498093709) at 41.037158, -93.76507; name-match, 897 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.037158/-93.76507)

![2 km OSM map of Osceola](maps/osceola.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 0 m along): about 36 m along the track × 12 m deep, footprint 413 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 4 platform features within 800 m (1 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 12 buildings, median 7 m (house, yes); right: 13 buildings, median 8 m (yes, house).
- **Road pattern**: 7.7 km of road per km² (sparse, rural); main roads near the station: West Clay Street, North Main Street, South Main Street.
- **Landmarks**: Osceola Amtrak (building:yes, 0 m); Osceola Amtrak (building:yes, 22 m); Clarke County Courthouse (building:yes, 361 m); Clarke County Courthouse (building:yes, 362 m).
- **Water**: Grade Lake, East Lake, Q Pond.
- **Far ring (2–5 km)**: 64.6 % of its buildings are seen from the track (67 of 83 tiles); the far skyline rises above the near one in 15 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 851 (160) |
| Building cover | 1.9 % |
| Height or levels tagged | 0.5 % (median 1 levels, median 3.2 m, max 9.6 m) |
| Height spread | 0-6 m: 3, 6-12 m: 1, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 48.9 %, house 39.1 %, commercial 3.3 %, semidetached_house 2.5 %, garage 1.9 %, industrial 0.8 %, apartments 0.8 %, church 0.7 % |
| Materials / colours | – |
| Roads | 96.5 km, 7.7 km/km² (main roads 0.84 km/km²) |
| Rail | rail 8.23 km, rail:spur 4.02 km |
| Land use | unmapped 53.2 %, residential 24.2 %, park 10.6 %, water 3.2 %, commercial 2.7 %, civic 2 %, industrial 1.7 % |
| Platforms / canopies / landmarks | 4 / 2 / 36 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 160 | 0.04 | 2.5 % | 67.5 % | 2,288 | 12 |
| B 0.5–2 km massing | 691 | 0.20 | 0 % | 44.3 % | 8,731 | 12 |
| C 2–5 km tiles (seen tiles only) | 271 | 0.19 | 0 % | 64.6 % | 1,490 | 8 |
| **Total** | | | | | **12,509** (2.1 % of the 610,000 headroom) | **32** (14.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 84.6 km of main road and 42.8 km of main line within 10 km; land use unmapped 92.1 %, water 7 %, park 0.8 %, farmland 0.2 %, cemetery 0 %.


## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 53.2 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only osceola`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/osceola.json](osm/osceola.json), [ring B massing](osm/osceola.massing.json.gz).
