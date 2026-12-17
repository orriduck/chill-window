# 119 · Kamloops

Canada · region `canadian-rockies` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 280.2° (osm main-line axis within 450 m)

OSM station: [Kamloops (node/3895683669)](https://www.openstreetmap.org/node/3895683669) at 50.678844, -120.325398; name-match, 349 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/50.678844/-120.325398)

![2 km OSM map of Kamloops](maps/kamloops.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 299 m along): about 40 m along the track × 21 m deep, footprint 449 m², 10.10600000 m high, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 6 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 9 buildings, median 8 m (yes, house); right: 5 buildings, median 7.4 m (service, warehouse).
- **Road pattern**: 15 km of road per km² (town streets); main roads near the station: 6th Avenue, Victoria Street, Seymour Street, Lorne Street, Lansdowne Street.
- **Landmarks**: British Columbia Lottery Corporation (building:commercial, 1120 m); British Columbia Lottery Corporation (building:commercial, 1128 m).
- **Water**: North Thompson River, South Thompson River, Thompson River.
- **Far ring (2–5 km)**: 17.6 % of its buildings are seen from the track (247 of 527 tiles); the far skyline rises above the near one in 91 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Trans Mountain Pipeline (318°, 7.1 km), chimney (274°, 5.9 km), Dufferin Hill (258°, 5.2 km), Aberdeen Hill (235°, 5.5 km); highest terrain silhouette 11.95° at bearing 28°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,617 (177) |
| Building cover | 8.5 % |
| Height or levels tagged | 61.9 % (median 4 levels, median 4.5 m, max 76.8 m) |
| Height spread | 0-6 m: 2073, 6-12 m: 713, 12-20 m: 54, 20-40 m: 17, 40-80 m: 2, 80+ m: 0 |
| Roof shapes (0 % tagged) | flat 100 % |
| Building types | house 40.8 %, yes 35.4 %, garage 9.1 %, commercial 5.3 %, residential 2.9 %, apartments 2.8 %, service 1 %, shed 0.4 % |
| Materials / colours | wood (1) |
| Roads | 188.1 km, 15 km/km² (main roads 3.44 km/km²) |
| Rail | rail:yard 12.29 km, rail 11.46 km, rail:spur 2.52 km, rail:siding 1.06 km |
| Land use | unmapped 33.9 %, residential 23.9 %, park 13.7 %, water 9.5 %, industrial 4.9 %, commercial 4.5 %, parking 2.2 % |
| Platforms / canopies / landmarks | 1 / 6 / 85 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 177 | 0.09 | 72.9 % | 45.8 % | 4,167 | 12 |
| B 0.5–2 km massing | 4,440 | 0.99 | 61.5 % | 37.7 % | 53,934 | 16 |
| C 2–5 km tiles (seen tiles only) | 11,197 | 2.96 | 24.4 % | 17.6 % | 8,750 | 8 |
| **Total** | | | | | **66,851** (11 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 82.1 km of main road and 74.2 km of main line within 10 km; land use unmapped 50.8 %, forest 19.9 %, park 14.3 %, water 6.7 %, residential 4.2 %.

Far landmarks: Moccasin Square Garden Community Centre (worship:?, 2.1 km); Mount Paul (peak, 2.3 km); tower (tower, 3.1 km); tower (tower, 3.3 km); Mount Peter (peak, 3.6 km); tower (tower, 4.2 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only kamloops`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/kamloops.json](osm/kamloops.json), [ring B massing](osm/kamloops.massing.json.gz).
