# 112 · Whitehorse Depot

Canada · region `subarctic-wild` · tier halt · style `alpine-halt` · platform right in game · travel bearing 102.5° (route-bearing (no main rail line within 450 m))

OSM station: [Whitehorse Depot (way/289834529)](https://www.openstreetmap.org/way/289834529) at 60.720163, -135.050004; nearest-train-station, 18 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/60.720163/-135.050004)

![2 km OSM map of Whitehorse Depot](maps/whitehorse-depot.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 0 m along): about 27 m along the track × 32 m deep, footprint 358 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 3 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 5 buildings, median 8 m (yes); right: 15 buildings, median 8 m (yes).
- **Road pattern**: 8.3 km of road per km² (town streets); main roads near the station: Front Street, Fourth Avenue, Lambert Street, Main Street, Second Avenue.
- **Landmarks**: The Old Fire Hall (building:yes, 44 m); The Old Fire Hall (building:yes, 49 m); Erik Nielsen Whitehorse International Airport (building:yes, 1568 m); Erik Nielsen Whitehorse International Airport (building:yes, 1577 m).
- **Water**: Long Lake, Yukon River.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 189 tiles); the far skyline rises above the near one in 37 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks The Guild Hall (319°, 6.9 km), Grey Mountain (120°, 9.1 km); highest terrain silhouette 6.73° at bearing 280°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,470 (217) |
| Building cover | 3.9 % |
| Height or levels tagged | 7.6 % (median 2 levels, median 6.4 m, max 19.2 m) |
| Height spread | 0-6 m: 33, 6-12 m: 63, 12-20 m: 15, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (4.6 % tagged) | gabled 52.9 %, flat 42.6 %, hipped 2.9 %, skillion 1.5 % |
| Building types | yes 78.7 %, house 14.2 %, commercial 2.1 %, apartments 1.3 %, roof 0.5 %, garage 0.5 %, school 0.5 %, retail 0.4 % |
| Materials / colours | wood (4), plaster (1), concrete (1), mixed (1), yellow (1), green (1), red (1), white (1), brown (1) |
| Roads | 104.6 km, 8.3 km/km² (main roads 1.59 km/km²) |
| Rail | disused 2.94 km, tram:yard 0.07 km |
| Land use | forest 40.5 %, unmapped 23 %, residential 11.1 %, water 8 %, park 6.6 %, commercial 3.7 %, industrial 2.6 % |
| Platforms / canopies / landmarks | 3 / 1 / 82 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 217 | 0.11 | 21.2 % | 17.5 % | 3,520 | 12 |
| B 0.5–2 km massing | 1,253 | 0.38 | 5.2 % | 1.5 % | 14,981 | 13 |
| C 2–5 km tiles (seen tiles only) | 2,984 | 0.69 | 0.2 % | 0 % | 0 | 8 |
| **Total** | | | | | **18,501** (3 % of the 610,000 headroom) | **33** (15 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 27.8 km of main road and 0 km of main line within 10 km; land use forest 67.1 %, unmapped 22.5 %, water 3.4 %, residential 2.7 %, industrial 2 %.

Far landmarks: Yukon Arts Centre (worship:?, 4.1 km); tower (tower, 2.3 km); tower (tower, 3.9 km); tower (tower, 3.9 km); tower (tower, 3.9 km); tower (tower, 4.0 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 8 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 5 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only whitehorse-depot`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-01T20:58:13Z). Terrain: AWS Terrain Tiles. Data: [osm/whitehorse-depot.json](osm/whitehorse-depot.json), [ring B massing](osm/whitehorse-depot.massing.json.gz).
