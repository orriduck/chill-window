# 182 · York

UK · region `britain` · tier regional · style `victorian-iron` · platform right in game · travel bearing 195.6° (osm main-line axis within 450 m)

OSM station: [York (node/5758644802)](https://www.openstreetmap.org/node/5758644802) at 53.957704, -1.09373; name-match, 353 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/53.957704/-1.09373)

![2 km OSM map of York](maps/york.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -51 m along): about 263 m along the track × 119 m deep, footprint 19,322 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 16 platform features within 800 m (14 tagged covered or sheltered), 7 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 34 buildings, median 8 m (yes, commercial); right: 9 buildings, median 8 m (commercial, train_station).
- **Road pattern**: 20 km of road per km² (dense urban grid); main roads near the station: Station Road, Leeman Road, Station Rise, Blossom Street, Nunnery Lane.
- **Landmarks**: York (building:train_station, 57 m); York (building:train_station, 105 m); The Milner (hotel, 162 m); The Milner (hotel, 171 m).
- **Water**: River Foss, Wormald's Cut, Clifton Short Reach.
- **Far ring (2–5 km)**: 0.4 % of its buildings are seen from the track (29 of 704 tiles); the far skyline rises above the near one in 3 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Saint Giles (213°, 5.7 km), Control Tower (113°, 9.0 km), Strensall Community Library (22°, 9.9 km), monument (26°, 5.0 km); highest terrain silhouette 0.64° at bearing 278°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 10,397 (346) |
| Building cover | 19.1 % |
| Height or levels tagged | 38.2 % (median 2 levels, median 6.4 m, max 55 m) |
| Height spread | 0-6 m: 363, 6-12 m: 3526, 12-20 m: 76, 20-40 m: 5, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (7.3 % tagged) | gabled 84.5 %, hipped 6.7 %, flat 5.2 %, skillion 1.4 %, pyramidal 0.8 %, pitched 0.5 % |
| Building types | house 40.6 %, yes 20 %, terrace 10.9 %, residential 8.6 %, apartments 4.1 %, garage 3.7 %, retail 2 %, garages 1.8 % |
| Materials / colours | brick (543), steel (10), stone (3), cement_block (2), plaster (2), #964 (111), #954 (43), #643 (43), #975867 (30), #91695B (29) |
| Roads | 251.9 km, 20 km/km² (main roads 2.91 km/km²) |
| Rail | rail 24.18 km, rail:yard 19.02 km, rail:siding 4.17 km, disused:yard 3.88 km, construction 1.64 km |
| Land use | residential 36.5 %, park 20.5 %, unmapped 15.8 %, commercial 5.7 %, civic 3.5 %, water 2.9 %, railway 2.8 % |
| Platforms / canopies / landmarks | 16 / 7 / 817 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 346 | 0.21 | 18.5 % | 30.3 % | 7,807 | 12 |
| B 0.5–2 km massing | 10,051 | 2.20 | 38.9 % | 6 % | 146,011 | 16 |
| C 2–5 km tiles (seen tiles only) | 35,021 | 4.58 | 40.4 % | 0.4 % | 1,140 | 8 |
| **Total** | | | | | **154,958** (25.4 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 132.9 km of main road and 118.9 km of main line within 10 km; land use farmland 60.8 %, unmapped 19.7 %, forest 4.9 %, water 4.8 %, residential 4.2 %.

Far landmarks: Central Hall (building:university, 2.9 km); HYMS (Hull York Medical School) (building:university, 2.9 km); Joseph Rowntree Theatre (worship:?, 2.2 km); Spring Lane Building (building:university, 3.0 km); Middlethorpe Hall (building:hotel, 3.0 km); St Aelred's (worship:christian, 2.4 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 7 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only york`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/york.json](osm/york.json), [ring B massing](osm/york.massing.json.gz).
