# 167 · Moncton

Canada · region `maritimes` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 44° (osm main-line axis within 450 m)

OSM station: [Moncton (node/12817798169)](https://www.openstreetmap.org/node/12817798169) at 46.083339, -64.786075; name-match, 876 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/46.083339/-64.786075)

![2 km OSM map of Moncton](maps/moncton.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 1 m along): about 95 m along the track × 23 m deep, footprint 1,603 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 13.8 km of road per km² (town streets); main roads near the station: Boulevard Vaughan Harvey Boulevard, Rue Main Street, Rue Foundry Street, Rue Albert Street, Rue Highfield Street.
- **Landmarks**: Avenir Centre (building:yes, 244 m); Avenir Centre (building:yes, 270 m); Dominion Public Building (building:yes, 363 m); Dominion Public Building (building:yes, 396 m).
- **Water**: Jones Lake, Petitcodiac River / Rivière Petitcodiac.
- **Far ring (2–5 km)**: 2.7 % of its buildings are seen from the track (75 of 694 tiles); the far skyline rises above the near one in 39 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Centre Arthur J LeBlanc (104°, 5.5 km); highest terrain silhouette 0.89° at bearing 160°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,005 (152) |
| Building cover | 9.4 % |
| Height or levels tagged | 4.1 % (median 2 levels, median 6.4 m, max 127 m) |
| Height spread | 0-6 m: 38, 6-12 m: 119, 12-20 m: 33, 20-40 m: 10, 40-80 m: 5, 80+ m: 2 |
| Roof shapes (0.5 % tagged) | flat 52 %, gabled 28 %, hipped 8 %, many 4 %, quadruple_saltbox 4 %, skillion 4 % |
| Building types | yes 89.8 %, house 5 %, residential 1.3 %, detached 1 %, apartments 0.7 %, retail 0.3 %, commercial 0.3 %, industrial 0.2 % |
| Materials / colours | brick (18), concrete (9), metal (3), stone (2), white (3), #ad3e00 (1) |
| Roads | 173.6 km, 13.8 km/km² (main roads 3.31 km/km²) |
| Rail | rail 4.13 km, rail:siding 0.7 km, disused:siding 0.51 km, rail:spur 0 km |
| Land use | unmapped 38.8 %, residential 25.6 %, scrub 10.5 %, water 10 %, park 5.6 %, parking 4.5 %, commercial 1.3 % |
| Platforms / canopies / landmarks | 2 / 1 / 87 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 152 | 0.11 | 13.2 % | 57.9 % | 3,161 | 12 |
| B 0.5–2 km massing | 4,853 | 1.08 | 3.9 % | 9.6 % | 58,772 | 15 |
| C 2–5 km tiles (seen tiles only) | 19,401 | 4.33 | 2.6 % | 2.7 % | 2,840 | 8 |
| **Total** | | | | | **64,773** (10.6 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000 m along the track (no surface track at -2000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 167.4 km of main road and 29.4 km of main line within 10 km; land use forest 47 %, unmapped 28.5 %, residential 8.9 %, water 4.9 %, industrial 3.3 %.

Far landmarks: Moncton Hospital (building:hospital, 2.8 km); Moncton Coliseum (building:yes, 3.6 km); Bernice MacNaughton High School (building:school, 3.4 km); École L'Odyssée (building:school, 3.9 km); École Le Mascaret (building:school, 4.0 km); Moncton Sports Dome (building:commercial, 2.5 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 4 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only moncton`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/moncton.json](osm/moncton.json), [ring B massing](osm/moncton.massing.json.gz).
