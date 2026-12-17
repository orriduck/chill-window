# 181 · Newcastle

UK · region `britain` · tier regional · style `victorian-iron` · platform left in game · travel bearing 63.2° (osm main-line axis within 450 m)

OSM station: [Newcastle (node/195885858)](https://www.openstreetmap.org/node/195885858) at 54.968336, -1.616046; name-match, 313 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/54.968336/-1.616046)

![2 km OSM map of Newcastle](maps/newcastle.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -58 m along): about 285 m along the track × 147 m deep, footprint 25,266 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 18 platform features within 800 m (12 tagged covered or sheltered), 20 roof or canopy outlines within 600 m (roof shapes: domed, round). In game the platform is on the left.
- **First row (within 150 m)**: left: 7 buildings, median 8 m (yes, roof); right: 8 buildings, median 8 m (yes, roof).
- **Road pattern**: 25.1 km of road per km² (dense urban grid); main roads near the station: Market Street, St. Nicholas Square, Westmorland Road, Westgate Road, Swan House Roundabout.
- **Landmarks**: Royal Station Hotel (hotel, 99 m); Royal Station Hotel (hotel, 101 m); Hampton by Hilton Newcastle (hotel, 133 m); The County Hotel (hotel, 142 m).
- **Water**: Ouseburn, Exhibition Park Boating Lake, River Tyne.
- **Far ring (2–5 km)**: 2.1 % of its buildings are seen from the track (75 of 1001 tiles); the far skyline rises above the near one in 51 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 7 buildings of 40 m and taller are seen from the track; landmarks Burnside College (64°, 6.9 km), Bowes Incline Hotel (156°, 7.5 km), Gibside Stables (234°, 8.4 km), Cobalt Treatment Centre (45°, 9.4 km); highest terrain silhouette 2.5° at bearing 292°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,592 (379) |
| Building cover | 19.6 % |
| Height or levels tagged | 5.8 % (median 3 levels, median 11.2 m, max 83.2 m) |
| Height spread | 0-6 m: 25, 6-12 m: 172, 12-20 m: 125, 20-40 m: 40, 40-80 m: 21, 80+ m: 1 |
| Roof shapes (1.2 % tagged) | gabled 66.7 %, flat 22.2 %, many 2.5 %, hipped 2.5 %, round 1.2 %, cone 1.2 % |
| Building types | house 31.6 %, yes 30.3 %, residential 21.9 %, terrace 3 %, commercial 2.5 %, apartments 2.2 %, university 1.3 %, office 1 % |
| Materials / colours | brick (73), stone (12), metal (3), concrete (2), Brown (1), grey (1) |
| Roads | 316 km, 25.1 km/km² (main roads 6.89 km/km²) |
| Rail | rail 24.58 km, light_rail 14.95 km, disused:siding 3.17 km, rail:yard 2.76 km, rail:crossover 0.94 km |
| Land use | residential 27.2 %, unmapped 26.4 %, park 11.1 %, commercial 8.2 %, water 6.8 %, civic 5.3 %, construction 4.7 % |
| Platforms / canopies / landmarks | 18 / 20 / 713 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 379 | 0.31 | 12.9 % | 23 % | 8,185 | 12 |
| B 0.5–2 km massing | 6,213 | 2.19 | 5.4 % | 4.4 % | 86,406 | 16 |
| C 2–5 km tiles (seen tiles only) | 57,420 | 8.84 | 2.2 % | 2.1 % | 2,930 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 7 | 0.00 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **97,521** (16 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 391.9 km of main road and 129.7 km of main line within 10 km; land use residential 24.2 %, farmland 24 %, unmapped 18 %, park 10.2 %, forest 8.9 %.

Far landmarks: Partnership House (building:yes, 4.7 km); Wills Building (building:apartments, 4.6 km); St Nicholas (worship:christian, 4.3 km); building:yes (building:yes, 2.0 km); St Silas (worship:christian, 2.1 km); St Chad's (worship:christian, 2.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 6 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only newcastle`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/newcastle.json](osm/newcastle.json), [ring B massing](osm/newcastle.massing.json.gz).
