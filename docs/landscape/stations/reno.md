# 134 · Reno

USA · region `california-sierra` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 78.7° (osm main-line axis within 450 m)

OSM station: [Reno (node/5752404107)](https://www.openstreetmap.org/node/5752404107) at 39.528675, -119.811798; name-match, 213 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.528675/-119.811798)

![2 km OSM map of Reno](maps/reno.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -12 m along): about 88 m along the track × 14 m deep, footprint 966 m², 1 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 29 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 9 buildings, median 8 m (yes, roof); right: 6 buildings, median 16 m (yes, commercial).
- **Road pattern**: 28.4 km of road per km² (dense urban grid); main roads near the station: Lake Street, West 2nd Street, West Street, East 1st Street, Kuenzli Street.
- **Landmarks**: National Bowling Stadium (building:yes, 88 m); National Bowling Stadium (building:yes, 152 m); Whitney Peak Hotel (hotel, 184 m); Club Cal Neva (building:commercial, 203 m).
- **Water**: Truckee River, Peavine Pond, Highland Pond.
- **Far ring (2–5 km)**: 6.6 % of its buildings are seen from the track (262 of 1003 tiles); the far skyline rises above the near one in 53 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 1 buildings of 40 m and taller are seen from the track; landmarks Reno Mizpah Mine (336°, 5.0 km), Reno-Sparks Convention Center (160°, 5.1 km), Recall Mine (326°, 5.8 km), Meadowood Mall (158°, 6.6 km); highest terrain silhouette 4.48° at bearing 306°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 9,534 (194) |
| Building cover | 19.1 % |
| Height or levels tagged | 1.4 % (median 3 levels, median 9.6 m, max 84 m) |
| Height spread | 0-6 m: 22, 6-12 m: 46, 12-20 m: 26, 20-40 m: 18, 40-80 m: 15, 80+ m: 2 |
| Roof shapes (0 % tagged) | hipped 100 % |
| Building types | house 42.1 %, semidetached_house 10.4 %, yes 8.4 %, garage 7.8 %, shed 6.6 %, apartments 6.6 %, terrace 5 %, commercial 2.4 % |
| Materials / colours | – |
| Roads | 356.9 km, 28.4 km/km² (main roads 6.94 km/km²) |
| Rail | rail 10.88 km, rail:spur 0.5 km, rail:crossover 0.2 km |
| Land use | residential 32.2 %, unmapped 28.9 %, commercial 8.5 %, parking 6.8 %, civic 6.8 %, industrial 5.1 %, park 5.1 % |
| Platforms / canopies / landmarks | 1 / 29 / 240 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 194 | 0.28 | 18.6 % | 35.6 % | 4,429 | 12 |
| B 0.5–2 km massing | 9,340 | 2.12 | 1 % | 4.9 % | 121,567 | 16 |
| C 2–5 km tiles (seen tiles only) | 35,444 | 9.12 | 0.9 % | 6.6 % | 10,110 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 1 | 0.00 | 100 % | 100 % | 10 | 1 |
| **Total** | | | | | **136,116** (22.3 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 242.2 km of main road and 62.3 km of main line within 10 km; land use park 35 %, unmapped 24.5 %, residential 21.7 %, industrial 5 %, water 3.1 %.

Far landmarks: Fleischmann Planetarium (worship:?, 2.0 km); California Building (worship:?, 2.1 km); Wilbur D. May Museum (museum, 2.2 km); Grand Sierra Resort (worship:?, 2.8 km); Century Parklane 16 (worship:?, 3.1 km); Rail City Casino (worship:?, 3.4 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only reno`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/reno.json](osm/reno.json), [ring B massing](osm/reno.massing.json.gz).
