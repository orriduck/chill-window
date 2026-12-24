# 162 · Providence

USA · region `us-northeast` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 44° (stop track under the platform (-290 to 60 m along)

OSM station: [Providence (node/3280065972)](https://www.openstreetmap.org/node/3280065972) at 41.829229, -71.413248; name-match, 282 m from the route-table point. The stop sits on the covered Amtrak platform track, 2.8 m to the left (way/94667142). Views: [OSM](https://www.openstreetmap.org/#map=16/41.8292462/-71.4132725)

![2 km OSM map of Providence](maps/providence.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -11 m along): about 63 m along the track × 50 m deep, footprint 2,716 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 4 platform features within 800 m (2 tagged covered or sheltered), 3 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 6 buildings, median 8 m (yes); right: 2 buildings, median 25.6 m (office, apartments).
- **Road pattern**: 28.7 km of road per km² (dense urban grid); main roads near the station: West Exchange Street, Grand Army of the Republic Highway, Washington Place, Exchange Street, Francis Street.
- **Landmarks**: Union Station (building:train_station, 11 m); Union Station (building:train_station, 42 m); Rhode Island State Capitol Building (building:public, 192 m); Rhode Island State Capitol Building (building:public, 233 m).
- **Water**: Woonasquatucket River, Moshassuck River, Providence River.
- **Far ring (2–5 km)**: 0.1 % of its buildings are seen from the track (6 of 812 tiles); the far skyline rises above the near one in 12 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Blackstone Academy Charter School (28°, 5.0 km), Division Street (26°, 5.3 km), Collyer Monument (19°, 5.4 km), Governor William Sprague Mansion (220°, 5.6 km); highest terrain silhouette 4.55° at bearing 64°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 10,477 (264) |
| Building cover | 21.4 % |
| Height or levels tagged | 3.5 % (median 3 levels, median 12.8 m, max 130 m) |
| Height spread | 0-6 m: 21, 6-12 m: 157, 12-20 m: 125, 20-40 m: 42, 40-80 m: 13, 80+ m: 9 |
| Roof shapes (0.1 % tagged) | gabled 66.7 %, flat 16.7 %, mansard 16.7 % |
| Building types | yes 84.3 %, house 9.2 %, office 1.1 %, residential 0.7 %, university 0.7 %, industrial 0.6 %, apartments 0.5 %, dormitory 0.4 % |
| Materials / colours | brick (4), teal (1), #442c33 (1) |
| Roads | 360.9 km, 28.7 km/km² (main roads 10.12 km/km²) |
| Rail | rail 14.53 km, disused 3.12 km, rail:crossover 1.48 km, disused:spur 0.69 km, rail:siding 0.58 km |
| Land use | residential 34 %, unmapped 21.5 %, commercial 17.7 %, civic 7.8 %, park 6.9 %, parking 6.4 %, water 2.5 % |
| Platforms / canopies / landmarks | 4 / 3 / 314 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 264 | 0.20 | 13.3 % | 44.7 % | 5,774 | 12 |
| B 0.5–2 km massing | 10,213 | 2.51 | 3.3 % | 2.2 % | 123,562 | 16 |
| C 2–5 km tiles (seen tiles only) | 43,921 | 6.63 | 0.2 % | 0.1 % | 240 | 8 |
| **Total** | | | | | **129,576** (21.2 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 369.5 km of main road and 95.2 km of main line within 10 km; land use residential 31.4 %, forest 21.1 %, unmapped 21 %, water 7.8 %, park 4.9 %.

Far landmarks: Cranston Street Armory (building, 2.3 km); Rising Sun Mills (building:apartments, 2.4 km); Dyerville Mill (heritage, 4.0 km); Alumni Hall (building:college, 2.7 km); Albin Moser Boathouse (building:yes, 3.0 km); The Big Blue Bug (advertising, 2.5 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 4 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only providence`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/providence.json](osm/providence.json), [ring B massing](osm/providence.massing.json.gz).
