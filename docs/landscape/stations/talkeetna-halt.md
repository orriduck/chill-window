# 107 · Talkeetna Halt

USA · region `subarctic-wild` · tier halt · style `alpine-halt` · platform left in game · travel bearing 181.2° (osm main-line axis within 450 m)

OSM station: [Talkeetna (node/7003160625)](https://www.openstreetmap.org/node/7003160625) at 62.31563, -150.103003; name-match, 606 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/62.31563/-150.103003)

![2 km OSM map of Talkeetna Halt](maps/talkeetna-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 12 m along): about 18 m along the track × 13 m deep, footprint 168 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 2.7 km of road per km² (sparse, rural); main roads near the station: Talkeetna Spur Road, Talkeetna Spur.
- **Water**: Susitna River, Susitna River parallel flow, Talkeetna River.
- **Far ring (2–5 km)**: 1.6 % of its buildings are seen from the track (2 of 44 tiles); the far skyline rises above the near one in 15 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 4.42° at bearing 122°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 344 (21) |
| Building cover | 0.5 % |
| Height or levels tagged | 0.3 % (median 2 levels, median 6.4 m, max 6.4 m) |
| Height spread | 0-6 m: 0, 6-12 m: 1, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 85.2 %, house 4.4 %, hangar 2.3 %, hotel 1.7 %, retail 1.5 %, roof 1.2 %, garage 1.2 %, train_station 0.6 % |
| Materials / colours | – |
| Roads | 34.3 km, 2.7 km/km² (main roads 0.54 km/km²) |
| Rail | rail 4.11 km, rail:siding 0.57 km, rail:spur 0.26 km |
| Land use | unmapped 48.9 %, water 32.7 %, scrub 7.5 %, forest 5.1 %, residential 4.9 %, parking 0.3 %, cemetery 0.2 % |
| Platforms / canopies / landmarks | 1 / 2 / 35 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 21 | 0.01 | 0 % | 81 % | 492 | 12 |
| B 0.5–2 km massing | 323 | 0.05 | 0.3 % | 35 % | 4,019 | 8 |
| C 2–5 km tiles (seen tiles only) | 127 | 0.02 | 0 % | 1.6 % | 30 | 8 |
| **Total** | | | | | **4,541** (0.7 % of the 610,000 headroom) | **28** (12.7 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 24.5 km of main road and 20.5 km of main line within 10 km; land use unmapped 88.8 %, water 8.4 %, forest 1 %, farmland 0.8 %, park 0.7 %.


## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 48.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only talkeetna-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/talkeetna-halt.json](osm/talkeetna-halt.json), [ring B massing](osm/talkeetna-halt.massing.json.gz).
