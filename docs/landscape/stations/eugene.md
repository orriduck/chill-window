# 125 · Eugene

USA · region `pacific-northwest` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 104.3° (osm main-line axis within 450 m)

OSM station: [Eugene (way/1136868681)](https://www.openstreetmap.org/way/1136868681) at 44.055098, -123.092774; name-match, 588 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.055098/-123.092774)

![2 km OSM map of Eugene](maps/eugene.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 86 m along): about 38 m along the track × 14 m deep, footprint 412 m², 1 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 11 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 6 buildings, median 8 m (yes, train_station); right: 12 buildings, median 8 m (yes, retail).
- **Road pattern**: 25.3 km of road per km² (dense urban grid); main roads near the station: East 7th Avenue, High Street, West 3rd Avenue, Coburg Road, Mill Street.
- **Landmarks**: Shelton-McMurphey House (house, 147 m); Shelton-McMurphey House (house, 155 m); Ya-Po-Ah Terrace (building:apartments, 215 m); Ya-Po-Ah Terrace (building:apartments, 227 m).
- **Water**: Canoe Canal, Sorrel Pond, Willamette River.
- **Far ring (2–5 km)**: 4.7 % of its buildings are seen from the track (204 of 1060 tiles); the far skyline rises above the near one in 75 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Pollard House Apartments (93°, 6.3 km), Springfield Depot (101°, 5.6 km), Kalapuya High School (285°, 8.0 km), bridge (102°, 5.3 km); highest terrain silhouette 11.46° at bearing 6°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,500 (239) |
| Building cover | 17.3 % |
| Height or levels tagged | 5.4 % (median 2 levels, median 6.4 m, max 140 m) |
| Height spread | 0-6 m: 119, 6-12 m: 172, 12-20 m: 46, 20-40 m: 13, 40-80 m: 1, 80+ m: 1 |
| Roof shapes (0.3 % tagged) | flat 59.1 %, gabled 22.7 %, hipped 9.1 %, quadruple_saltbox 4.5 %, round 4.5 % |
| Building types | house 48.9 %, yes 39.2 %, apartments 2.6 %, commercial 2.1 %, retail 1.4 %, shed 1 %, university 0.9 %, roof 0.9 % |
| Materials / colours | wood (2), glass (1), white (1) |
| Roads | 317.9 km, 25.3 km/km² (main roads 6.52 km/km²) |
| Rail | rail 4.66 km, rail:yard 1.72 km, rail:siding 0.7 km, disused:spur 0.32 km, disused 0.28 km |
| Land use | unmapped 48.6 %, park 16.4 %, residential 8.8 %, parking 7.8 %, water 5 %, civic 4.2 %, forest 3.7 % |
| Platforms / canopies / landmarks | 1 / 11 / 186 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 239 | 0.15 | 49 % | 48.5 % | 5,714 | 12 |
| B 0.5–2 km massing | 6,261 | 2.04 | 3.8 % | 7 % | 93,573 | 16 |
| C 2–5 km tiles (seen tiles only) | 36,800 | 9.69 | 1.2 % | 4.7 % | 7,910 | 8 |
| **Total** | | | | | **107,197** (17.6 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 182.4 km of main road and 48.7 km of main line within 10 km; land use unmapped 39.6 %, forest 25.5 %, park 10.6 %, residential 7.8 %, farmland 6.2 %.

Far landmarks: KOPB-AM (tower, 2.4 km); Global Scholars Hall (worship:?, 2.5 km); Deschutes Hall (building:university, 2.0 km); Willakenzie Grange Hall (heritage, 3.8 km); McArthur Court (building:sports_hall, 2.1 km); Matthew Knight Arena (building:university, 2.3 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 5 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 48.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only eugene`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/eugene.json](osm/eugene.json), [ring B massing](osm/eugene.massing.json.gz).
