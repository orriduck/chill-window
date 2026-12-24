# 179 · Inverness

Scotland, UK · region `britain` · tier regional · style `victorian-iron` · platform right in game · travel bearing 244.8° (osm main-line axis within 450 m)

OSM station: [Inverness (node/21301584)](https://www.openstreetmap.org/node/21301584) at 57.480233, -4.222714; name-match, 164 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/57.480233/-4.222714)

![2 km OSM map of Inverness](maps/inverness.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 59 m along): about 131 m along the track × 89 m deep, footprint 6,143 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 8 platform features within 800 m (6 tagged covered or sheltered), 4 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 5 buildings, median 8 m (yes); right: 14 buildings, median 8 m (yes, container).
- **Road pattern**: 16.9 km of road per km² (town streets); main roads near the station: Shore Street Roundabout, Longman Road, Crown Circus, Young Street, Academy Street.
- **Landmarks**: 79th Queens Own Cameron Highlanders - Sudan and Egypt Memorial (memorial, 137 m); Inverness Library (building:public, 146 m); Inverness Library (building:public, 156 m); Eastgate Shopping Centre (building:commercial, 163 m).
- **Water**: River Ness, Caledonian Canal, Clachnaharry Works Lock.
- **Far ring (2–5 km)**: 2.5 % of its buildings are seen from the track (46 of 525 tiles); the far skyline rises above the near one in 58 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Culloden House (78°, 5.3 km), Coul Point, Crannog (formerly Carn Dubh) (288°, 5.4 km), Coul Point crannog (288°, 6.2 km), Culloden Battlefield (92°, 7.4 km); highest terrain silhouette 3.16° at bearing 238°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 11,347 (514) |
| Building cover | 13 % |
| Height or levels tagged | 2.2 % (median 2 levels, median 6.4 m, max 56 m) |
| Height spread | 0-6 m: 124, 6-12 m: 127, 12-20 m: 0, 20-40 m: 0, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (1.2 % tagged) | gabled 75.5 %, hipped 20.1 %, half-hipped 1.4 %, flat 1.4 %, quadruple_saltbox 0.7 %, rounded 0.7 % |
| Building types | residential 43.5 %, yes 41 %, house 11 %, apartments 0.9 %, industrial 0.4 %, retail 0.4 %, garage 0.4 %, commercial 0.3 % |
| Materials / colours | stone (5), sandstone (2), grey (36), white (4), blue (1) |
| Roads | 212.5 km, 16.9 km/km² (main roads 3.13 km/km²) |
| Rail | rail 9.98 km, rail:yard 9.68 km, rail:siding 0.39 km, rail:crossover 0.3 km, disused:siding 0.25 km |
| Land use | residential 35 %, unmapped 17.7 %, park 8.7 %, commercial 8.2 %, industrial 6.7 %, forest 6.5 %, scrub 5 % |
| Platforms / canopies / landmarks | 8 / 4 / 330 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 514 | 0.23 | 8.4 % | 14.6 % | 10,254 | 12 |
| B 0.5–2 km massing | 10,833 | 1.41 | 1.9 % | 1.5 % | 123,459 | 15 |
| C 2–5 km tiles (seen tiles only) | 19,353 | 2.01 | 2.2 % | 2.5 % | 1,490 | 8 |
| **Total** | | | | | **135,203** (22.2 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0 m along the track (no surface track at -2000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 102.1 km of main road and 52.4 km of main line within 10 km; land use unmapped 55.4 %, forest 32 %, farmland 8 %, water 1.4 %, scrub 1.1 %.

Far landmarks: Kessock Bridge (bridge, 2.0 km); Vue (worship:?, 2.5 km); North Kessock Hotel (hotel, 2.8 km); Craig Phadrig (peak, 2.8 km); building:residential (building:residential, 3.1 km); Drumossie Hotel (hotel, 4.5 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only inverness`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/inverness.json](osm/inverness.json), [ring B massing](osm/inverness.massing.json.gz).
