# 076 · Jinzhou South (锦州南站)

China · region `manchuria` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 38° (osm main-line axis within 450 m)

OSM station: [锦州南 (node/8431451881)](https://www.openstreetmap.org/node/8431451881) at 41.014496, 121.121162; name-match, 4252 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.014496/121.121162)

![2 km OSM map of Jinzhou South](maps/jinzhou-south.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -27 m along): about 154 m along the track × 38 m deep, footprint 5,482 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 3.6 km of road per km² (sparse, rural); main roads near the station: 东海大道, 京抚线, 中山路.
- **Far ring (2–5 km)**: 8.3 % of its buildings are seen from the track (1 of 7 tiles); the far skyline rises above the near one in 6 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks 王家席铺山 (340°, 5.4 km); highest terrain silhouette 2.34° at bearing 106°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3 (2) |
| Building cover | 0.1 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | train_station 33.3 %, yes 33.3 %, commercial 33.3 % |
| Materials / colours | – |
| Roads | 45.3 km, 3.6 km/km² (main roads 3.24 km/km²) |
| Rail | rail 14.53 km |
| Land use | unmapped 86.4 %, residential 4.8 %, industrial 3.9 %, farmland 3.4 %, railway 0.6 %, civic 0.6 %, water 0.2 % |
| Platforms / canopies / landmarks | 0 / 0 / 0 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 2 | 0.01 | 0 % | 100 % | 20 | 12 |
| B 0.5–2 km massing | 1 | 0.01 | 0 % | 100 % | 22 | 1 |
| C 2–5 km tiles (seen tiles only) | 12 | 0.02 | 0 % | 8.3 % | 10 | 8 |
| **Total** | | | | | **52** (0 % of the 610,000 headroom) | **21** (9.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 203.9 km of main road and 76.6 km of main line within 10 km; land use unmapped 95.4 %, water 2.5 %, residential 0.9 %, civic 0.6 %, park 0.4 %.

Far landmarks: 青石龙山 (peak, 4.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 86.4 % of the circle has no land-use polygon.
- Only 3 buildings mapped against 45 km of road: buildings are likely under-mapped (check satellite / Overture).

## References

Visual references not collected yet: `npm run refs:stations -- visual --only jinzhou-south`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/jinzhou-south.json](osm/jinzhou-south.json), [ring B massing](osm/jinzhou-south.massing.json.gz).
