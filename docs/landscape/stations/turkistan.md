# 035 · Turkistan

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform left in game · travel bearing 127.5° (osm main-line axis within 450 m)

OSM station: [Түркістан (node/1326669039)](https://www.openstreetmap.org/node/1326669039) at 43.285703, 68.212995; name-match, 3391 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.285703/68.212995)

![2 km OSM map of Turkistan](maps/turkistan.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -7 m along): about 80 m along the track × 16 m deep, footprint 1,214 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 2 buildings, median 8 m (yes); right: 0 buildings, median – m (none).
- **Road pattern**: 13.5 km of road per km² (town streets); main roads near the station: Тәуке хан даңғылы, Абылай хан көшесі.
- **Water**: Скважина №13-15 ТОО ТемиржолСу-Арысь.
- **Far ring (2–5 km)**: 1.9 % of its buildings are seen from the track (50 of 645 tiles); the far skyline rises above the near one in 6 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Hampton by Hilton Turkistan (76°, 5.3 km), «Әзірет Сұлтан» Ұлттық тарихи-мәдени музей-қорығы (73°, 5.2 km); flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 8,341 (374) |
| Building cover | 10.9 % |
| Height or levels tagged | 0.8 % (median 1 levels, median 3.2 m, max 16 m) |
| Height spread | 0-6 m: 38, 6-12 m: 23, 12-20 m: 5, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.1 % tagged) | hipped 100 % |
| Building types | yes 99.4 %, apartments 0.3 %, commercial 0.1 %, house 0.1 %, school 0.1 %, kindergarten 0 %, transportation 0 %, retail 0 % |
| Materials / colours | plastered (11), #edcdb7 (11) |
| Roads | 169.9 km, 13.5 km/km² (main roads 1.41 km/km²) |
| Rail | rail:siding 17.53 km, rail:spur 11.07 km, rail 11.06 km, rail:yard 2.92 km, rail:crossover 0.23 km |
| Land use | unmapped 50.5 %, residential 36.6 %, industrial 6.9 %, civic 2.2 %, cemetery 2.1 %, park 0.8 %, commercial 0.5 % |
| Platforms / canopies / landmarks | 2 / 0 / 23 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 374 | 0.11 | 11 % | 31.3 % | 4,330 | 12 |
| B 0.5–2 km massing | 7,967 | 1.26 | 0.3 % | 7.2 % | 80,798 | 16 |
| C 2–5 km tiles (seen tiles only) | 17,821 | 3.40 | 0.7 % | 1.9 % | 1,910 | 8 |
| **Total** | | | | | **87,038** (14.3 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 61.3 km of main road and 57.6 km of main line within 10 km; land use unmapped 88.5 %, residential 8.4 %, park 0.8 %, farmland 0.6 %, water 0.5 %.

Far landmarks: Қожа Ахмет Ясауи кесенесі (museum, 4.9 km); «Әзірет Сұлтан» Ұлттық тарихи-мәдени музей-қорығы (museum, 4.7 km); SH7246 (tower, 4.6 km); tower (tower, 4.2 km); tower (tower, 4.2 km); water_tower (water_tower, 4.2 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 50.5 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only turkistan`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/turkistan.json](osm/turkistan.json), [ring B massing](osm/turkistan.massing.json.gz).
