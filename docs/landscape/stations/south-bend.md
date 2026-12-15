# 151 · South Bend

USA · region `great-lakes` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 114.3° (osm main-line axis within 450 m)

OSM station: [South Bend (node/7022584324)](https://www.openstreetmap.org/node/7022584324) at 41.678255, -86.287422; name-match, 289 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.678255/-86.287422)

![2 km OSM map of South Bend](maps/south-bend.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -3 m along): about 31 m along the track × 16 m deep, footprint 400 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 3 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 2 buildings, median 8 m (yes); right: 3 buildings, median 8 m (yes).
- **Road pattern**: 22.9 km of road per km² (dense urban grid); main roads near the station: South Kaley Street, North Olive Street, North Meade Street, North Kaley Street, Orange Street.
- **Landmarks**: South Bend (building:train_station, 4 m); South Bend (building:train_station, 17 m); H.B. Fuller (building:industrial, 781 m); H.B. Fuller (building:industrial, 793 m).
- **Water**: LaSalle Pond.
- **Far ring (2–5 km)**: 5.6 % of its buildings are seen from the track (190 of 642 tiles); the far skyline rises above the near one in 27 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Hesburgh Library (59°, 5.2 km), Compton Family Ice Arena (70°, 5.1 km), AMC South Bend 16 (152°, 5.7 km), Potawatomi Zoo (99°, 5.8 km); highest terrain silhouette 0.53° at bearing 148°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 8,915 (245) |
| Building cover | 11.5 % |
| Height or levels tagged | 0.2 % (median 2 levels, median 6.4 m, max 9.6 m) |
| Height spread | 0-6 m: 0, 6-12 m: 15, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 87.3 %, house 10.6 %, garage 0.9 %, industrial 0.4 %, church 0.1 %, apartments 0.1 %, roof 0.1 %, school 0.1 % |
| Materials / colours | – |
| Roads | 287.2 km, 22.9 km/km² (main roads 3.77 km/km²) |
| Rail | rail 15.95 km, rail:spur 8.85 km, rail:siding 2.4 km, rail:yard 1.52 km, disused:spur 0.2 km |
| Land use | residential 40.2 %, unmapped 22.2 %, industrial 10.5 %, park 7 %, forest 6.1 %, parking 6 %, civic 3.4 % |
| Platforms / canopies / landmarks | 3 / 1 / 73 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 245 | 0.07 | 0 % | 52.7 % | 3,029 | 12 |
| B 0.5–2 km massing | 8,670 | 1.41 | 0.2 % | 7.1 % | 92,991 | 16 |
| C 2–5 km tiles (seen tiles only) | 16,446 | 4.19 | 0.7 % | 5.6 % | 6,290 | 8 |
| **Total** | | | | | **102,310** (16.8 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 2000 m along the track (no surface track at 1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 191.1 km of main road and 94 km of main line within 10 km; land use residential 27 %, forest 21.8 %, farmland 18.6 %, unmapped 10.8 %, park 7.1 %.

Far landmarks: building:yes (building:yes, 3.0 km); Tower Building (building:commercial, 2.9 km); The LaSalle Apartments (building:apartments, 3.0 km); I & M Building (building:office, 2.8 km); Central High Apartments (building:residential, 2.7 km); Knights of Columbus-Indiana Club (building, 2.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only south-bend`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/south-bend.json](osm/south-bend.json), [ring B massing](osm/south-bend.massing.json.gz).
