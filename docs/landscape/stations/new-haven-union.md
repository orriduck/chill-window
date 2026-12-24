# 161 · New Haven Union

USA · region `us-northeast` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 35.2° (platform track from −290 to +60 m)

OSM station: [New Haven Union Station (node/6097540133)](https://www.openstreetmap.org/node/6097540133) at 41.297523, -72.926621; name-match, 394 m from the route-table point. The stop sits on the nearest open-air track, 35.1 m to the right (way/40896388). Views: [OSM](https://www.openstreetmap.org/#map=16/41.2973517/-72.9262686)

![2 km OSM map of New Haven Union](maps/new-haven-union.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -2 m along): about 93 m along the track × 28 m deep, footprint 2,525 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 4 platform features within 800 m (4 tagged covered or sheltered), 3 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 5 buildings, median 8 m (yes, parking); right: 2 buildings, median 8 m (yes).
- **Road pattern**: 19.5 km of road per km² (dense urban grid); main roads near the station: Columbus Avenue, South Orange Street, West Water Street, Oak Street Connector, South Frontage Road.
- **Landmarks**: New Haven Union Station (surveillance, 40 m); New Haven Union Station (surveillance, 67 m); Trowbridge Square Historic District (district, 433 m); Trowbridge Square Historic District (district, 476 m).
- **Water**: West River, Quinnipiac River, Mill River.
- **Far ring (2–5 km)**: 2.2 % of its buildings are seen from the track (110 of 881 tiles); the far skyline rises above the near one in 41 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Five Mile Point Light (161°, 5.7 km), Southwest Ledge Light (170°, 7.1 km), Old Stone Church (115°, 5.0 km), Hagaman Memorial Library (115°, 5.2 km); highest terrain silhouette 1.53° at bearing 26°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,124 (185) |
| Building cover | 14.7 % |
| Height or levels tagged | 1.6 % (median 3 levels, median 12.8 m, max 116 m) |
| Height spread | 0-6 m: 6, 6-12 m: 33, 12-20 m: 19, 20-40 m: 12, 40-80 m: 9, 80+ m: 4 |
| Roof shapes (0.2 % tagged) | gabled 55.6 %, flat 44.4 % |
| Building types | yes 91.8 %, university 3.2 %, storage_tank 1.5 %, apartments 1 %, church 0.5 %, retail 0.4 %, school 0.3 %, roof 0.2 % |
| Materials / colours | – |
| Roads | 245.3 km, 19.5 km/km² (main roads 6.86 km/km²) |
| Rail | rail:yard 28.14 km, rail 22.66 km, rail:spur 2.47 km, rail:crossover 2.45 km, disused 0.08 km |
| Land use | unmapped 41.8 %, water 22.1 %, residential 7.2 %, parking 6.7 %, civic 6 %, industrial 4.6 %, cemetery 3.6 % |
| Platforms / canopies / landmarks | 4 / 3 / 229 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 185 | 0.11 | 2.7 % | 33.5 % | 3,692 | 12 |
| B 0.5–2 km massing | 4,939 | 1.73 | 1.6 % | 5.9 % | 64,885 | 15 |
| C 2–5 km tiles (seen tiles only) | 36,122 | 6.39 | 1 % | 2.2 % | 4,330 | 8 |
| **Total** | | | | | **72,907** (12 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 221.5 km of main road and 114.1 km of main line within 10 km; land use unmapped 48.6 %, water 25.9 %, park 7.9 %, forest 7.4 %, scrub 2.3 %.

Far landmarks: Soldiers' and Sailors' Monument (monument, 3.8 km); Kline Tower (building:university, 2.2 km); Yale School of Management, Edward P. Evans Hall (building:university, 2.0 km); Saint Bernadette School (building:church, 4.1 km); Horchow Hall (building:university, 2.0 km); Pauli Murray College (building:university, 2.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 41.8 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only new-haven-union`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-23T21:21:27Z). Terrain: AWS Terrain Tiles. Data: [osm/new-haven-union.json](osm/new-haven-union.json), [ring B massing](osm/new-haven-union.massing.json.gz).
