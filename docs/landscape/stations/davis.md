# 130 · Davis

USA · region `california-sierra` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 224.9° (osm main-line axis within 450 m)

OSM station: [Davis (node/5754924306)](https://www.openstreetmap.org/node/5754924306) at 38.54343, -121.737756; name-match, 428 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/38.54343/-121.737756)

![2 km OSM map of Davis](maps/davis.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 7 m along): about 31 m along the track × 23 m deep, footprint 431 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 55 buildings, median 7 m (house, static_caravan); right: 10 buildings, median 14 m (commercial, retail).
- **Road pattern**: 17.2 km of road per km² (town streets); main roads near the station: B Street, 1st Street, F Street, Richards Boulevard, L Street.
- **Landmarks**: Davis Station (heritage, 7 m); Davis Station (heritage, 8 m); Davis Stadium 5 (building:commercial, 353 m); Davis Stadium 5 (building:commercial, 386 m).
- **Water**: Lake Spafford.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 478 tiles); the near ring hides the far skyline. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,214 (465) |
| Building cover | 13.6 % |
| Height or levels tagged | 3.1 % (median 1 levels, median 3.2 m, max 28.8 m) |
| Height spread | 0-6 m: 96, 6-12 m: 53, 12-20 m: 12, 20-40 m: 1, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | shelter 100 % |
| Building types | house 41.9 %, yes 17.2 %, apartments 10.3 %, static_caravan 8.6 %, semidetached_house 4.5 %, commercial 3.7 %, university 2.9 %, residential 2.6 % |
| Materials / colours | beige (1) |
| Roads | 216.5 km, 17.2 km/km² (main roads 4.28 km/km²) |
| Rail | rail 10.4 km, rail:siding 4.59 km, rail:spur 1.54 km, disused:siding 0.17 km, rail:crossover 0.14 km |
| Land use | residential 30.5 %, unmapped 20.9 %, farmland 17 %, civic 12.8 %, commercial 6 %, park 5.5 %, parking 3.4 % |
| Platforms / canopies / landmarks | 2 / 2 / 74 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 465 | 0.16 | 7.1 % | 19.1 % | 10,989 | 12 |
| B 0.5–2 km massing | 4,749 | 1.54 | 2.7 % | 0.6 % | 71,487 | 16 |
| C 2–5 km tiles (seen tiles only) | 10,321 | 3.18 | 1.7 % | 0 % | 0 | 8 |
| **Total** | | | | | **82,476** (13.5 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 80.8 km of main road and 50.4 km of main line within 10 km; land use unmapped 47.9 %, farmland 44.4 %, park 1.9 %, water 1.3 %, industrial 1.3 %.

Far landmarks: UC Davis School of Veterinary Medicine (building:university, 2.4 km); tower (tower, 3.9 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only davis`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/davis.json](osm/davis.json), [ring B massing](osm/davis.massing.json.gz).
