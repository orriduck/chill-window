# 121 · Bellingham

USA · region `pacific-northwest` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 237.6° (osm main-line axis within 450 m)

OSM station: [Bellingham Fairhaven (node/4147289319)](https://www.openstreetmap.org/node/4147289319) at 48.720417, -122.511263; name-match, 104 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/48.720417/-122.511263)

![2 km OSM map of Bellingham](maps/bellingham.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 15 m along): about 50 m along the track × 52 m deep, footprint 1,334 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (1 tagged covered or sheltered), 5 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 3 buildings, median 6.4 m (yes, retail); right: 4 buildings, median 8 m (yes, toilets).
- **Road pattern**: 8 km of road per km² (sparse, rural); main roads near the station: 10th Street, Harris Avenue.
- **Landmarks**: Fairhaven Station (building:yes, 6 m); Fairhaven Station (building:yes, 21 m); Nelson Block (building:apartments, 593 m); Nelson Block (building:apartments, 598 m).
- **Water**: Hoag's Pond, Bayside Lagoon.
- **Far ring (2–5 km)**: 2.4 % of its buildings are seen from the track (35 of 358 tiles); the far skyline rises above the near one in 33 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Regal Barkley Village 16 IMAX & RPX (40°, 7.1 km), Bellis Fair Mall (13°, 7.4 km), King Mountain (22°, 9.7 km); highest terrain silhouette 5.52° at bearing 146°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,015 (217) |
| Building cover | 6 % |
| Height or levels tagged | 0.7 % (median 2 levels, median 6.4 m, max 16 m) |
| Height spread | 0-6 m: 5, 6-12 m: 18, 12-20 m: 7, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.3 % tagged) | gabled 38.5 %, flat 23.1 %, hipped 15.4 %, skillion 15.4 %, quadruple_saltbox 7.7 % |
| Building types | yes 89.6 %, apartments 3.3 %, detached 2.1 %, house 2 %, semidetached_house 0.7 %, retail 0.3 %, industrial 0.3 %, garage 0.3 % |
| Materials / colours | – |
| Roads | 100.4 km, 8 km/km² (main roads 1.22 km/km²) |
| Rail | rail 4.45 km, rail:siding 2.19 km, rail:spur 0.26 km |
| Land use | unmapped 55.1 %, residential 33.8 %, park 5.2 %, forest 1.8 %, commercial 1.1 %, civic 1 %, industrial 0.8 % |
| Platforms / canopies / landmarks | 1 / 5 / 23 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 217 | 0.08 | 3.2 % | 51.2 % | 3,874 | 12 |
| B 0.5–2 km massing | 3,798 | 0.69 | 0.6 % | 26.6 % | 51,339 | 10 |
| C 2–5 km tiles (seen tiles only) | 9,906 | 2.28 | 13.4 % | 2.4 % | 1,280 | 8 |
| **Total** | | | | | **56,493** (9.3 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000 m along the track (no surface track at -2000, -1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 57.3 km of main road and 25.1 km of main line within 10 km; land use unmapped 43.8 %, forest 29.3 %, residential 9.4 %, scrub 6 %, park 4 %.

Far landmarks: Flatiron Building (building:office, 4.1 km); Bellingham National Bank Building (building:commercial, 4.0 km); Central Library (worship:?, 4.4 km); Bellingham City Hall (building:government, 4.6 km); Bellingham Sportsplex (building:sports_centre, 4.9 km); Fairhaven College of Interdisciplinary Studies (building:university, 2.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 55.1 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only bellingham`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/bellingham.json](osm/bellingham.json), [ring B massing](osm/bellingham.massing.json.gz).
