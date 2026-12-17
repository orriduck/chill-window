# 131 · San Francisco Bay (SFO)

USA · region `california-sierra` · tier hub · style `na-brick-hub` · platform left in game · travel bearing 167.5° (osm main-line axis within 450 m)

OSM station: [Emeryville (node/5752404109)](https://www.openstreetmap.org/node/5752404109) at 37.840452, -122.291822; nearest-train-station, 168 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/37.840452/-122.291822)

![2 km OSM map of San Francisco Bay (SFO)](maps/san-francisco-bay.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 0 m along): about 42 m along the track × 34 m deep, footprint 1,204 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (1 tagged covered or sheltered), 11 roof or canopy outlines within 600 m (roof shapes: flat). In game the platform is on the left.
- **First row (within 150 m)**: left: 4 buildings, median 25.6 m (office, yes); right: 2 buildings, median 6.4 m (roof, yes).
- **Road pattern**: 19.5 km of road per km² (dense urban grid); main roads near the station: Eastshore Freeway, Powell Street, Christie Avenue, Shellmound Way, Nimitz Freeway.
- **Landmarks**: Pacific Park Plaza (building:yes, 407 m); Pacific Park Plaza (building:yes, 429 m); Ojo Del Sol (building:house, 1843 m); Ojo Del Sol (building:house, 1847 m).
- **Water**: North Lagoon, Central Lagoon, South Lagoon.
- **Far ring (2–5 km)**: 0.4 % of its buildings are seen from the track (77 of 743 tiles); the far skyline rises above the near one in 62 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 6 of 13 buildings of 40 m and taller are seen from the track; landmarks René C. Davidson Courthouse (151°, 5.2 km), Point of Infinity (244°, 7.5 km), Alameda Theatre (153°, 9.4 km), Building 2 (250°, 7.1 km); highest terrain silhouette 4.26° at bearing 46°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 9,701 (199) |
| Building cover | 19.8 % |
| Height or levels tagged | 2.2 % (median 2 levels, median 6.4 m, max 95 m) |
| Height spread | 0-6 m: 62, 6-12 m: 98, 12-20 m: 35, 20-40 m: 12, 40-80 m: 6, 80+ m: 1 |
| Roof shapes (0.1 % tagged) | hipped 55.6 %, flat 33.3 %, gabled 11.1 % |
| Building types | yes 93.8 %, house 1 %, detached 1 %, apartments 0.8 %, industrial 0.6 %, commercial 0.5 %, retail 0.4 %, shed 0.3 % |
| Materials / colours | brick (3), cement_block (1), glass (1), metal (1), #fbd914 (2), #0058ab (1), white and grey (1), #bdb7d4 (1) |
| Roads | 244.9 km, 19.5 km/km² (main roads 6.27 km/km²) |
| Rail | rail 8.02 km, rail:siding 5.57 km, rail:yard 4.98 km, subway 2.25 km, disused 1.22 km |
| Land use | unmapped 35.1 %, residential 22.9 %, park 21 %, scrub 5.2 %, parking 4.8 %, commercial 3.8 %, industrial 3.3 % |
| Platforms / canopies / landmarks | 2 / 11 / 70 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 199 | 0.25 | 11.1 % | 18.1 % | 4,732 | 12 |
| B 0.5–2 km massing | 9,502 | 2.24 | 2 % | 1.4 % | 109,657 | 14 |
| C 2–5 km tiles (seen tiles only) | 51,993 | 10.69 | 5.3 % | 0.4 % | 2,360 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 13 | 0.03 | 100 % | 46.2 % | 60 | 1 |
| **Total** | | | | | **116,809** (19.1 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 228 km of main road and 49.9 km of main line within 10 km; land use unmapped 62.2 %, residential 11.2 %, forest 8.1 %, park 8 %, water 2.8 %.

Far landmarks: Ordway Building (building:yes, 4.2 km); Ronald V. Dellums Federal Building (building:public, 4.2 km); Lake Merritt Plaza Building (building:yes, 4.3 km); 1800 Harrison Building (building:yes, 4.5 km); Clorox Building (building:yes, 4.4 km); Elihu M. Harris State Office Building (building:yes, 4.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only san-francisco-bay`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/san-francisco-bay.json](osm/san-francisco-bay.json), [ring B massing](osm/san-francisco-bay.massing.json.gz).
