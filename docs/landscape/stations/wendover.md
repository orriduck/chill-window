# 137 · Wendover

USA · region `great-basin-rockies` · tier halt · style `alpine-halt` · platform left in game · travel bearing 91° (route-bearing (no main rail line within 450 m))

OSM station: not found at 40.74, -114.04; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.74/-114.04)

![2 km OSM map of Wendover](maps/wendover.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 3 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 2 buildings, median 8 m (yes); right: 0 buildings, median – m (none).
- **Road pattern**: 7 km of road per km² (sparse, rural); main roads near the station: 100 East, Aria Boulevard, Wendover Boulevard, Dwight D. Eisenhower Highway.
- **Landmarks**: Wendover Nugget Hotel Casino (hotel_and_casino_and_resort, 676 m); Wendover Nugget Hotel Casino (hotel_and_casino_and_resort, 684 m).
- **Far ring (2–5 km)**: 4.2 % of its buildings are seen from the track (16 of 67 tiles); the far skyline rises above the near one in 22 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Leppy Peak (330°, 5.4 km), Volcano Peak (41°, 8.1 km); highest terrain silhouette 13.77° at bearing 64°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 588 (81) |
| Building cover | 1.7 % |
| Height or levels tagged | 9.9 % (median 1 levels, median 3.2 m, max 6.4 m) |
| Height spread | 0-6 m: 47, 6-12 m: 11, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 69.2 %, static_caravan 8.7 %, house 7.3 %, apartments 3.4 %, retail 1.7 %, roof 1.4 %, hangar 1.4 %, shed 1.2 % |
| Materials / colours | – |
| Roads | 88.4 km, 7 km/km² (main roads 1.82 km/km²) |
| Rail | rail 4.13 km, rail:yard 2.24 km, rail:siding 2.05 km, rail:spur 0.76 km |
| Land use | unmapped 66.2 %, park 24.8 %, residential 3.5 %, commercial 2.4 %, parking 1.6 %, industrial 0.9 %, civic 0.5 % |
| Platforms / canopies / landmarks | 0 / 3 / 43 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 81 | 0.04 | 4.9 % | 58 % | 1,298 | 12 |
| B 0.5–2 km massing | 507 | 0.18 | 10.7 % | 58.4 % | 6,351 | 10 |
| C 2–5 km tiles (seen tiles only) | 881 | 0.23 | 4.2 % | 4.2 % | 350 | 8 |
| **Total** | | | | | **7,999** (1.3 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 1000, 0 m along the track (no surface track at -2000, -1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 61.1 km of main road and 27.9 km of main line within 10 km; land use unmapped 82.4 %, park 17.2 %, industrial 0.2 %, water 0.2 %, residential 0.1 %.

Far landmarks: Wendover Peak (peak, 2.2 km); The Red Garter Hotel and Casino (hotel, 2.3 km); Wendover Will (monument, 2.8 km); tower (tower, 2.2 km); tower (tower, 2.3 km); Bears Claw (peak, 2.3 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 10 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 66.2 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only wendover`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/wendover.json](osm/wendover.json), [ring B massing](osm/wendover.massing.json.gz).
