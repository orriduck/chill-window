# 118 · Jasper

Canada · region `canadian-rockies` · tier regional · style `alpine-halt` · platform right in game · travel bearing 199.4° (osm main-line axis within 450 m)

OSM station: [Jasper (node/7003072502)](https://www.openstreetmap.org/node/7003072502) at 52.876182, -118.079625; name-match, 688 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/52.876182/-118.079625)

![2 km OSM map of Jasper](maps/jasper.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 0 m along): about 82 m along the track × 29 m deep, footprint 1,301 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 1 buildings, median 8 m (yes); right: 16 buildings, median 8 m (yes, retail).
- **Road pattern**: 5.1 km of road per km² (sparse, rural); main roads near the station: Pyramid Lake Road, Connaught Drive, Bonhomme Street, Miette Avenue, Hazel Avenue.
- **Landmarks**: Jasper CNR Station (train_station, 1 m); Jasper CNR Station (train_station, 18 m); Chaba Theatre (building:yes, 49 m); Chaba Theatre (building:yes, 65 m).
- **Water**: Miette River, Twin Lakes, Trefoil Lakes.
- **Far ring (2–5 km)**: 50.3 % of its buildings are seen from the track (26 of 44 tiles); the far skyline rises above the near one in 27 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Pyramid Lake Island Picnic Shelter (347°, 5.5 km), The Whistlers (213°, 6.5 km), pipeline (258°, 7.1 km), Signal Mountain (104°, 7.8 km); highest terrain silhouette 9.39° at bearing 214°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,091 (186) |
| Building cover | 2 % |
| Height or levels tagged | 4.6 % (median 1 levels, median 4.8 m, max 9.6 m) |
| Height spread | 0-6 m: 26, 6-12 m: 24, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.1 % tagged) | hipped 100 % |
| Building types | yes 51.2 %, detached 18.9 %, cabin 6 %, house 3.7 %, static_caravan 3.5 %, semidetached_house 3.2 %, apartments 2.7 %, garage 2.4 % |
| Materials / colours | – |
| Roads | 63.7 km, 5.1 km/km² (main roads 1.65 km/km²) |
| Rail | rail:yard 19.15 km, rail 8.37 km, rail:siding 0.92 km, rail:spur 0.65 km, rail:crossover 0.27 km |
| Land use | unmapped 42.8 %, forest 27 %, water 10.4 %, park 4.4 %, residential 3.7 %, construction 2.7 %, farmland 2.6 % |
| Platforms / canopies / landmarks | 1 / 2 / 76 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 186 | 0.07 | 9.7 % | 33.3 % | 3,660 | 12 |
| B 0.5–2 km massing | 905 | 0.18 | 3.5 % | 26.9 % | 11,102 | 10 |
| C 2–5 km tiles (seen tiles only) | 153 | 0.03 | 7.8 % | 50.3 % | 680 | 8 |
| **Total** | | | | | **15,442** (2.5 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, 0 m along the track (no surface track at -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 32.9 km of main road and 43.1 km of main line within 10 km; land use unmapped 43.1 %, forest 40 %, bare 4.8 %, park 4.8 %, scrub 3.9 %.

Far landmarks: pipeline (pipeline, 2.7 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 5 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 42.8 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only jasper`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/jasper.json](osm/jasper.json), [ring B massing](osm/jasper.massing.json.gz).
