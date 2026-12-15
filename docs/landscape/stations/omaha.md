# 147 · Omaha

USA · region `great-plains` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 101.2° (osm main-line axis within 450 m)

OSM station: [Omaha (way/1555165543)](https://www.openstreetmap.org/way/1555165543) at 41.250113, -95.928711; name-match, 109 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.250113/-95.928711)

![2 km OSM map of Omaha](maps/omaha.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 128 m along): about 25 m along the track × 20 m deep, footprint 405 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 9 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 1 buildings, median 8 m (yes); right: 13 buildings, median 8 m (yes, commercial).
- **Road pattern**: 20.3 km of road per km² (dense urban grid); main roads near the station: Jackson Street, South 6th Street, South 7th Street, South 10th Street, South 13th Street.
- **Landmarks**: Durham Museum (museum, 160 m); Durham Museum (museum, 201 m); 10th and Pierce Car Barn (building:industrial, 216 m); 10th and Pierce Car Barn (building:industrial, 219 m).
- **Water**: Missouri River, Boat Cove.
- **Far ring (2–5 km)**: 7.1 % of its buildings are seen from the track (290 of 751 tiles); the far skyline rises above the near one in 48 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 2 buildings of 40 m and taller are seen from the track; landmarks Benson Tower (303°, 7.5 km), Omaha Central Library (277°, 8.1 km), Academic Skills Center (338°, 6.5 km), Peter Kiewit Institute (267°, 7.4 km); highest terrain silhouette 3.22° at bearing 164°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,487 (330) |
| Building cover | 11.4 % |
| Height or levels tagged | 7.2 % (median 3 levels, median 9.6 m, max 206 m) |
| Height spread | 0-6 m: 57, 6-12 m: 77, 12-20 m: 73, 20-40 m: 29, 40-80 m: 12, 80+ m: 4 |
| Roof shapes (0.1 % tagged) | flat 80 %, gabled 20 % |
| Building types | yes 66.8 %, house 20.9 %, roof 2.2 %, commercial 1.9 %, apartments 1.9 %, garage 1.9 %, retail 0.9 %, office 0.6 % |
| Materials / colours | glass (2), limestone (1), brick (1), cast_iron_front,_pressed_brick (1) |
| Roads | 254.9 km, 20.3 km/km² (main roads 5.64 km/km²) |
| Rail | rail 22.5 km, rail:yard 11.82 km, rail:spur 4.99 km, construction 4.77 km, rail:siding 2.21 km |
| Land use | unmapped 65.7 %, park 9.9 %, water 6.4 %, parking 5.5 %, forest 4.2 %, commercial 2.2 %, civic 1.6 % |
| Platforms / canopies / landmarks | 1 / 9 / 177 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 330 | 0.15 | 5.2 % | 59.7 % | 7,260 | 12 |
| B 0.5–2 km massing | 3,157 | 1.30 | 7.4 % | 20 % | 37,630 | 16 |
| C 2–5 km tiles (seen tiles only) | 21,120 | 4.75 | 1.8 % | 7.1 % | 9,310 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 2 | 0.00 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **54,200** (8.9 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 352.7 km of main road and 137.3 km of main line within 10 km; land use unmapped 57.5 %, residential 8.5 %, park 8 %, farmland 6.5 %, forest 5.7 %.

Far landmarks: Hope Tower (artwork, 3.8 km); building:residential (building:residential, 2.5 km); Highland Tower (building:residential, 3.2 km); Search (artwork, 4.4 km); Clarkson College (worship:?, 4.0 km); Selma Terrace (building:apartments, 2.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 7 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 65.7 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only omaha`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/omaha.json](osm/omaha.json), [ring B massing](osm/omaha.massing.json.gz).
