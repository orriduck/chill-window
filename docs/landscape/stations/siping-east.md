# 078 · Siping East (四平东站)

China · region `manchuria` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 22.5° (osm main-line axis within 450 m)

OSM station: [四平东 (node/2155516446)](https://www.openstreetmap.org/node/2155516446) at 43.135841, 124.432896; name-match, 3940 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.135841/124.432896)

![2 km OSM map of Siping East](maps/siping-east.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 10 m along): about 309 m along the track × 31 m deep, footprint 8,736 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 5.3 km of road per km² (sparse, rural); main roads near the station: 开发区大路.
- **Far ring (2–5 km)**: 24.4 % of its buildings are seen from the track (42 of 58 tiles); the far skyline rises above the near one in 18 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 1.33° at bearing 134°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 60 (25) |
| Building cover | 1.6 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 96.7 %, public 1.7 %, train_station 1.7 % |
| Materials / colours | – |
| Roads | 66.3 km, 5.3 km/km² (main roads 4.12 km/km²) |
| Rail | rail 11.14 km, rail:spur 4.19 km, rail:siding 4.03 km, rail:yard 0.84 km |
| Land use | unmapped 85.2 %, industrial 13.2 %, park 1.4 %, parking 0.1 %, water 0.1 %, commercial 0.1 % |
| Platforms / canopies / landmarks | 2 / 0 / 1 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 25 | 0.04 | 0 % | 80 % | 298 | 12 |
| B 0.5–2 km massing | 35 | 0.16 | 0 % | 85.7 % | 407 | 8 |
| C 2–5 km tiles (seen tiles only) | 508 | 0.68 | 0 % | 24.4 % | 1,290 | 8 |
| **Total** | | | | | **1,995** (0.3 % of the 610,000 headroom) | **28** (12.7 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 269.4 km of main road and 121.2 km of main line within 10 km; land use unmapped 91.6 %, residential 3.2 %, civic 2.1 %, water 1.6 %, industrial 0.8 %.

Far landmarks: tower (tower, 2.0 km); chimney (chimney, 2.2 km); chimney (chimney, 3.0 km); chimney (chimney, 3.1 km); chimney (chimney, 3.3 km); tower (tower, 4.5 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 85.2 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only siping-east`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/siping-east.json](osm/siping-east.json), [ring B massing](osm/siping-east.massing.json.gz).
