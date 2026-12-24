# 166 · Brunswick

USA · region `maritimes` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 81.1° (real track under the game platform (-290 to 60 m along)

OSM station: [Brunswick (node/6997722785)](https://www.openstreetmap.org/node/6997722785) at 43.911418, -69.965536; name-match, 27 m from the route-table point. The stop sits on the nearest open-air track, 21.1 m to the left (way/1205589362). Views: [OSM](https://www.openstreetmap.org/#map=16/43.911606/-69.9655676)

![2 km OSM map of Brunswick](maps/brunswick.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -6 m along): about 91 m along the track × 33 m deep, footprint 2,387 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 4 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 10 buildings, median 8 m (yes, apartments); right: 13 buildings, median 8 m (yes, government).
- **Road pattern**: 11.9 km of road per km² (town streets); main roads near the station: Federal Street, Union Street, Pleasant Street, Maine Street, Sills Drive.
- **Landmarks**: Brunswick Station (building:train_station, 24 m); Brunswick Station (building:train_station, 31 m); Joshua L. Chamberlain Museum (museum, 184 m); Joshua L. Chamberlain Museum (museum, 187 m).
- **Water**: Coffin Pond, Baxter Pond, Coffin's Ice Pond.
- **Far ring (2–5 km)**: 17.5 % of its buildings are seen from the track (100 of 212 tiles); the far skyline rises above the near one in 15 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Cathance Water Tower (32°, 5.3 km), Oak Hill (261°, 5.7 km), Brimstone Hill (240°, 7.6 km), Bald Rock (275°, 7.9 km); highest terrain silhouette 1.48° at bearing 322°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,591 (272) |
| Building cover | 3.6 % |
| Height or levels tagged | 13.5 % (median 2 levels, median 6.4 m, max 44.8 m) |
| Height spread | 0-6 m: 2, 6-12 m: 209, 12-20 m: 1, 20-40 m: 1, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 40.2 %, house 31.2 %, garage 13.8 %, apartments 5 %, college 2.9 %, residential 1.9 %, dormitory 1.4 %, house;detached 0.6 % |
| Materials / colours | brick;masonry (1), brick (1), #ebebeb (5), #f08a25 (1) |
| Roads | 150 km, 11.9 km/km² (main roads 2.44 km/km²) |
| Rail | rail 8.66 km, rail:yard 2.16 km, disused 1.89 km, rail:crossover 0.06 km |
| Land use | unmapped 54.8 %, residential 12.5 %, forest 10.1 %, water 8.6 %, park 7.1 %, parking 1.9 %, civic 1.7 % |
| Platforms / canopies / landmarks | 1 / 4 / 79 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 272 | 0.10 | 2.2 % | 51.5 % | 8,926 | 12 |
| B 0.5–2 km massing | 1,319 | 0.36 | 15.8 % | 42.5 % | 19,547 | 15 |
| C 2–5 km tiles (seen tiles only) | 1,235 | 0.65 | 2.3 % | 17.5 % | 2,600 | 8 |
| **Total** | | | | | **31,073** (5.1 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 92.8 km of main road and 34.7 km of main line within 10 km; land use unmapped 66.1 %, water 18.5 %, forest 9 %, park 5.2 %, residential 0.3 %.

Far landmarks: Topsham Fairgrounds Grandstand (building:grandstand, 2.0 km); Mount Ararat (peak, 3.2 km); Crystal Spring Farm (farm, 3.5 km); Regal Brunswick 10 (worship:?, 4.3 km); tower (tower, 2.1 km); tower (tower, 2.3 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 13 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 54.8 % of the circle has no land-use polygon.

## References

See the [Brunswick area card](../areas/freeport-brunswick.md) for visual references, track position, boarding length and crossing clearance.

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-23T21:21:27Z). Terrain: AWS Terrain Tiles. Data: [osm/brunswick.json](osm/brunswick.json), [ring B massing](osm/brunswick.massing.json.gz).
