# 115 · Dease Lake Halt

Canada · region `subarctic-wild` · tier halt · style `alpine-halt` · platform left in game · travel bearing 179.3° (route-bearing (no main rail line within 450 m))

OSM station: not found at 58.44, -130; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/58.44/-130)

![2 km OSM map of Dease Lake Halt](maps/dease-lake-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 9 buildings, median 7 m (house); right: 2 buildings, median 8 m (house, yes).
- **Road pattern**: 2 km of road per km² (sparse, rural); main roads near the station: Cassiar Highway.
- **Water**: Allan Lake, Dease Lake, Phillipone Lake.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 33 tiles); the far skyline rises above the near one in 12 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Tatsho Mountain (248°, 5.2 km), Tanzilla Butte (122°, 9.8 km); highest terrain silhouette 6.95° at bearing 250°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 215 (98) |
| Building cover | 0.4 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 63.7 %, house 33.5 %, school 0.5 %, hangar 0.5 %, hospital 0.5 %, public 0.5 %, roof 0.5 %, commercial 0.5 % |
| Materials / colours | – |
| Roads | 24.9 km, 2 km/km² (main roads 0.68 km/km²) |
| Rail | – |
| Land use | forest 82.4 %, water 6.4 %, residential 5.2 %, unmapped 3.8 %, industrial 1.8 %, scrub 0.3 %, civic 0.2 % |
| Platforms / canopies / landmarks | 0 / 0 / 10 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 98 | 0.02 | 0 % | 30.6 % | 1,452 | 12 |
| B 0.5–2 km massing | 117 | 0.03 | 0 % | 8.5 % | 1,287 | 9 |
| C 2–5 km tiles (seen tiles only) | 103 | 0.02 | 0 % | 0 % | 0 | 8 |
| **Total** | | | | | **2,739** (0.4 % of the 610,000 headroom) | **29** (13.2 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 20.7 km of main road and 0 km of main line within 10 km; land use forest 89.4 %, water 9.1 %, scrub 1.2 %, unmapped 0.2 %, park 0 %.

Far landmarks: water_tower (water_tower, 4.0 km); water_tower (water_tower, 4.0 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only dease-lake-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/dease-lake-halt.json](osm/dease-lake-halt.json), [ring B massing](osm/dease-lake-halt.massing.json.gz).
