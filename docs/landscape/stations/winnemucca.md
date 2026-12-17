# 135 · Winnemucca

USA · region `great-basin-rockies` · tier regional · style `alpine-halt` · platform left in game · travel bearing 29.4° (osm main-line axis within 450 m)

OSM station: [Winnemucca (node/1539006525)](https://www.openstreetmap.org/node/1539006525) at 40.968849, -117.732334; name-match, 656 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.968849/-117.732334)

![2 km OSM map of Winnemucca](maps/winnemucca.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -1 m along): about 22 m along the track × 8 m deep, footprint 126 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (1 tagged covered or sheltered), 14 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 38 buildings, median 8 m (yes, shed); right: 0 buildings, median – m (none).
- **Road pattern**: 17 km of road per km² (town streets); main roads near the station: West 4th Street, Melarkey Street, Mizpah Street, South Bridge Street, East 4th Street.
- **Landmarks**: Martin Hotel (building:yes, 194 m); Martin Hotel (building:yes, 199 m); Humboldt County Courthouse (building:yes, 334 m); Humboldt County Courthouse (building:yes, 364 m).
- **Water**: Humboldt River.
- **Far ring (2–5 km)**: 39.6 % of its buildings are seen from the track (81 of 171 tiles); the far skyline rises above the near one in 35 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Union Series Mine (297°, 5.0 km), Arigo Series Mine (295°, 5.0 km), Winnemucca Mountain (324°, 5.3 km), KHYX (324°, 5.4 km); highest terrain silhouette 7.29° at bearing 312°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,679 (583) |
| Building cover | 6.9 % |
| Height or levels tagged | 0.2 % (median 2 levels, median 6.4 m, max 9.6 m) |
| Height spread | 0-6 m: 1, 6-12 m: 7, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | house 55.4 %, yes 25.4 %, garage 9.3 %, apartments 2.4 %, shed 1.6 %, roof 1.6 %, commercial 0.8 %, warehouse 0.8 % |
| Materials / colours | – |
| Roads | 214.1 km, 17 km/km² (main roads 3.44 km/km²) |
| Rail | rail:siding 7.41 km, rail 7.02 km, rail:yard 3.07 km, rail:spur 0.92 km, disused:siding 0.62 km |
| Land use | unmapped 33.8 %, residential 27.4 %, park 7.7 %, commercial 7.4 %, scrub 5.9 %, industrial 5.3 %, parking 3.5 % |
| Platforms / canopies / landmarks | 2 / 14 / 107 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 583 | 0.10 | 0.9 % | 23.5 % | 10,715 | 12 |
| B 0.5–2 km massing | 3,096 | 0.76 | 0.1 % | 27.1 % | 40,908 | 16 |
| C 2–5 km tiles (seen tiles only) | 1,243 | 0.44 | 0.2 % | 39.6 % | 2,480 | 8 |
| **Total** | | | | | **54,103** (8.9 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 64.3 km of main road and 41.3 km of main line within 10 km; land use unmapped 77.7 %, park 6.4 %, scrub 5 %, residential 4.6 %, farmland 2.7 %.

Far landmarks: water_tower (water_tower, 2.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only winnemucca`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/winnemucca.json](osm/winnemucca.json), [ring B massing](osm/winnemucca.massing.json.gz).
