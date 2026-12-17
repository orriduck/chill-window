# 152 · Toledo

USA · region `great-lakes` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 111.2° (osm main-line axis within 450 m)

OSM station: [Toledo (node/7024286685)](https://www.openstreetmap.org/node/7024286685) at 41.638169, -83.541682; name-match, 247 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.638169/-83.541682)

![2 km OSM map of Toledo](maps/toledo.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 64 m along): about 362 m along the track × 125 m deep, footprint 6,518 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 8 platform features within 800 m (7 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 2 buildings, median 6.4 m (yes, garage); right: 0 buildings, median – m (none).
- **Road pattern**: 19.6 km of road per km² (dense urban grid); main roads near the station: Anthony Wayne Bridge, South Avenue, Broadway, Newton Street, South Summit Street.
- **Landmarks**: Amtrak Toledo Station (building:train_station, 65 m); Amtrak Toledo Station (building:train_station, 147 m); Owens Corning Fiberglass World Headquarters (building:commercial, 1061 m); King Warehouse Number 1 (building:yes, 1085 m).
- **Water**: Maumee River, Swan Creek.
- **Far ring (2–5 km)**: 1.7 % of its buildings are seen from the track (63 of 930 tiles); the far skyline rises above the near one in 21 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 1 buildings of 40 m and taller are seen from the track; landmarks Toledo Technology Academy of Engineering (320°, 6.4 km), Rossford Elementary School (194°, 8.3 km), John F. Savage Arena (293°, 6.2 km), University of Toledo Medical Center (252°, 6.5 km); highest terrain silhouette 1.64° at bearing 240°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,766 (176) |
| Building cover | 11.8 % |
| Height or levels tagged | 1.5 % (median 2 levels, median 6.4 m, max 112.2 m) |
| Height spread | 0-6 m: 18, 6-12 m: 46, 12-20 m: 13, 20-40 m: 6, 40-80 m: 1, 80+ m: 3 |
| Roof shapes (0.5 % tagged) | flat 44.4 %, gabled 40.7 %, skillion 7.4 %, hipped 7.4 % |
| Building types | yes 96.5 %, commercial 1.4 %, house 0.6 %, roof 0.4 %, church 0.2 %, apartments 0.2 %, school 0.1 %, public 0.1 % |
| Materials / colours | brick (36), glass (4), metal (3), concrete (2), stone (2), tan (22), orange (16), brown (12), white (8), red (7) |
| Roads | 246.7 km, 19.6 km/km² (main roads 5.24 km/km²) |
| Rail | rail:spur 15.07 km, rail 11.99 km, rail:yard 2.69 km, rail:siding 2.52 km, disused:spur 1.19 km |
| Land use | residential 36.2 %, unmapped 23.5 %, water 14.7 %, commercial 10.2 %, park 4.3 %, parking 4.3 %, industrial 3.2 % |
| Platforms / canopies / landmarks | 8 / 1 / 115 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 176 | 0.09 | 0.6 % | 68.8 % | 2,337 | 12 |
| B 0.5–2 km massing | 5,590 | 1.41 | 1.5 % | 8.2 % | 62,908 | 16 |
| C 2–5 km tiles (seen tiles only) | 41,162 | 6.79 | 0.8 % | 1.7 % | 2,410 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 1 | 0.00 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **67,655** (11.1 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 262.8 km of main road and 223.9 km of main line within 10 km; land use residential 30.3 %, unmapped 26.3 %, industrial 11.6 %, farmland 10.4 %, water 5.6 %.

Far landmarks: Toledo Museum of Art Glass Pavillon (museum, 2.7 km); National Museum of the Great Lakes (museum, 3.0 km); Toledo Blade Building (building:commercial, 2.0 km); Toledo School For the Arts (worship:?, 2.1 km); United States Courthouse (worship:?, 2.2 km); Eastwood Theater 8 (worship:?, 2.2 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only toledo`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/toledo.json](osm/toledo.json), [ring B massing](osm/toledo.massing.json.gz).
