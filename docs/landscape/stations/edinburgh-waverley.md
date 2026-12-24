# 181 · Edinburgh Waverley

Scotland, UK · region `britain` · tier hub · style `victorian-iron` · platform right in game · travel bearing 75° (osm main-line axis within 450 m)

OSM station: [Edinburgh Waverley (node/7149998196)](https://www.openstreetmap.org/node/7149998196) at 55.951902, -3.19042; name-match, 213 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/55.951902/-3.19042)

![2 km OSM map of Edinburgh Waverley](maps/edinburgh-waverley.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 98 m along): about 377 m along the track × 117 m deep, footprint 37,961 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 28 platform features within 800 m (28 tagged covered or sheltered), 12 roof or canopy outlines within 600 m (roof shapes: gabled). In game the platform is on the right.
- **First row (within 150 m)**: left: 12 buildings, median 7 m (retail, yes); right: 32 buildings, median 8 m (yes, apartments).
- **Road pattern**: 19.9 km of road per km² (dense urban grid); main roads near the station: Cowgate, Candlemaker Row, Grassmarket, The Mound, Princes Street.
- **Landmarks**: Fruitmarket (gallery, 85 m); Fruitmarket (gallery, 92 m); The Edinburgh Dungeon (attraction, 96 m); The Jellicoe Express -- 1917 - 2017 (memorial, 100 m).
- **Water**: Water of Leith, St Margaret's Loch, Union Canal.
- **Far ring (2–5 km)**: 0.4 % of its buildings are seen from the track (38 of 865 tiles); the far skyline rises above the near one in 12 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 3 of 9 buildings of 40 m and taller are seen from the track; landmarks Martello Court (297°, 5.0 km), Cramond Inn (294°, 7.5 km), building:house (294°, 7.5 km), building:house (294°, 7.5 km); highest terrain silhouette 7.32° at bearing 190°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 16,107 (823) |
| Building cover | 24.6 % |
| Height or levels tagged | 25.9 % (median 4 levels, median 12.8 m, max 75 m) |
| Height spread | 0-6 m: 434, 6-12 m: 1267, 12-20 m: 2352, 20-40 m: 108, 40-80 m: 13, 80+ m: 0 |
| Roof shapes (5.5 % tagged) | gabled 43.4 %, flat 17.1 %, saltbox 15.2 %, double_saltbox 12 %, hipped 4.6 %, gambrel 1.9 % |
| Building types | apartments 28.2 %, yes 22.7 %, house 22.5 %, residential 11.6 %, garage 5.6 %, detached 1.3 %, retail 0.9 %, commercial 0.8 % |
| Materials / colours | sandstone (414), stone (280), plaster (61), brick (22), iron (22), #90A0B0 (13), white (10), blue (6), #dfb39c (5), #eecfaf (5) |
| Roads | 250.3 km, 19.9 km/km² (main roads 4.38 km/km²) |
| Rail | rail 17.68 km, tram 8.36 km, disused 2.77 km, rail:crossover 0.66 km, rail:siding 0.19 km |
| Land use | unmapped 39.3 %, park 31.6 %, residential 7 %, commercial 4.4 %, forest 3.4 %, civic 3.3 %, cemetery 2.2 % |
| Platforms / canopies / landmarks | 28 / 12 / 1698 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 823 | 0.37 | 39.6 % | 12.3 % | 17,769 | 12 |
| B 0.5–2 km massing | 15,284 | 2.75 | 25.2 % | 3.5 % | 176,039 | 16 |
| C 2–5 km tiles (seen tiles only) | 79,314 | 7.91 | 14.1 % | 0.4 % | 1,450 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 9 | 0.01 | 100 % | 33.3 % | 30 | 1 |
| **Total** | | | | | **195,288** (32 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 221.7 km of main road and 138.1 km of main line within 10 km; land use unmapped 50.1 %, park 12.5 %, farmland 12.2 %, residential 6.8 %, forest 6.5 %.

Far landmarks: building:yes (building:yes, 4.6 km); Cables Wynd House (building:apartments, 2.6 km); building:office (building:office, 2.5 km); building:university (building:university, 3.2 km); Royal Hospital for Children and Young People & DCN (building:hospital, 4.7 km); building:apartments (building:apartments, 3.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 26 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 6 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only edinburgh-waverley`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/edinburgh-waverley.json](osm/edinburgh-waverley.json), [ring B massing](osm/edinburgh-waverley.massing.json.gz).
