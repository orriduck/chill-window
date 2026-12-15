# 053 · Tianshui South (天水南站)

China · region `central-china` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 108.1° (osm main-line axis within 450 m)

OSM station: [天水南 (node/3682237011)](https://www.openstreetmap.org/node/3682237011) at 34.551017, 105.852325; name-match, 1902 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/34.551017/105.852325)

![2 km OSM map of Tianshui South](maps/tianshui-south.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -20 m along): about 154 m along the track × 45 m deep, footprint 6,571 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 5 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 1 buildings, median 8 m (yes); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 6.4 km of road per km² (sparse, rural); main roads near the station: none mapped within 600 m.
- **Water**: 藉河.
- **Far ring (2–5 km)**: 67.3 % of its buildings are seen from the track (199 of 263 tiles); the far skyline rises above the near one in 79 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 4 buildings of 40 m and taller are seen from the track; landmarks building:apartments (293°, 8.8 km), building:apartments (293°, 8.8 km), building:apartments (292°, 8.8 km), building:apartments (292°, 8.8 km); highest terrain silhouette 11.18° at bearing 170°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 279 (23) |
| Building cover | 3.3 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 84.2 %, industrial 9.3 %, apartments 2.5 %, school 2.2 %, hangar 1.4 %, train_station 0.4 % |
| Materials / colours | – |
| Roads | 80.6 km, 6.4 km/km² (main roads 1.96 km/km²) |
| Rail | tram 13.83 km, rail 8 km, rail:siding 5.97 km, tram:yard 4.74 km, rail:yard 2.66 km |
| Land use | farmland 37.2 %, unmapped 32.1 %, industrial 10.1 %, residential 10 %, construction 3.6 %, railway 2.2 %, water 1.7 % |
| Platforms / canopies / landmarks | 5 / 0 / 0 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 23 | 0.06 | 0 % | 73.9 % | 311 | 12 |
| B 0.5–2 km massing | 256 | 0.35 | 0 % | 92.2 % | 2,992 | 10 |
| C 2–5 km tiles (seen tiles only) | 2,089 | 2.11 | 0 % | 67.3 % | 6,580 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 4 | 0.00 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **9,883** (1.6 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 1000, 2000, 0 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 183.2 km of main road and 92 km of main line within 10 km; land use unmapped 75.5 %, farmland 9.2 %, forest 5.4 %, residential 5.2 %, water 1.6 %.

Far landmarks: chimney (chimney, 2.0 km); tower (tower, 2.3 km); water_tower (water_tower, 3.0 km); chimney (chimney, 3.4 km); chimney (chimney, 3.5 km); water_tower (water_tower, 4.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only tianshui-south`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/tianshui-south.json](osm/tianshui-south.json), [ring B massing](osm/tianshui-south.massing.json.gz).
