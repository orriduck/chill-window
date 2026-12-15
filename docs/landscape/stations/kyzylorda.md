# 034 · Kyzylorda

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform right in game · travel bearing 101.5° (osm main-line axis within 450 m)

OSM station: [Қызылорда (node/4029732481)](https://www.openstreetmap.org/node/4029732481) at 44.854726, 65.495389; name-match, 639 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.854726/65.495389)

![2 km OSM map of Kyzylorda](maps/kyzylorda.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -16 m along): about 66 m along the track × 14 m deep, footprint 844 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 4 buildings, median 8 m (yes); right: 10 buildings, median 8 m (yes).
- **Road pattern**: 15 km of road per km² (town streets); main roads near the station: Сүлейменов көшесі, Қонаев көшесі, улица Ауельбекова, Ауельбекова улица, Егизбаева улица.
- **Landmarks**: Қазан храмы (worship:christian, 1461 m); Қазан храмы (worship:christian, 1467 m).
- **Water**: Сырдария.
- **Far ring (2–5 km)**: 0.7 % of its buildings are seen from the track (35 of 771 tiles); the far skyline rises above the near one in 4 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 7,343 (402) |
| Building cover | 13.5 % |
| Height or levels tagged | 1.9 % (median 2 levels, median 6.4 m, max 28.8 m) |
| Height spread | 0-6 m: 49, 6-12 m: 35, 12-20 m: 50, 20-40 m: 3, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | flat 100 % |
| Building types | yes 97.9 %, apartments 0.9 %, retail 0.2 %, school 0.2 %, commercial 0.2 %, office 0.1 %, residential 0.1 %, hospital 0 % |
| Materials / colours | – |
| Roads | 188.2 km, 15 km/km² (main roads 3.43 km/km²) |
| Rail | rail:spur 15.95 km, rail:siding 15.29 km, rail:yard 12.83 km, rail 8.09 km, rail:crossover 0.31 km |
| Land use | unmapped 93.7 %, cemetery 3 %, residential 1.3 %, park 1.1 %, civic 0.5 %, water 0.4 %, parking 0.1 % |
| Platforms / canopies / landmarks | 2 / 0 / 12 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 402 | 0.10 | 2 % | 27.4 % | 4,422 | 12 |
| B 0.5–2 km massing | 6,941 | 1.59 | 1.9 % | 7.1 % | 72,599 | 16 |
| C 2–5 km tiles (seen tiles only) | 19,425 | 3.89 | 3.3 % | 0.7 % | 1,390 | 8 |
| **Total** | | | | | **78,411** (12.9 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 49.7 km of main road and 41.5 km of main line within 10 km; land use unmapped 85.5 %, residential 9.3 %, water 2.2 %, industrial 1.6 %, farmland 0.8 %.

Far landmarks: chimney (chimney, 3.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 93.7 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only kyzylorda`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/kyzylorda.json](osm/kyzylorda.json), [ring B massing](osm/kyzylorda.massing.json.gz).
