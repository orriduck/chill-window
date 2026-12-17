# 157 · Syracuse

USA · region `great-lakes` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 33.2° (osm main-line axis within 450 m)

OSM station: [Syracuse (node/6241108067)](https://www.openstreetmap.org/node/6241108067) at 43.076831, -76.1694; name-match, 356 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.076831/-76.1694)

![2 km OSM map of Syracuse](maps/syracuse.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 2 buildings, median 9 m (transportation, yes); right: 2 buildings, median 8 m (yes, roof).
- **Road pattern**: 15 km of road per km² (town streets); main roads near the station: Grant Boulevard, Harborside Drive, NBT Bank Parkway, Old Liverpool Road, Park Street.
- **Landmarks**: William F. Walsh Regional Transportation Center (building:transportation, 7 m); William F. Walsh Regional Transportation Center (building:transportation, 12 m); NBT Bank Stadium (building:yes, 393 m); NBT Bank Stadium (building:yes, 417 m).
- **Water**: Inner Harbor, By-Pass Chlorine Contact Tank, Onondaga Creek.
- **Far ring (2–5 km)**: 13.2 % of its buildings are seen from the track (359 of 932 tiles); the far skyline rises above the near one in 89 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 4 of 4 buildings of 40 m and taller are seen from the track; landmarks Westcott Theater (134°, 5.7 km), building (164°, 8.8 km), Crouse College (148°, 5.0 km), Hall of Languages (146°, 5.1 km); highest terrain silhouette 1.61° at bearing 106°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,935 (37) |
| Building cover | 10.4 % |
| Height or levels tagged | 0.4 % (median 2 levels, median 6.4 m, max 276 m) |
| Height spread | 0-6 m: 5, 6-12 m: 11, 12-20 m: 2, 20-40 m: 1, 40-80 m: 0, 80+ m: 4 |
| Roof shapes (0 % tagged) | gabled 100 % |
| Building types | yes 97.6 %, house 0.9 %, garage 0.7 %, roof 0.2 %, retail 0.2 %, apartments 0.1 %, service 0.1 %, hotel 0.1 % |
| Materials / colours | red (1) |
| Roads | 188.8 km, 15 km/km² (main roads 4.51 km/km²) |
| Rail | rail 13.51 km, rail:spur 1.33 km, disused:spur 1.27 km, rail:yard 1.26 km, rail:crossover 0.46 km |
| Land use | residential 27.7 %, water 21 %, unmapped 19.7 %, industrial 10 %, commercial 6 %, construction 3.2 %, parking 3.1 % |
| Platforms / canopies / landmarks | 1 / 1 / 36 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 37 | 0.05 | 0 % | 67.6 % | 730 | 12 |
| B 0.5–2 km massing | 5,898 | 1.25 | 0.4 % | 29.9 % | 72,714 | 14 |
| C 2–5 km tiles (seen tiles only) | 37,128 | 7.77 | 1.2 % | 13.2 % | 13,450 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 4 | 0.00 | 100 % | 100 % | 40 | 1 |
| **Total** | | | | | **86,934** (14.3 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 321.8 km of main road and 106.2 km of main line within 10 km; land use unmapped 49.9 %, residential 18.6 %, industrial 6.3 %, forest 5.5 %, park 5.4 %.

Far landmarks: Onondaga County Courthouse (worship:?, 3.8 km); The Warehouse (building:university, 3.2 km); Syracuse Savings Bank Building (building:yes, 3.2 km); Gridley Building (building:yes, 3.2 km); Courier Building (building:retail, 3.4 km); Erie Canal Museum (museum, 3.4 km).

## Gaps in OSM

- No station building found (no building=train_station or named station building within 700 m).
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only syracuse`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/syracuse.json](osm/syracuse.json), [ring B massing](osm/syracuse.massing.json.gz).
