# 043 · Shihezi (石河子站)

China · region `hexi-desert` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 72.7° (osm main-line axis within 450 m)

OSM station: [石河子 (node/7371981475)](https://www.openstreetmap.org/node/7371981475) at 44.267483, 86.060489; name-match, 3935 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.267483/86.060489)

![2 km OSM map of Shihezi](maps/shihezi.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -30 m along): about 149 m along the track × 65 m deep, footprint 5,795 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 5.4 km of road per km² (sparse, rural); main roads near the station: 南三路, 东三路.
- **Far ring (2–5 km)**: 40.4 % of its buildings are seen from the track (114 of 171 tiles); the far skyline rises above the near one in 67 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 0.69° at bearing 142°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 65 (10) |
| Building cover | 1.5 % |
| Height or levels tagged | 73.8 % (median 1 levels, median 3.2 m, max 6.4 m) |
| Height spread | 0-6 m: 46, 6-12 m: 2, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 87.7 %, retail 10.8 %, train_station 1.5 % |
| Materials / colours | – |
| Roads | 67.6 km, 5.4 km/km² (main roads 3.6 km/km²) |
| Rail | rail 10.79 km, rail:siding 9.16 km, rail:yard 6.65 km, rail:spur 5.09 km, rail:crossover 0.43 km |
| Land use | unmapped 29.3 %, residential 27.5 %, farmland 20.6 %, construction 10.2 %, industrial 3.9 %, railway 2.8 %, park 2.5 % |
| Platforms / canopies / landmarks | 2 / 0 / 2 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 10 | 0.02 | 70 % | 90 % | 142 | 12 |
| B 0.5–2 km massing | 55 | 0.17 | 74.5 % | 89.1 % | 631 | 7 |
| C 2–5 km tiles (seen tiles only) | 731 | 1.44 | 61.4 % | 40.4 % | 2,940 | 8 |
| **Total** | | | | | **3,713** (0.6 % of the 610,000 headroom) | **27** (12.3 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 179.3 km of main road and 56.3 km of main line within 10 km; land use unmapped 65.1 %, farmland 12.2 %, residential 9.6 %, industrial 9.3 %, water 0.8 %.

Far landmarks: building:yes (building:yes, 2.7 km); building:yes (building:yes, 2.7 km); building:yes (building:yes, 2.7 km); building:yes (building:yes, 2.8 km); building:yes (building:yes, 2.8 km); building:yes (building:yes, 2.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only shihezi`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/shihezi.json](osm/shihezi.json), [ring B massing](osm/shihezi.massing.json.gz).
