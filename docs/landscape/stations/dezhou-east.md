# 071 · Dezhou East (德州东站)

China · region `north-china-plain` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 1.4° (osm main-line axis within 450 m)

OSM station: not found at 37.45, 116.45; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/37.45/116.45)

![2 km OSM map of Dezhou East](maps/dezhou-east.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 5.9 km of road per km² (sparse, rural); main roads near the station: 崇德十大道, 崇德八大道.
- **Far ring (2–5 km)**: 54.5 % of its buildings are seen from the track (17 of 32 tiles); the far skyline rises above the near one in 20 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 21 (2) |
| Building cover | 1 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 100 % |
| Materials / colours | – |
| Roads | 74.3 km, 5.9 km/km² (main roads 5.3 km/km²) |
| Rail | rail 15.48 km |
| Land use | unmapped 97.2 %, industrial 2 %, residential 0.4 %, water 0.2 %, farmland 0.1 %, civic 0 %, railway 0 % |
| Platforms / canopies / landmarks | 0 / 0 / 8 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 2 | 0.01 | 0 % | 100 % | 20 | 12 |
| B 0.5–2 km massing | 19 | 0.12 | 0 % | 89.5 % | 199 | 6 |
| C 2–5 km tiles (seen tiles only) | 44 | 0.39 | 0 % | 54.5 % | 250 | 8 |
| **Total** | | | | | **469** (0.1 % of the 610,000 headroom) | **26** (11.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0 m along the track (no surface track at -2000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 302 km of main road and 90.8 km of main line within 10 km; land use unmapped 95.3 %, residential 2.2 %, water 1 %, civic 0.6 %, park 0.5 %.

Far landmarks: tower (tower, 2.0 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 97.2 % of the circle has no land-use polygon.
- Only 21 buildings mapped against 74 km of road: buildings are likely under-mapped (check satellite / Overture).

## References

Visual references not collected yet: `npm run refs:stations -- visual --only dezhou-east`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/dezhou-east.json](osm/dezhou-east.json), [ring B massing](osm/dezhou-east.massing.json.gz).
