# 104 · Galena Halt

USA · region `subarctic-wild` · tier halt · style `alpine-halt` · platform right in game · travel bearing 89.9° (route-bearing (no main rail line within 450 m))

OSM station: not found at 64.73, -156.93; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/64.73/-156.93)

![2 km OSM map of Galena Halt](maps/galena-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 1.5 km of road per km² (sparse, rural); main roads near the station: 3rd Avenue.
- **Water**: Yukon River.
- **Far ring (2–5 km)**: 11.4 % of its buildings are seen from the track (12 of 41 tiles); the far skyline rises above the near one in 19 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 1.19° at bearing 346°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 104 (4) |
| Building cover | 0.3 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 100 % |
| Materials / colours | – |
| Roads | 18.9 km, 1.5 km/km² (main roads 0.31 km/km²) |
| Rail | – |
| Land use | water 37.3 %, unmapped 31.8 %, forest 27.6 %, civic 1.5 %, residential 1.4 %, scrub 0.4 % |
| Platforms / canopies / landmarks | 0 / 0 / 0 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 4 | 0.00 | 0 % | 100 % | 58 | 12 |
| B 0.5–2 km massing | 100 | 0.03 | 0 % | 21 % | 1,390 | 5 |
| C 2–5 km tiles (seen tiles only) | 317 | 0.03 | 0 % | 11.4 % | 390 | 8 |
| **Total** | | | | | **1,838** (0.3 % of the 610,000 headroom) | **25** (11.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 0 km of main road and 0 km of main line within 10 km; land use unmapped 63.9 %, forest 17.7 %, water 13.4 %, scrub 3.8 %, park 1.2 %.


## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only galena-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/galena-halt.json](osm/galena-halt.json), [ring B massing](osm/galena-halt.massing.json.gz).
