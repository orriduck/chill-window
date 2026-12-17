# 149 · Galesburg

USA · region `great-plains` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 33.1° (osm main-line axis within 450 m)

OSM station: [Galesburg (node/5732845564)](https://www.openstreetmap.org/node/5732845564) at 40.944498, -90.363513; name-match, 581 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.944498/-90.363513)

![2 km OSM map of Galesburg](maps/galesburg.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -9 m along): about 36 m along the track × 16 m deep, footprint 456 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (1 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 5 buildings, median 8 m (yes, train_station); right: 2 buildings, median 8 m (yes).
- **Road pattern**: 12.2 km of road per km² (town streets); main roads near the station: Under Pass, East South Street, North Kellogg Street, South Seminary Street, East Berrien Street.
- **Landmarks**: Galesburg Railroad Museum (museum, 37 m); Galesburg Amtrak Station (building:train_station, 39 m); Galesburg Amtrak Station (building:train_station, 40 m); Galesburg Railroad Museum (museum, 48 m).
- **Far ring (2–5 km)**: 41.2 % of its buildings are seen from the track (149 of 207 tiles); the far skyline rises above the near one in 33 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 594 (127) |
| Building cover | 2.8 % |
| Height or levels tagged | 0.5 % (median 1 levels, median 3.2 m, max 3.2 m) |
| Height spread | 0-6 m: 3, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 72.1 %, garage 13 %, college 2.5 %, dormitory 2.2 %, retail 2 %, commercial 1.3 %, apartments 1.2 %, house 1 % |
| Materials / colours | – |
| Roads | 153 km, 12.2 km/km² (main roads 1.76 km/km²) |
| Rail | rail 25.66 km, rail:yard 24.48 km, rail:spur 2.29 km, rail:crossover 0.48 km, rail:siding 0.42 km |
| Land use | residential 68.2 %, unmapped 6.9 %, commercial 6.6 %, farmland 5.6 %, railway 4.2 %, industrial 2.9 %, civic 1.8 % |
| Platforms / canopies / landmarks | 2 / 0 / 61 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 127 | 0.09 | 0 % | 51.2 % | 1,831 | 12 |
| B 0.5–2 km massing | 467 | 0.25 | 0.6 % | 76.4 % | 6,380 | 16 |
| C 2–5 km tiles (seen tiles only) | 1,051 | 1.00 | 0.6 % | 41.2 % | 3,640 | 8 |
| **Total** | | | | | **11,851** (1.9 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 105.6 km of main road and 131.1 km of main line within 10 km; land use farmland 60 %, unmapped 21.3 %, forest 10.4 %, water 3.3 %, residential 2.8 %.

Far landmarks: James B. Stockdale Museum (museum, 2.2 km); worship:? (worship:?, 3.8 km); water_tower (water_tower, 2.0 km); water_tower (water_tower, 2.0 km); tower (tower, 2.2 km); tower (tower, 2.4 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only galesburg`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/galesburg.json](osm/galesburg.json), [ring B massing](osm/galesburg.massing.json.gz).
