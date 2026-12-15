# 040 · Altynkol / Khorgos

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform right in game · travel bearing 88.6° (route-bearing (no main rail line within 450 m))

OSM station: not found at 44.2, 80.38; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.2/80.38)

![2 km OSM map of Altynkol / Khorgos](maps/altynkol-khorgos.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 2.9 km of road per km² (sparse, rural); main roads near the station: none mapped within 600 m.
- **Water**: 霍尔果斯河 / Қорғас.
- **Far ring (2–5 km)**: 22 % of its buildings are seen from the track (100 of 218 tiles); the far skyline rises above the near one in 73 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks 霍尔果斯站 (130°, 7.6 km); highest terrain silhouette 1.28° at bearing 2°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 42 (0) |
| Building cover | 0.6 % |
| Height or levels tagged | 54.8 % (median 1 levels, median 3.2 m, max 12.8 m) |
| Height spread | 0-6 m: 18, 6-12 m: 4, 12-20 m: 1, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 90.5 %, construction 7.1 %, residential 2.4 % |
| Materials / colours | – |
| Roads | 36.7 km, 2.9 km/km² (main roads 0.66 km/km²) |
| Rail | – |
| Land use | unmapped 88.5 %, commercial 7.7 %, residential 2.2 %, water 0.7 %, industrial 0.3 %, civic 0.3 %, park 0.1 % |
| Platforms / canopies / landmarks | 0 / 0 / 1 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| B 0.5–2 km massing | 42 | 0.08 | 54.8 % | 83.3 % | 648 | 5 |
| C 2–5 km tiles (seen tiles only) | 971 | 1.49 | 70.3 % | 22 % | 2,930 | 8 |
| **Total** | | | | | **3,578** (0.6 % of the 610,000 headroom) | **13** (5.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 109.6 km of main road and 42.3 km of main line within 10 km; land use unmapped 71.9 %, farmland 8.3 %, scrub 7.1 %, industrial 7.1 %, residential 3.3 %.

Far landmarks: building:yes (building:yes, 2.5 km); building:yes (building:yes, 2.5 km); building:yes (building:yes, 2.6 km); 琪瑞大厦 (building:yes, 2.6 km); building:yes (building:yes, 2.6 km); building:yes (building:yes, 2.9 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Roof shape tagged on only 0 % of buildings.
- 88.5 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only altynkol-khorgos`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/altynkol-khorgos.json](osm/altynkol-khorgos.json), [ring B massing](osm/altynkol-khorgos.massing.json.gz).
