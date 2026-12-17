# 164 · Portland (ME)

USA · region `maritimes` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 305.5° (osm main-line axis within 450 m)

OSM station: [Portland (node/7030623591)](https://www.openstreetmap.org/node/7030623591) at 43.653934, -70.291099; name-match, 446 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.653934/-70.291099)

![2 km OSM map of Portland (ME)](maps/portland-me.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 15 m along): about 45 m along the track × 34 m deep, footprint 1,123 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 5 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 5 buildings, median 8 m (yes, roof); right: 0 buildings, median – m (none).
- **Road pattern**: 14.8 km of road per km² (town streets); main roads near the station: Fore River Parkway, Congress Street, Park Avenue.
- **Landmarks**: Portland Transportation Center (building:transportation, 15 m); Portland Transportation Center (building:transportation, 15 m); Children's Museum & Theatre of Maine (museum, 357 m); Cumberland County Jail (building:yes, 819 m).
- **Water**: Capisic Pond, Fore River, Long Creek.
- **Far ring (2–5 km)**: 9.5 % of its buildings are seen from the track (144 of 562 tiles); the far skyline rises above the near one in 61 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Portland Head Light (117°, 7.5 km), IDEXX Laboratories (263°, 5.2 km), Graves Hill (25°, 5.2 km), Calvary Chapel Greater Portland (266°, 5.3 km); highest terrain silhouette 2.62° at bearing 66°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 2,139 (48) |
| Building cover | 6.1 % |
| Height or levels tagged | 3.5 % (median 3 levels, median 9.6 m, max 25.6 m) |
| Height spread | 0-6 m: 12, 6-12 m: 43, 12-20 m: 16, 20-40 m: 4, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 49.3 %, apartments 19.5 %, house 9.5 %, residential 7.6 %, garage 4 %, commercial 1.8 %, yes;apartments 1.5 %, semidetached_house 1.2 % |
| Materials / colours | metal (1) |
| Roads | 185.5 km, 14.8 km/km² (main roads 4.13 km/km²) |
| Rail | rail 10.67 km, rail:spur 4.41 km, rail:siding 0.81 km, disused:spur 0.51 km, rail:yard 0.43 km |
| Land use | unmapped 64.1 %, scrub 10.8 %, park 9.3 %, industrial 5 %, parking 3.1 %, forest 2.8 %, civic 2.6 % |
| Platforms / canopies / landmarks | 1 / 5 / 109 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 48 | 0.03 | 2.1 % | 58.3 % | 977 | 12 |
| B 0.5–2 km massing | 2,091 | 0.74 | 3.5 % | 19.4 % | 29,037 | 16 |
| C 2–5 km tiles (seen tiles only) | 6,328 | 3.17 | 4.5 % | 9.5 % | 4,420 | 8 |
| **Total** | | | | | **34,434** (5.6 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 221.8 km of main road and 38.3 km of main line within 10 km; land use unmapped 71.2 %, park 7.9 %, forest 7.5 %, scrub 3.9 %, water 3 %.

Far landmarks: The Westin Portland Harborview (hotel, 2.2 km); Time and Temperature Building (building:commercial, 2.5 km); Portland Observatory (attraction, 3.7 km); building:commercial (building:commercial, 2.6 km); building:apartments (building:apartments, 2.5 km); building:school (building:school, 2.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 4 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 64.1 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only portland-me`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/portland-me.json](osm/portland-me.json), [ring B massing](osm/portland-me.massing.json.gz).
