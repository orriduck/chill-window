# 082 · Mudanjiang (牡丹江站)

China · region `manchuria` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 64.5° (osm main-line axis within 450 m)

OSM station: [牡丹江 (node/1603990218)](https://www.openstreetmap.org/node/1603990218) at 44.589094, 129.60515; name-match, 420 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.589094/129.60515)

![2 km OSM map of Mudanjiang](maps/mudanjiang.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 1 m along): about 183 m along the track × 263 m deep, footprint 23,481 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 8 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 13.5 km of road per km² (town streets); main roads near the station: 西三条路, 光华街, 新华路, 东海林街, 西海林街.
- **Water**: 北安河, 牛角湖.
- **Far ring (2–5 km)**: 18.6 % of its buildings are seen from the track (93 of 277 tiles); the far skyline rises above the near one in 41 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 2.64° at bearing 8°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,143 (72) |
| Building cover | 10.1 % |
| Height or levels tagged | 33.9 % (median 1 levels, median 3.2 m, max 76.8 m) |
| Height spread | 0-6 m: 381, 6-12 m: 1, 12-20 m: 1, 20-40 m: 2, 40-80 m: 3, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 86.2 %, apartments 9.4 %, commercial 1.7 %, school 1.7 %, hospital 0.6 %, retail 0.1 %, stadium 0.1 %, train_station 0.1 % |
| Materials / colours | – |
| Roads | 169.8 km, 13.5 km/km² (main roads 8.43 km/km²) |
| Rail | rail 29.55 km, rail:siding 27.63 km, rail:yard 24.12 km, rail:spur 3.46 km, rail:crossover 1.33 km |
| Land use | unmapped 70.9 %, residential 11.3 %, railway 6.6 %, park 5.1 %, civic 3.6 %, water 1.7 %, industrial 0.3 % |
| Platforms / canopies / landmarks | 8 / 0 / 32 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 72 | 0.10 | 4.2 % | 62.5 % | 1,074 | 12 |
| B 0.5–2 km massing | 1,071 | 1.18 | 35.9 % | 27.8 % | 13,986 | 16 |
| C 2–5 km tiles (seen tiles only) | 1,758 | 1.90 | 28.7 % | 18.6 % | 2,810 | 8 |
| **Total** | | | | | **17,870** (2.9 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 271.4 km of main road and 138.3 km of main line within 10 km; land use unmapped 66.1 %, forest 26.1 %, water 2.2 %, residential 1.9 %, industrial 1.5 %.

Far landmarks: chimney (chimney, 3.0 km); chimney (chimney, 3.0 km); chimney (chimney, 3.1 km); chimney (chimney, 3.8 km); chimney (chimney, 4.0 km); chimney (chimney, 4.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Roof shape tagged on only 0 % of buildings.
- 70.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only mudanjiang`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/mudanjiang.json](osm/mudanjiang.json), [ring B massing](osm/mudanjiang.massing.json.gz).
