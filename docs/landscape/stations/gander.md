# 171 · Gander

Canada · region `maritimes` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 116.4° (route-bearing (no main rail line within 450 m))

OSM station: not found at 48.95, -54.61; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/48.95/-54.61)

![2 km OSM map of Gander](maps/gander.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 6 buildings, median 7 m (house); right: 0 buildings, median – m (none).
- **Road pattern**: 5.4 km of road per km² (sparse, rural); main roads near the station: Elizabeth Drive, Trans Canada Highway.
- **Landmarks**: Joseph R. Smallwood Arts and Culture Centre (building:yes, 933 m); Joseph R. Smallwood Arts and Culture Centre (building:yes, 955 m).
- **Water**: Gander Lake.
- **Far ring (2–5 km)**: 3.4 % of its buildings are seen from the track (3 of 48 tiles); the far skyline rises above the near one in 4 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 0.67° at bearing 334°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 945 (181) |
| Building cover | 2.6 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | house 64.9 %, yes 26.2 %, shed 5 %, retail 0.7 %, apartments 0.7 %, garage 0.7 %, commercial 0.4 %, roof 0.4 % |
| Materials / colours | – |
| Roads | 68.3 km, 5.4 km/km² (main roads 1.67 km/km²) |
| Rail | – |
| Land use | unmapped 43.4 %, residential 20.1 %, water 19.7 %, commercial 5.3 %, civic 4 %, forest 3.4 %, park 3.1 % |
| Platforms / canopies / landmarks | 0 / 2 / 30 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 181 | 0.04 | 0 % | 33.7 % | 3,429 | 12 |
| B 0.5–2 km massing | 764 | 0.28 | 0 % | 5.8 % | 9,272 | 11 |
| C 2–5 km tiles (seen tiles only) | 178 | 0.13 | 0 % | 3.4 % | 90 | 8 |
| **Total** | | | | | **12,791** (2.1 % of the 610,000 headroom) | **31** (14.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 36.1 km of main road and 0 km of main line within 10 km; land use unmapped 84.3 %, water 15.2 %, industrial 0.4 %, civic 0.1 %, park 0.1 %.

Far landmarks: tower (tower, 3.9 km); tower (tower, 4.0 km); tower (tower, 4.0 km); tower (tower, 4.0 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 43.4 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only gander`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/gander.json](osm/gander.json), [ring B massing](osm/gander.massing.json.gz).
