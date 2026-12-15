# 123 · Centralia

USA · region `pacific-northwest` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 198.3° (osm main-line axis within 450 m)

OSM station: [Centralia (node/7012109809)](https://www.openstreetmap.org/node/7012109809) at 46.717391, -122.952932; name-match, 366 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/46.717391/-122.952932)

![2 km OSM map of Centralia](maps/centralia.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 4 m along): about 109 m along the track × 18 m deep, footprint 1,568 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 13 buildings, median 8 m (yes, house); right: 14 buildings, median 8 m (yes).
- **Road pattern**: 14.4 km of road per km² (town streets); main roads near the station: Centralia College Boulevard, North Gold Street, North Pearl Street, North Tower Avenue, South Gold Street.
- **Water**: Skookumchuck River, Chehalis River, Fort Borst Lake.
- **Far ring (2–5 km)**: 9.2 % of its buildings are seen from the track (125 of 408 tiles); the far skyline rises above the near one in 27 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks building:apartments (191°, 6.0 km), worship:? (191°, 6.3 km), Great Wolf Lodge (332°, 9.2 km), Cook Hill (271°, 7.2 km); highest terrain silhouette 5.83° at bearing 144°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,889 (606) |
| Building cover | 8.6 % |
| Height or levels tagged | 0 % (median 2 levels, median 6.4 m, max 6.4 m) |
| Height spread | 0-6 m: 1, 6-12 m: 1, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | house 57.7 %, yes 41.3 %, retail 0.2 %, college 0.1 %, church 0.1 %, school 0.1 %, roof 0.1 %, apartments 0.1 % |
| Materials / colours | – |
| Roads | 180.9 km, 14.4 km/km² (main roads 3.01 km/km²) |
| Rail | rail 14.14 km, rail:yard 11.26 km, rail:siding 1.56 km, rail:spur 0.73 km, rail:crossover 0.06 km |
| Land use | unmapped 65.4 %, forest 19.9 %, park 5.2 %, water 3.4 %, scrub 2.1 %, construction 1.3 %, parking 1 % |
| Platforms / canopies / landmarks | 1 / 0 / 31 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 606 | 0.16 | 0 % | 13.4 % | 15,421 | 12 |
| B 0.5–2 km massing | 5,283 | 0.91 | 0 % | 13.3 % | 70,455 | 16 |
| C 2–5 km tiles (seen tiles only) | 5,484 | 1.60 | 0 % | 9.2 % | 4,070 | 8 |
| **Total** | | | | | **89,946** (14.7 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 42.3 km of main road and 72.7 km of main line within 10 km; land use unmapped 54.8 %, forest 28.4 %, water 11.2 %, farmland 2.6 %, residential 0.8 %.

Far landmarks: Davis Hill (peak, 4.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 65.4 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only centralia`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/centralia.json](osm/centralia.json), [ring B massing](osm/centralia.massing.json.gz).
