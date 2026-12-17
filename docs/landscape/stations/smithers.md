# 116 · Smithers

Canada · region `subarctic-wild` · tier halt · style `alpine-halt` · platform right in game · travel bearing 131.4° (route-bearing (no main rail line within 450 m))

OSM station: [Smithers (node/1183954291)](https://www.openstreetmap.org/node/1183954291) at 54.777748, -127.175955; name-match, 457 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/54.777748/-127.175955)

![2 km OSM map of Smithers](maps/smithers.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -10 m along): about 38 m along the track × 22 m deep, footprint 561 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 7 buildings, median 8 m (yes); right: 0 buildings, median – m (none).
- **Road pattern**: 7.2 km of road per km² (sparse, rural); main roads near the station: Railway Avenue, Alfred Avenue, King Street, Queen Street, Main Street.
- **Landmarks**: The Moose Smithers (building:commercial, 379 m); The Moose Smithers (building:commercial, 382 m).
- **Water**: Bulkley River.
- **Far ring (2–5 km)**: 5 % of its buildings are seen from the track (3 of 22 tiles); the far skyline rises above the near one in 4 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 15.4° at bearing 238°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,379 (231) |
| Building cover | 2.8 % |
| Height or levels tagged | 0.3 % (median 2 levels, median 6.4 m, max 9.6 m) |
| Height spread | 0-6 m: 2, 6-12 m: 2, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 98.1 %, commercial 0.6 %, church 0.2 %, apartments 0.2 %, public 0.2 %, school 0.2 %, industrial 0.1 %, train_station 0.1 % |
| Materials / colours | – |
| Roads | 90.1 km, 7.2 km/km² (main roads 1.6 km/km²) |
| Rail | rail:yard 23.15 km, rail 4 km, rail:siding 3.32 km, rail:crossover 0.08 km |
| Land use | park 32 %, forest 25.5 %, unmapped 19.1 %, residential 15.2 %, commercial 3.1 %, water 2 %, civic 1.4 % |
| Platforms / canopies / landmarks | 1 / 0 / 38 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 231 | 0.05 | 1.3 % | 32.9 % | 2,562 | 12 |
| B 0.5–2 km massing | 1,148 | 0.29 | 0.1 % | 38.7 % | 14,048 | 10 |
| C 2–5 km tiles (seen tiles only) | 60 | 0.03 | 13.3 % | 5 % | 30 | 8 |
| **Total** | | | | | **16,640** (2.7 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, 0 m along the track (no surface track at -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 24.4 km of main road and 22.5 km of main line within 10 km; land use forest 67.5 %, unmapped 22.6 %, water 4.8 %, park 4.4 %, scrub 0.4 %.

Far landmarks: chimney (chimney, 3.1 km); chimney (chimney, 3.2 km); tower (tower, 3.8 km); tower (tower, 3.8 km); tower (tower, 3.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only smithers`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/smithers.json](osm/smithers.json), [ring B massing](osm/smithers.massing.json.gz).
