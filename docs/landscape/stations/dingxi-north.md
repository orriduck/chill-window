# 052 · Dingxi North (定西北站)

China · region `central-china` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 157.1° (osm main-line axis within 450 m)

OSM station: [定西北 (node/7276282771)](https://www.openstreetmap.org/node/7276282771) at 35.606807, 104.583428; name-match, 1679 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/35.606807/104.583428)

![2 km OSM map of Dingxi North](maps/dingxi-north.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -16 m along): about 125 m along the track × 30 m deep, footprint 3,699 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 3 buildings, median 8 m (yes); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 5.3 km of road per km² (sparse, rural); main roads near the station: 临洮路.
- **Water**: 关川河.
- **Far ring (2–5 km)**: 13.9 % of its buildings are seen from the track (46 of 211 tiles); the far skyline rises above the near one in 50 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks 石羊岭 (151°, 6.2 km); highest terrain silhouette 13.48° at bearing 232°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 203 (30) |
| Building cover | 2.2 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 81.8 %, apartments 12.3 %, school 3.9 %, train_station 0.5 %, retail 0.5 %, roof 0.5 %, greenhouse 0.5 % |
| Materials / colours | – |
| Roads | 66 km, 5.3 km/km² (main roads 2.55 km/km²) |
| Rail | rail 8.63 km, rail:siding 3.88 km, rail:yard 1.17 km, disused:siding 0.08 km |
| Land use | unmapped 52.3 %, scrub 21.1 %, residential 7.9 %, farmland 4.6 %, park 3.6 %, construction 3.5 %, water 3.3 % |
| Platforms / canopies / landmarks | 2 / 0 / 6 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 30 | 0.03 | 0 % | 60 % | 345 | 12 |
| B 0.5–2 km massing | 173 | 0.25 | 0 % | 20.2 % | 2,192 | 10 |
| C 2–5 km tiles (seen tiles only) | 1,153 | 1.54 | 1.4 % | 13.9 % | 1,420 | 8 |
| **Total** | | | | | **3,957** (0.6 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 147.8 km of main road and 81.8 km of main line within 10 km; land use unmapped 74.4 %, scrub 12.7 %, farmland 6.3 %, residential 2.5 %, forest 1.7 %.

Far landmarks: 永定购物广场生活超市 (building:yes, 4.9 km); building:yes (building:yes, 3.1 km); building:yes (building:yes, 3.1 km); building:yes (building:yes, 3.1 km); building:yes (building:yes, 3.1 km); building:yes (building:yes, 3.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 52.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only dingxi-north`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/dingxi-north.json](osm/dingxi-north.json), [ring B massing](osm/dingxi-north.massing.json.gz).
