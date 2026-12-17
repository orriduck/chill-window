# 126 · Klamath Falls

USA · region `california-sierra` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 162.9° (osm main-line axis within 450 m)

OSM station: [Klamath Falls (node/7034381066)](https://www.openstreetmap.org/node/7034381066) at 42.225479, -121.771812; name-match, 627 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.225479/-121.771812)

![2 km OSM map of Klamath Falls](maps/klamath-falls.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -8 m along): about 40 m along the track × 16 m deep, footprint 524 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 10 buildings, median 7 m (house); right: 6 buildings, median 8 m (yes).
- **Road pattern**: 13.7 km of road per km² (town streets); main roads near the station: South 12th Street, East Main Street, Esplanade Avenue, North Spring Street, South 7th Street.
- **Landmarks**: Klamath Union High School (building:school, 780 m); Klamath Union High School (building:school, 798 m); Ross Ragland Theater (building:yes, 953 m); Ross Ragland Theater (building:yes, 961 m).
- **Water**: A Canal, Link River, Lake Ewauna.
- **Far ring (2–5 km)**: 13.5 % of its buildings are seen from the track (160 of 454 tiles); the far skyline rises above the near one in 62 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Hogback Mountain (70°, 5.7 km), Plum Hills (353°, 8.3 km), Bald Hill (341°, 8.7 km), Government Hill (307°, 8.9 km); highest terrain silhouette 5.43° at bearing 6°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,489 (441) |
| Building cover | 9 % |
| Height or levels tagged | 0.1 % (median 3 levels, median 9.6 m, max 12.8 m) |
| Height spread | 0-6 m: 3, 6-12 m: 4, 12-20 m: 1, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.2 % tagged) | gabled 66.7 %, flat 25 %, hipped 8.3 % |
| Building types | house 85 %, yes 14.1 %, retail 0.2 %, commercial 0.1 %, roof 0.1 %, apartments 0.1 %, school 0.1 %, church 0.1 % |
| Materials / colours | – |
| Roads | 172.1 km, 13.7 km/km² (main roads 2.71 km/km²) |
| Rail | rail:yard 18.81 km, rail 6.51 km, rail:siding 2.22 km, rail:spur 0.89 km |
| Land use | unmapped 59.6 %, residential 18.4 %, water 9.7 %, industrial 4 %, commercial 2.8 %, park 2.6 %, civic 1.1 % |
| Platforms / canopies / landmarks | 1 / 2 / 40 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 441 | 0.14 | 0 % | 40.8 % | 8,611 | 12 |
| B 0.5–2 km massing | 5,048 | 0.99 | 0.2 % | 40.1 % | 61,667 | 16 |
| C 2–5 km tiles (seen tiles only) | 8,410 | 2.02 | 0.3 % | 13.5 % | 5,630 | 8 |
| **Total** | | | | | **75,908** (12.4 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 82.2 km of main road and 45.5 km of main line within 10 km; land use unmapped 70.5 %, forest 9.2 %, water 9.2 %, farmland 4.5 %, residential 3.7 %.

Far landmarks: Pelican Cinemas 10 (worship:?, 2.7 km); Mazama High School (building:yes, 4.3 km); KAGO-AM (tower, 2.5 km); KAGO-FM (tower, 2.6 km); KJSN-FM (tower, 3.5 km); KLAD-AM (tower, 3.5 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 59.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only klamath-falls`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/klamath-falls.json](osm/klamath-falls.json), [ring B massing](osm/klamath-falls.massing.json.gz).
