# 101 · Anadyr Boreal Halt

Russia · region `subarctic-wild` · tier halt · style `alpine-halt` · platform left in game · travel bearing 24.8° (route-bearing (no main rail line within 450 m))

OSM station: [Anadyr Boreal Halt (node/1506380691)](https://www.openstreetmap.org/node/1506380691) at 64.736478, 177.532505; nearest-train-station, 1703 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/64.736478/177.532505)

![2 km OSM map of Anadyr Boreal Halt](maps/anadyr-boreal.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 1 buildings, median 8 m (yes); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 3.8 km of road per km² (sparse, rural); main roads near the station: Партизанская улица, Советская улица, улица Ленина, улица Мира, Кооперативная улица.
- **Water**: Казачка.
- **Far ring (2–5 km)**: 11.2 % of its buildings are seen from the track (12 of 54 tiles); the far skyline rises above the near one in 17 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Святого Михаила (271°, 7.0 km); highest terrain silhouette 2.56° at bearing 258°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 572 (27) |
| Building cover | 2.8 % |
| Height or levels tagged | 25.9 % (median 1 levels, median 3.2 m, max 28.8 m) |
| Height spread | 0-6 m: 95, 6-12 m: 15, 12-20 m: 31, 20-40 m: 7, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (3.1 % tagged) | flat 55.6 %, hipped 44.4 % |
| Building types | yes 90 %, apartments 3 %, house 1.7 %, garages 1.2 %, detached 0.7 %, public 0.5 %, school 0.5 %, kindergarten 0.3 % |
| Materials / colours | wood (5), metal (3), plaster (1), white (3), lightgrey (2), azure (1), #d05826, #d1d064, #5fabd7, #543d37, #84a530, #f5efec (1), lightgray (1) |
| Roads | 48.1 km, 3.8 km/km² (main roads 1.04 km/km²) |
| Rail | – |
| Land use | unmapped 87.6 %, industrial 5.3 %, residential 3.7 %, water 1.5 %, scrub 0.9 %, civic 0.5 %, park 0.3 % |
| Platforms / canopies / landmarks | 0 / 0 / 21 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 27 | 0.02 | 33.3 % | 88.9 % | 464 | 12 |
| B 0.5–2 km massing | 545 | 0.34 | 25.5 % | 16.3 % | 6,245 | 7 |
| C 2–5 km tiles (seen tiles only) | 285 | 0.11 | 26 % | 11.2 % | 290 | 8 |
| **Total** | | | | | **6,999** (1.1 % of the 610,000 headroom) | **27** (12.3 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 14.8 km of main road and 0 km of main line within 10 km; land use unmapped 96.2 %, water 2.1 %, civic 0.6 %, industrial 0.5 %, scrub 0.5 %.

Far landmarks: tower (tower, 2.0 km); tower (tower, 2.0 km); tower (tower, 2.0 km); chimney (chimney, 2.2 km).

## Gaps in OSM

- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 26 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 3 % of buildings.
- 87.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only anadyr-boreal`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/anadyr-boreal.json](osm/anadyr-boreal.json), [ring B massing](osm/anadyr-boreal.massing.json.gz).
