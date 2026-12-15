# 038 · Shu

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform right in game · travel bearing 32.9° (osm main-line axis within 450 m)

OSM station: [Шу (node/4032336053)](https://www.openstreetmap.org/node/4032336053) at 43.601007, 73.761092; nearest-train-station, 142 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.601007/73.761092)

![2 km OSM map of Shu](maps/shu.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 5 m along): about 114 m along the track × 39 m deep, footprint 2,939 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 12 buildings, median 8 m (yes); right: 5 buildings, median 8 m (yes).
- **Road pattern**: 11.5 km of road per km² (town streets); main roads near the station: улица Сатпаева, улица Спатая-батыра, улица Кайырхана Бекбосынова, Жетіген көшесі.
- **Water**: Чу.
- **Far ring (2–5 km)**: 2.7 % of its buildings are seen from the track (45 of 314 tiles); the near ring hides the far skyline. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks TA44583 (269°, 7.7 km); flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 11,752 (739) |
| Building cover | 13.7 % |
| Height or levels tagged | 0.1 % (median 3 levels, median 6.4 m, max 16 m) |
| Height spread | 0-6 m: 4, 6-12 m: 7, 12-20 m: 5, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 98.3 %, house 1.4 %, apartments 0.2 %, retail 0.1 %, commercial 0 %, kindergarten 0 %, hospital 0 %, school 0 % |
| Materials / colours | – |
| Roads | 143.9 km, 11.5 km/km² (main roads 1.11 km/km²) |
| Rail | rail:siding 42.77 km, rail:yard 14.85 km, rail:spur 9.85 km, rail 7.93 km, rail:crossover 0.05 km |
| Land use | residential 85.2 %, unmapped 7.1 %, industrial 2.6 %, water 2.5 %, farmland 1 %, park 0.7 %, commercial 0.5 % |
| Platforms / canopies / landmarks | 2 / 0 / 8 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 739 | 0.14 | 0.4 % | 23.1 % | 12,853 | 12 |
| B 0.5–2 km massing | 11,013 | 1.58 | 0.1 % | 5.7 % | 132,975 | 16 |
| C 2–5 km tiles (seen tiles only) | 9,619 | 1.53 | 0 % | 2.7 % | 1,580 | 8 |
| **Total** | | | | | **147,408** (24.2 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 56.1 km of main road and 44 km of main line within 10 km; land use unmapped 90.3 %, residential 7.1 %, water 1.5 %, farmland 0.5 %, park 0.4 %.


## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only shu`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/shu.json](osm/shu.json), [ring B massing](osm/shu.massing.json.gz).
