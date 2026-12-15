# 133 · Truckee Sierra Halt

USA · region `california-sierra` · tier halt · style `alpine-halt` · platform left in game · travel bearing 67.6° (osm main-line axis within 450 m)

OSM station: [Truckee (node/1539006524)](https://www.openstreetmap.org/node/1539006524) at 39.32749, -120.185597; name-match, 556 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.32749/-120.185597)

![2 km OSM map of Truckee Sierra Halt](maps/truckee-sierra.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -5 m along): about 48 m along the track × 14 m deep, footprint 523 m², 1 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 3 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 35 buildings, median 8 m (yes, roof); right: 34 buildings, median 8 m (yes).
- **Road pattern**: 11.8 km of road per km² (town streets); main roads near the station: Alan S. Hart Freeway, Bridge Street, Brockway Road, Church Street, Truckee Way.
- **Water**: Truckee River.
- **Far ring (2–5 km)**: 20.9 % of its buildings are seen from the track (51 of 196 tiles); the far skyline rises above the near one in 17 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Prosser Hill (333°, 6.0 km), Lookout Mountain (155°, 8.0 km), Boca Hill (45°, 8.2 km), Little Chief (189°, 9.3 km); highest terrain silhouette 9.5° at bearing 176°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,673 (343) |
| Building cover | 3.6 % |
| Height or levels tagged | 2 % (median 2 levels, median 6.4 m, max 9.6 m) |
| Height spread | 0-6 m: 5, 6-12 m: 28, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 64.1 %, house 26.1 %, residential 2.9 %, garage 1.9 %, apartments 1.1 %, shed 1 %, roof 0.7 %, commercial 0.5 % |
| Materials / colours | – |
| Roads | 148.4 km, 11.8 km/km² (main roads 2.73 km/km²) |
| Rail | rail 8.04 km, rail:yard 3.57 km, rail:siding 3.06 km, rail:crossover 0.08 km |
| Land use | forest 36.7 %, residential 19.6 %, unmapped 16 %, park 13.1 %, commercial 4.7 %, industrial 2.5 %, scrub 1.6 % |
| Platforms / canopies / landmarks | 1 / 3 / 23 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 343 | 0.06 | 0.9 % | 58.3 % | 6,036 | 12 |
| B 0.5–2 km massing | 1,330 | 0.39 | 2.3 % | 26.7 % | 18,643 | 16 |
| C 2–5 km tiles (seen tiles only) | 1,308 | 0.46 | 2.4 % | 20.9 % | 1,700 | 8 |
| **Total** | | | | | **26,379** (4.3 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 2000 m along the track (no surface track at 1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 73.9 km of main road and 58.5 km of main line within 10 km; land use forest 57.4 %, unmapped 16.7 %, park 8.1 %, residential 6.7 %, water 4.6 %.

Far landmarks: water_tower (water_tower, 2.1 km); water_tower (water_tower, 2.1 km); water_tower (water_tower, 2.8 km); water_tower (water_tower, 2.8 km); Alder Hill (peak, 2.9 km); Bald Mountain (peak, 3.4 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only truckee-sierra`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/truckee-sierra.json](osm/truckee-sierra.json), [ring B massing](osm/truckee-sierra.massing.json.gz).
