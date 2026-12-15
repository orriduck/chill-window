# 069 · Qufu East (曲阜东站)

China · region `north-china-plain` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 353.9° (osm main-line axis within 450 m)

OSM station: [曲阜东 (node/6193950294)](https://www.openstreetmap.org/node/6193950294) at 35.556547, 117.064341; name-match, 640 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/35.556547/117.064341)

![2 km OSM map of Qufu East](maps/qufu-east.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 8 m along): about 180 m along the track × 68 m deep, footprint 12,055 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 6 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 1 buildings, median 12 m (train_station); right: 0 buildings, median – m (none).
- **Road pattern**: 4.7 km of road per km² (sparse, rural); main roads near the station: 站东路, 孔子大道.
- **Water**: 小沂河.
- **Far ring (2–5 km)**: 97.9 % of its buildings are seen from the track (25 of 26 tiles); the far skyline rises above the near one in 16 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks 成化碑 (301°, 8.4 km), 孔庙 (300°, 8.4 km), 颜庙 (306°, 8.4 km), 孔府 (303°, 8.4 km); highest terrain silhouette 0.85° at bearing 286°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 10 (7) |
| Building cover | 0.3 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 80 %, train_station 20 % |
| Materials / colours | – |
| Roads | 58.9 km, 4.7 km/km² (main roads 4.15 km/km²) |
| Rail | rail 27.52 km, rail:siding 7.33 km, rail:yard 3.27 km, rail:crossover 2.12 km |
| Land use | unmapped 74.8 %, forest 9.9 %, residential 5.4 %, railway 3.1 %, commercial 2.8 %, civic 1.9 %, industrial 0.6 % |
| Platforms / canopies / landmarks | 6 / 0 / 0 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 7 | 0.03 | 0 % | 100 % | 124 | 12 |
| B 0.5–2 km massing | 3 | 0.00 | 0 % | 100 % | 30 | 2 |
| C 2–5 km tiles (seen tiles only) | 47 | 0.20 | 0 % | 97.9 % | 460 | 8 |
| **Total** | | | | | **614** (0.1 % of the 610,000 headroom) | **22** (10 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 211.1 km of main road and 180.9 km of main line within 10 km; land use unmapped 76.7 %, residential 9.4 %, farmland 5.6 %, industrial 2.8 %, water 2.4 %.


## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 74.8 % of the circle has no land-use polygon.
- Only 10 buildings mapped against 59 km of road: buildings are likely under-mapped (check satellite / Overture).

## References

Visual references not collected yet: `npm run refs:stations -- visual --only qufu-east`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/qufu-east.json](osm/qufu-east.json), [ring B massing](osm/qufu-east.massing.json.gz).
