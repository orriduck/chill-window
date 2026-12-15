# 141 · Glenwood Springs

USA · region `great-basin-rockies` · tier regional · style `alpine-halt` · platform left in game · travel bearing 77.3° (osm main-line axis within 450 m)

OSM station: [Glenwood Springs (node/366394460)](https://www.openstreetmap.org/node/366394460) at 39.548022, -107.323166; name-match, 349 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.548022/-107.323166)

![2 km OSM map of Glenwood Springs](maps/glenwood-springs.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -3 m along): about 64 m along the track × 20 m deep, footprint 971 m², 2 levels, roof gabled, roof colour #e07070.
- **Platforms and canopies**: 2 platform features within 800 m (2 tagged covered or sheltered), 9 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 1 buildings, median 5 m (roof); right: 38 buildings, median 8 m (yes, retail).
- **Road pattern**: 7.5 km of road per km² (sparse, rural); main roads near the station: Grand Avenue, North River Street, East 6th Street, Pitkin Avenue, West 6th Street.
- **Landmarks**: Hotel Colorado (hotel, 272 m); Hotel Colorado (hotel, 316 m); Glenwood Caverns Adventure Park (theme_park, 1334 m); Glenwood Caverns Adventure Park (theme_park, 1367 m).
- **Water**: Colorado River, Roaring Fork River.
- **Far ring (2–5 km)**: 1.1 % of its buildings are seen from the track (8 of 185 tiles); the far skyline rises above the near one in 44 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Storm King Mountain (305°, 8.1 km), Shoshone Power Plant (73°, 8.6 km), Lookout Mountain (97°, 5.7 km); highest terrain silhouette 17.91° at bearing 106°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,564 (395) |
| Building cover | 3.6 % |
| Height or levels tagged | 0.8 % (median 2 levels, median 8 m, max 16 m) |
| Height spread | 0-6 m: 5, 6-12 m: 5, 12-20 m: 2, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.3 % tagged) | gabled 80 %, hipped 20 % |
| Building types | yes 91.6 %, house 2.5 %, roof 2.2 %, retail 1.5 %, office 0.4 %, commercial 0.3 %, school 0.3 %, hotel 0.3 % |
| Materials / colours | – |
| Roads | 93.9 km, 7.5 km/km² (main roads 2.11 km/km²) |
| Rail | rail 4.52 km, rail:yard 4.32 km, rail:siding 4.17 km, disused 1.79 km, rail:spur 0.68 km |
| Land use | unmapped 69.8 %, scrub 9.8 %, residential 7.4 %, water 4.1 %, commercial 2.4 %, parking 1.9 %, park 1.4 % |
| Platforms / canopies / landmarks | 2 / 9 / 55 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 395 | 0.11 | 1.5 % | 27.3 % | 5,116 | 12 |
| B 0.5–2 km massing | 1,169 | 0.35 | 0.5 % | 8.1 % | 14,588 | 12 |
| C 2–5 km tiles (seen tiles only) | 2,060 | 0.60 | 0.3 % | 1.1 % | 250 | 8 |
| **Total** | | | | | **19,954** (3.3 % of the 610,000 headroom) | **32** (14.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 64.8 km of main road and 23.3 km of main line within 10 km; land use unmapped 90.6 %, water 5.4 %, forest 1.5 %, farmland 1.4 %, park 0.4 %.

Far landmarks: Sumers Lodge (building:yes, 3.9 km); tower (tower, 2.2 km); tower (tower, 2.2 km); tower (tower, 2.3 km); KMTS-FM (Glenwood Springs) (tower, 2.3 km).

## Gaps in OSM

- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 69.8 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only glenwood-springs`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/glenwood-springs.json](osm/glenwood-springs.json), [ring B massing](osm/glenwood-springs.massing.json.gz).
