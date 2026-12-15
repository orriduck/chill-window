# 122 · Seattle King Street

USA · region `pacific-northwest` · tier hub · style `na-brick-hub` · platform right in game · travel bearing 181.8° (osm main-line axis within 450 m)

OSM station: [Seattle King Street (way/442511853)](https://www.openstreetmap.org/way/442511853) at 47.598547, -122.329574; name-match, 165 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.598547/-122.329574)

![2 km OSM map of Seattle King Street](maps/seattle-king-street.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 20 m along): about 61 m along the track × 42 m deep, footprint 2,038 m², 1 levels, roof shape not in OSM (take it from photos), roof colour #eeeeee brick.
- **Platforms and canopies**: 14 platform features within 800 m (13 tagged covered or sheltered), 14 roof or canopy outlines within 600 m (roof shapes: round). In game the platform is on the right.
- **First row (within 150 m)**: left: 8 buildings, median 9.6 m (transportation, apartments); right: 6 buildings, median 12.8 m (yes, retail).
- **Road pattern**: 24.3 km of road per km² (dense urban grid); main roads near the station: 7th Avenue South, 3rd Avenue South, South Jackson Street, 2nd Avenue Extension South, Western Avenue.
- **Landmarks**: King Street Station (building:train_station, 21 m); King Street Station (building:train_station, 37 m); Union Station (building:commercial, 81 m); Union Station (building:commercial, 101 m).
- **Water**: King County Ferry District Maintenance Facility, East Waterway, Reflecting Pool.
- **Far ring (2–5 km)**: 1.4 % of its buildings are seen from the track (58 of 774 tiles); the far skyline rises above the near one in 30 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 15 buildings of 40 m and taller are seen from the track; landmarks University of Washington Tower (9°, 7.0 km), Global Garden Shovel (147°, 5.0 km), Hans Rosling Center (12°, 6.3 km), Molecular Engineering and Sciences (13°, 6.4 km); highest terrain silhouette 7.24° at bearing 36°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,965 (267) |
| Building cover | 21.9 % |
| Height or levels tagged | 20.8 % (median 3 levels, median 12.8 m, max 259 m) |
| Height spread | 0-6 m: 113, 6-12 m: 381, 12-20 m: 287, 20-40 m: 167, 40-80 m: 58, 80+ m: 25 |
| Roof shapes (3.2 % tagged) | flat 68.2 %, gabled 14.6 %, skillion 7.6 %, hipped 3.8 %, round 1.3 %, half-hipped 1.3 % |
| Building types | yes 67.2 %, house 8.9 %, apartments 8.7 %, detached 2.8 %, retail 2.6 %, terrace 1.5 %, commercial 1.3 %, roof 1.3 % |
| Materials / colours | brick (80), glass (25), wood (17), concrete (10), stone (9), brown (12), #85552e (10), tan (4), white (3), #708090 (3) |
| Roads | 305.4 km, 24.3 km/km² (main roads 10.32 km/km²) |
| Rail | rail:yard 38.23 km, light_rail 15.07 km, rail 13.59 km, tram 7.94 km, rail:siding 2.5 km |
| Land use | unmapped 58.5 %, industrial 11.4 %, commercial 9.9 %, park 4.4 %, civic 4 %, residential 3.6 %, parking 3.2 % |
| Platforms / canopies / landmarks | 14 / 14 / 644 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 267 | 0.30 | 64.4 % | 40.4 % | 4,599 | 12 |
| B 0.5–2 km massing | 4,698 | 2.49 | 18.3 % | 11.1 % | 63,867 | 15 |
| C 2–5 km tiles (seen tiles only) | 38,933 | 9.05 | 4.2 % | 1.4 % | 2,200 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 15 | 0.03 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **70,666** (11.6 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 315.7 km of main road and 73.1 km of main line within 10 km; land use unmapped 46.1 %, water 20.2 %, residential 18.7 %, park 4.1 %, forest 3.4 %.

Far landmarks: KIRO-TV (Seattle) (tower, 4.3 km); Space Needle (tower, 2.9 km); KOMO-TV (Seattle) (tower, 4.2 km); Amazon.com Day 1 (building:commercial, 2.1 km); Amazon.com re:Invent (building:office, 2.1 km); McKenzie Apartments (building:apartments, 2.2 km).

## Gaps in OSM

- Station building has no roof:shape.
- Only 21 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 3 % of buildings.
- 58.5 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only seattle-king-street`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/seattle-king-street.json](osm/seattle-king-street.json), [ring B massing](osm/seattle-king-street.massing.json.gz).
