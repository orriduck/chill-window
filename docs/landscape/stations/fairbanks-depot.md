# 105 · Fairbanks Depot

USA · region `subarctic-wild` · tier regional · style `alpine-halt` · platform left in game · travel bearing 78° (osm main-line axis within 450 m)

OSM station: [Fairbanks (node/427621290)](https://www.openstreetmap.org/node/427621290) at 64.851145, -147.740328; name-match, 1568 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/64.851145/-147.740328)

![2 km OSM map of Fairbanks Depot](maps/fairbanks-depot.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -25 m along): about 68 m along the track × 26 m deep, footprint 1,372 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 18 km of road per km² (town streets); main roads near the station: Phillips Field Road, Danby Street, 1st Avenue, Johansen Expressway, Wembley Avenue.
- **Landmarks**: Immaculate Conception Parish (worship:christian, 1091 m); Immaculate Conception Parish (worship:christian, 1103 m); UAF Community and Technical College (building:university, 1270 m); UAF Community and Technical College (building:university, 1301 m).
- **Water**: Chena River, Noyes Slough, Wander Lake.
- **Far ring (2–5 km)**: 18.6 % of its buildings are seen from the track (275 of 568 tiles); the far skyline rises above the near one in 69 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Fairbanks International Airport (238°, 7.1 km); highest terrain silhouette 2.45° at bearing 68°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,700 (76) |
| Building cover | 8.4 % |
| Height or levels tagged | 2.8 % (median 2 levels, median 6.4 m, max 28.9 m) |
| Height spread | 0-6 m: 12, 6-12 m: 86, 12-20 m: 4, 20-40 m: 3, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 91.7 %, semidetached_house 1.4 %, roof 1.3 %, detached 1 %, industrial 0.9 %, apartments 0.8 %, hotel 0.7 %, retail 0.4 % |
| Materials / colours | – |
| Roads | 226.4 km, 18 km/km² (main roads 4.25 km/km²) |
| Rail | rail:yard 18.13 km, rail 9.13 km, rail:spur 8.26 km, rail:siding 1.32 km, disused:spur 0.82 km |
| Land use | unmapped 47.6 %, residential 15.7 %, park 10.6 %, parking 4.8 %, commercial 4.5 %, forest 4.1 %, water 4 % |
| Platforms / canopies / landmarks | 1 / 1 / 102 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 76 | 0.06 | 0 % | 82.9 % | 2,212 | 12 |
| B 0.5–2 km massing | 3,624 | 1.00 | 2.9 % | 15.2 % | 45,867 | 16 |
| C 2–5 km tiles (seen tiles only) | 8,102 | 2.07 | 0.7 % | 18.6 % | 9,500 | 8 |
| **Total** | | | | | **57,579** (9.4 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 136.7 km of main road and 42.6 km of main line within 10 km; land use unmapped 24.3 %, civic 23.9 %, forest 18.8 %, residential 11.6 %, water 8.8 %.

Far landmarks: Rainey-Skarland Cabin (building:cabin, 4.4 km); Creamer's Field Migratory Waterfowl Refuge (attraction, 2.1 km); Fairbanks Memorial Hospital (worship:?, 2.1 km); Big Dipper Ice Arena (building:yes, 2.4 km); Sacred Heart Cathedral (worship:christian, 2.5 km); Amazon Delivery Station WFB1 (building:warehouse, 3.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 47.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only fairbanks-depot`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/fairbanks-depot.json](osm/fairbanks-depot.json), [ring B massing](osm/fairbanks-depot.massing.json.gz).
