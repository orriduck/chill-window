# 033 · Kazaly

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform left in game · travel bearing 112.3° (osm main-line axis within 450 m)

OSM station: [Қазалы (node/2389857352)](https://www.openstreetmap.org/node/2389857352) at 45.852096, 62.157883; nearest-train-station, 654 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/45.852096/62.157883)

![2 km OSM map of Kazaly](maps/kazaly.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -8 m along): about 81 m along the track × 19 m deep, footprint 1,320 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 3 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 8 buildings, median 8 m (yes).
- **Road pattern**: 10.9 km of road per km² (town streets); main roads near the station: улица Михайлюк, Михайлюк көшесі, Әйтеке би көшесі, Роза Бағланова көшесі.
- **Far ring (2–5 km)**: 5.5 % of its buildings are seen from the track (39 of 179 tiles); the far skyline rises above the near one in 1 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,698 (262) |
| Building cover | 7.9 % |
| Height or levels tagged | 0.1 % (median 2 levels, median 6.4 m, max 12.8 m) |
| Height spread | 0-6 m: 3, 6-12 m: 4, 12-20 m: 1, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 99.9 %, house 0 %, school 0 %, train_station 0 %, university 0 %, residential 0 % |
| Materials / colours | – |
| Roads | 137.3 km, 10.9 km/km² (main roads 1.34 km/km²) |
| Rail | rail:spur 17.33 km, rail:siding 16.81 km, rail 5.35 km, rail:yard 2.71 km, rail:crossover 0.02 km |
| Land use | residential 96.5 %, unmapped 2.9 %, park 0.5 %, civic 0.1 %, cemetery 0.1 %, water 0 % |
| Platforms / canopies / landmarks | 3 / 0 / 10 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 262 | 0.09 | 0.8 % | 38.5 % | 3,040 | 12 |
| B 0.5–2 km massing | 6,436 | 0.90 | 0.1 % | 10.3 % | 64,906 | 16 |
| C 2–5 km tiles (seen tiles only) | 2,804 | 0.52 | 0 % | 5.5 % | 1,290 | 8 |
| **Total** | | | | | **69,236** (11.4 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 19.2 km of main road and 30 km of main line within 10 km; land use unmapped 84.9 %, farmland 11.8 %, residential 2 %, water 1.2 %, park 0 %.

Far landmarks: water_tower (water_tower, 3.1 km); телевышка (tower, 3.9 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only kazaly`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/kazaly.json](osm/kazaly.json), [ring B massing](osm/kazaly.massing.json.gz).
