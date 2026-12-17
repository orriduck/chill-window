# 169 · Port aux Basques

Canada · region `maritimes` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 30.5° (route-bearing (no main rail line within 450 m))

OSM station: [Port aux Basques Ferry Terminal (way/215300568)](https://www.openstreetmap.org/way/215300568) at 47.581227, -59.139066; name-match, 1250 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.581227/-59.139066)

![2 km OSM map of Port aux Basques](maps/port-aux-basques.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -1 m along): about 53 m along the track × 49 m deep, footprint 1,411 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 2 buildings, median 8 m (yes); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 3.6 km of road per km² (sparse, rural); main roads near the station: Route 470, Caribou Road, Trans Canada Highway, High Street.
- **Far ring (2–5 km)**: 0.1 % of its buildings are seen from the track (1 of 53 tiles); the far skyline rises above the near one in 15 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 6.27° at bearing 258°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,421 (33) |
| Building cover | 1.6 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 91.8 %, house 6.9 %, residential 0.7 %, commercial 0.2 %, roof 0.1 %, hospital 0.1 %, service 0.1 %, garage 0.1 % |
| Materials / colours | – |
| Roads | 44.8 km, 3.6 km/km² (main roads 1.18 km/km²) |
| Rail | – |
| Land use | unmapped 91.9 %, water 3.2 %, scrub 2.8 %, residential 0.9 %, parking 0.5 %, park 0.4 %, industrial 0.2 % |
| Platforms / canopies / landmarks | 0 / 0 / 20 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 33 | 0.01 | 0 % | 72.7 % | 426 | 12 |
| B 0.5–2 km massing | 1,388 | 0.19 | 0 % | 22.4 % | 15,047 | 11 |
| C 2–5 km tiles (seen tiles only) | 823 | 0.15 | 0 % | 0.1 % | 10 | 8 |
| **Total** | | | | | **15,483** (2.5 % of the 610,000 headroom) | **31** (14.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 23.9 km of main road and 0 km of main line within 10 km; land use unmapped 82.9 %, forest 11.9 %, water 4.2 %, bare 0.6 %, scrub 0.4 %.

Far landmarks: Channel Head Lighttower (lighthouse, 2.1 km); tower (tower, 2.2 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- No platforms mapped within 800 m.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 91.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only port-aux-basques`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/port-aux-basques.json](osm/port-aux-basques.json), [ring B massing](osm/port-aux-basques.massing.json.gz).
