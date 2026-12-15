# 045 · Turpan North (吐鲁番北站)

China · region `hexi-desert` · tier regional · style `cn-hsr-canopy` · platform left in game · travel bearing 107.9° (route-bearing (no main rail line within 450 m))

OSM station: not found at 42.99, 89.18; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.99/89.18)

![2 km OSM map of Turpan North](maps/turpan-north.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 3.8 km of road per km² (sparse, rural); main roads near the station: none mapped within 600 m.
- **Far ring (2–5 km)**: 61.7 % of its buildings are seen from the track (41 of 45 tiles); the far skyline rises above the near one in 36 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks 吐鲁番博物馆 (173°, 5.5 km), سۇلايمان (ئىمىن) ۋاڭ مۇنارى苏公塔 (163°, 6.5 km), tower (160°, 6.4 km), tower (160°, 6.4 km); highest terrain silhouette 3.98° at bearing 60°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 9 (0) |
| Building cover | 0.3 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 100 % |
| Materials / colours | – |
| Roads | 47.9 km, 3.8 km/km² (main roads 1.13 km/km²) |
| Rail | – |
| Land use | unmapped 42 %, farmland 33.7 %, residential 20.6 %, civic 1.6 %, industrial 1 %, bare 0.9 %, water 0.2 % |
| Platforms / canopies / landmarks | 0 / 0 / 2 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| B 0.5–2 km massing | 9 | 0.04 | 0 % | 77.8 % | 90 | 3 |
| C 2–5 km tiles (seen tiles only) | 167 | 0.16 | 32.3 % | 61.7 % | 1,020 | 8 |
| **Total** | | | | | **1,110** (0.2 % of the 610,000 headroom) | **11** (5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 141 km of main road and 35.2 km of main line within 10 km; land use unmapped 69.7 %, bare 11.7 %, residential 7.8 %, farmland 4.4 %, water 3.1 %.

Far landmarks: building:yes (building:yes, 4.3 km); building:yes (building:yes, 4.4 km); building:yes (building:yes, 4.4 km); building:yes (building:yes, 4.4 km); building:yes (building:yes, 4.5 km); building:yes (building:yes, 4.5 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 42 % of the circle has no land-use polygon.
- Only 9 buildings mapped against 48 km of road: buildings are likely under-mapped (check satellite / Overture).

## References

Visual references not collected yet: `npm run refs:stations -- visual --only turpan-north`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/turpan-north.json](osm/turpan-north.json), [ring B massing](osm/turpan-north.massing.json.gz).
