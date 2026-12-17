# 168 · Sydney (NS)

Canada · region `maritimes` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 41.4° (route-bearing (no main rail line within 450 m))

OSM station: [Sydney (node/14375584470)](https://www.openstreetmap.org/node/14375584470) at 46.142196, -60.199606; name-match, 779 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/46.142196/-60.199606)

![2 km OSM map of Sydney (NS)](maps/sydney-ns.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 8 buildings, median 7 m (house, yes); right: 13 buildings, median 7 m (house, yes).
- **Road pattern**: 8.2 km of road per km² (town streets); main roads near the station: Dorchester Street, Esplanade, Ferry Street, George Street, Prince Street.
- **Landmarks**: Centre 200 (building:yes, 883 m); Centre 200 (building:yes, 890 m).
- **Water**: Westmount Duck Pond, Wash Brook, Sydney River.
- **Far ring (2–5 km)**: 0.8 % of its buildings are seen from the track (28 of 454 tiles); the far skyline rises above the near one in 45 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Conns Hill (181°, 5.0 km), Campbells Hill (279°, 6.7 km), tower (142°, 6.6 km); highest terrain silhouette 3.13° at bearing 14°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,526 (289) |
| Building cover | 5.3 % |
| Height or levels tagged | 0.3 % (median 2 levels, median 6.4 m, max 32 m) |
| Height spread | 0-6 m: 0, 6-12 m: 7, 12-20 m: 1, 20-40 m: 1, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | house 82.7 %, yes 12.1 %, apartments 1.9 %, commercial 1.7 %, retail 0.5 %, roof 0.2 %, office 0.1 %, church 0.1 % |
| Materials / colours | – |
| Roads | 102.6 km, 8.2 km/km² (main roads 2.03 km/km²) |
| Rail | disused 16.94 km, rail 1.77 km, rail:siding 1.61 km, disused:spur 0.22 km, disused:yard 0.07 km |
| Land use | unmapped 55.8 %, residential 25.8 %, forest 4.6 %, park 4.1 %, industrial 2.5 %, commercial 2.1 %, water 1.7 % |
| Platforms / canopies / landmarks | 0 / 0 / 60 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 289 | 0.07 | 1 % | 17.6 % | 4,437 | 12 |
| B 0.5–2 km massing | 3,237 | 0.60 | 0.2 % | 8.2 % | 34,452 | 15 |
| C 2–5 km tiles (seen tiles only) | 8,468 | 1.62 | 0.2 % | 0.8 % | 750 | 8 |
| **Total** | | | | | **39,639** (6.5 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 98.8 km of main road and 15.6 km of main line within 10 km; land use forest 50.1 %, unmapped 37.8 %, water 6.7 %, scrub 2.9 %, residential 1 %.

Far landmarks: Cape Breton Regional Hospital (worship:?, 3.7 km); chimney (chimney, 2.1 km); chimney (chimney, 2.1 km); tower (tower, 2.3 km); water_tower (water_tower, 2.6 km); water_tower (water_tower, 2.6 km).

## Gaps in OSM

- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 55.8 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only sydney-ns`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/sydney-ns.json](osm/sydney-ns.json), [ring B massing](osm/sydney-ns.massing.json.gz).
