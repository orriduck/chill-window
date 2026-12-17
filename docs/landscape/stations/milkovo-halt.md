# 096 · Milkovo Halt

Russia · region `subarctic-wild` · tier halt · style `alpine-halt` · platform right in game · travel bearing 18.2° (route-bearing (no main rail line within 450 m))

OSM station: [Автостанция Мильково (way/665407033)](https://www.openstreetmap.org/way/665407033) at 54.695995, 158.620441; nearest-train-station, 446 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/54.695995/158.620441)

![2 km OSM map of Milkovo Halt](maps/milkovo-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 0 m along): about 27 m along the track × 40 m deep, footprint 479 m², 1 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 9 buildings, median 8 m (yes, roof); right: 14 buildings, median 8 m (yes).
- **Road pattern**: 6.4 km of road per km² (sparse, rural); main roads near the station: Советская улица.
- **Water**: Амшарик, Мильковушка, Антоновка.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 34 tiles); the far skyline rises above the near one in 1 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 5.89° at bearing 346°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,076 (231) |
| Building cover | 2.5 % |
| Height or levels tagged | 3.1 % (median 3 levels, median 9.6 m, max 16 m) |
| Height spread | 0-6 m: 9, 6-12 m: 15, 12-20 m: 9, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 93.2 %, apartments 1.9 %, garages 1.8 %, school 0.6 %, industrial 0.6 %, retail 0.5 %, commercial 0.3 %, kindergarten 0.2 % |
| Materials / colours | – |
| Roads | 80.2 km, 6.4 km/km² (main roads 0.72 km/km²) |
| Rail | – |
| Land use | unmapped 68.3 %, forest 19.9 %, water 7.2 %, scrub 1.7 %, park 1.2 %, civic 0.6 %, cemetery 0.3 % |
| Platforms / canopies / landmarks | 0 / 1 / 12 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 231 | 0.07 | 8.7 % | 32.9 % | 2,511 | 12 |
| B 0.5–2 km massing | 845 | 0.24 | 1.5 % | 1.7 % | 9,146 | 10 |
| C 2–5 km tiles (seen tiles only) | 144 | 0.03 | 0 % | 0 % | 0 | 8 |
| **Total** | | | | | **11,657** (1.9 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 20.9 km of main road and 0 km of main line within 10 km; land use forest 66.7 %, unmapped 27.4 %, farmland 3.7 %, water 2.2 %, park 0 %.

Far landmarks: tower (tower, 3.7 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- No platforms mapped within 800 m.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 68.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only milkovo-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/milkovo-halt.json](osm/milkovo-halt.json), [ring B massing](osm/milkovo-halt.massing.json.gz).
