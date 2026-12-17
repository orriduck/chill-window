# 032 · Aral

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform right in game · travel bearing 97.4° (osm main-line axis within 450 m)

OSM station: [Арал теңізі (node/1802312886)](https://www.openstreetmap.org/node/1802312886) at 46.80118, 61.675161; name-match, 414 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/46.80118/61.675161)

![2 km OSM map of Aral](maps/aral.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -6 m along): about 48 m along the track × 15 m deep, footprint 699 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 3 buildings, median 7 m (house, yes); right: 18 buildings, median 8 m (yes).
- **Road pattern**: 8.8 km of road per km² (town streets); main roads near the station: улица Нуржаубаева, улица Казыбек би, улица Бекетай би.
- **Far ring (2–5 km)**: 1.5 % of its buildings are seen from the track (23 of 174 tiles); the far skyline rises above the near one in 1 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,578 (407) |
| Building cover | 6.1 % |
| Height or levels tagged | 0.3 % (median 1 levels, median 3.2 m, max 10 m) |
| Height spread | 0-6 m: 12, 6-12 m: 3, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | gabled 100 % |
| Building types | yes 77.4 %, house 22.3 %, school 0.1 %, commercial 0 %, train_station 0 %, office 0 %, warehouse 0 %, mosque 0 % |
| Materials / colours | brick (1) |
| Roads | 111 km, 8.8 km/km² (main roads 1.02 km/km²) |
| Rail | rail 10.99 km, rail:siding 9.43 km, rail:spur 9.39 km, rail:yard 1.42 km, rail:crossover 0.31 km |
| Land use | residential 72.3 %, unmapped 8.3 %, scrub 7.7 %, construction 6 %, water 2.8 %, industrial 1.5 %, cemetery 0.8 % |
| Platforms / canopies / landmarks | 2 / 0 / 13 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 407 | 0.07 | 1 % | 30 % | 4,838 | 12 |
| B 0.5–2 km massing | 4,171 | 0.70 | 0.3 % | 12.9 % | 42,169 | 16 |
| C 2–5 km tiles (seen tiles only) | 3,179 | 0.56 | 0.1 % | 1.5 % | 710 | 8 |
| **Total** | | | | | **47,717** (7.8 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000 m along the track (no surface track at -2000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 20.9 km of main road and 52 km of main line within 10 km; land use unmapped 97.6 %, scrub 2.2 %, residential 0.1 %, industrial 0 %, cemetery 0 %.


## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only aral`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/aral.json](osm/aral.json), [ring B massing](osm/aral.massing.json.gz).
