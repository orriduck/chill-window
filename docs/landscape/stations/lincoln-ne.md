# 146 · Lincoln

USA · region `great-plains` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 5° (osm main-line axis within 450 m)

OSM station: [Lincoln (node/1539006518)](https://www.openstreetmap.org/node/1539006518) at 40.81589, -96.713918; name-match, 564 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.81589/-96.713918)

![2 km OSM map of Lincoln](maps/lincoln-ne.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 0 m along): about 30 m along the track × 15 m deep, footprint 306 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 36 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 1 buildings, median 5 m (roof); right: 7 buildings, median 8 m (parking, roof).
- **Road pattern**: 20.2 km of road per km² (dense urban grid); main roads near the station: N Street, North 10th Street, South 9th Street, North 9th Street, O Street.
- **Landmarks**: Lincoln (building:train_station, 1 m); Lincoln (building:train_station, 8 m); Pinnacle Bank Arena (building:yes, 250 m); Pinnacle Bank Arena (building:yes, 284 m).
- **Water**: Antelope Creek, Salt Creek, Oak Lake.
- **Far ring (2–5 km)**: 3.9 % of its buildings are seen from the track (155 of 865 tiles); the far skyline rises above the near one in 50 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Cathedral of the Risen Christ (137°, 5.3 km), Lincoln Southeast High School (133°, 5.4 km), William Jennings Bryan (113°, 5.7 km), Bryan College of Health Sciences (111°, 5.7 km); highest terrain silhouette 0.53° at bearing 98°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,385 (139) |
| Building cover | 13.9 % |
| Height or levels tagged | 1.8 % (median 3 levels, median 9.6 m, max 78.3 m) |
| Height spread | 0-6 m: 20, 6-12 m: 29, 12-20 m: 18, 20-40 m: 7, 40-80 m: 4, 80+ m: 0 |
| Roof shapes (0.9 % tagged) | flat 80 %, hipped 15 %, gabled 2.5 %, round 2.5 % |
| Building types | yes 46.5 %, house 22.1 %, garage 9 %, apartments 5.2 %, detached 2.9 %, semidetached_house 2.8 %, commercial 1.9 %, roof 1.8 % |
| Materials / colours | brick (1) |
| Roads | 253.5 km, 20.2 km/km² (main roads 5.03 km/km²) |
| Rail | rail:yard 29.53 km, rail 22.76 km, rail:spur 4.03 km, disused:spur 1.95 km, rail:siding 1.88 km |
| Land use | unmapped 26.1 %, residential 14.5 %, park 12.3 %, commercial 10.4 %, railway 9 %, industrial 8.2 %, civic 7.2 % |
| Platforms / canopies / landmarks | 1 / 36 / 135 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 139 | 0.18 | 2.9 % | 27.3 % | 2,314 | 12 |
| B 0.5–2 km massing | 4,246 | 1.56 | 1.7 % | 10.5 % | 52,501 | 16 |
| C 2–5 km tiles (seen tiles only) | 35,161 | 6.48 | 0.6 % | 3.9 % | 5,830 | 8 |
| **Total** | | | | | **60,645** (9.9 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0 m along the track (no surface track at 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 244.5 km of main road and 106.6 km of main line within 10 km; land use residential 29.3 %, farmland 19.6 %, unmapped 15.5 %, park 13.7 %, industrial 6.4 %.

Far landmarks: Nebraska Public Media (building:yes, 3.9 km); International Quilt Study Center and Museum (museum, 3.7 km); KLKN Channel 8 Television Station (worship:?, 4.1 km); Nimrod Ross House (building:house, 3.1 km); Sunken Gardens (attraction, 3.0 km); Lincoln Chidren's Zoo (zoo, 3.4 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only lincoln-ne`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/lincoln-ne.json](osm/lincoln-ne.json), [ring B massing](osm/lincoln-ne.massing.json.gz).
