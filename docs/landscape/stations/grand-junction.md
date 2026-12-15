# 140 · Grand Junction

USA · region `great-basin-rockies` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 134.9° (osm main-line axis within 450 m)

OSM station: [Grand Junction (node/7027252250)](https://www.openstreetmap.org/node/7027252250) at 39.06459, -108.570594; name-match, 513 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.06459/-108.570594)

![2 km OSM map of Grand Junction](maps/grand-junction.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 0 m along): about 63 m along the track × 26 m deep, footprint 934 m², 1 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 7 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 9 buildings, median 8 m (commercial, yes); right: 1 buildings, median 6.4 m (train_station).
- **Road pattern**: 19.2 km of road per km² (dense urban grid); main roads near the station: North 4th Street, South 3rd Street, Rood Avenue, South 1st Street, South 5th Street.
- **Landmarks**: Grand Junction (building:train_station, 6 m); Grand Junction (building:train_station, 18 m); Pufferbelly Station (building, 54 m); Pufferbelly Station (building, 65 m).
- **Water**: The Redlands Power Canal, West Lake, Orchard Mesa Canal Number 1.
- **Far ring (2–5 km)**: 6.6 % of its buildings are seen from the track (255 of 841 tiles); the far skyline rises above the near one in 75 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Cross Orchards Historic Site (69°, 8.0 km), tower (32°, 7.5 km), tower (32°, 7.5 km), Orchard Mesa (125°, 5.9 km); highest terrain silhouette 3.02° at bearing 204°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,196 (219) |
| Building cover | 9.3 % |
| Height or levels tagged | 35.7 % (median 1 levels, median 3.2 m, max 32 m) |
| Height spread | 0-6 m: 1208, 6-12 m: 274, 12-20 m: 13, 20-40 m: 1, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (22.5 % tagged) | gabled 46.7 %, flat 21.5 %, hipped 14.5 %, pyramidal 6 %, half-hipped 5.4 %, gambrel 1.4 % |
| Building types | house 56.1 %, yes 14 %, commercial 8.2 %, retail 4.2 %, residential 4 %, apartments 3.1 %, garage 1.6 %, shed 1.6 % |
| Materials / colours | wood (19), brick (17), metal (3), plaster (2), red (14), white (13), yellow (9), grey (5), #67afff (4) |
| Roads | 241.3 km, 19.2 km/km² (main roads 5.16 km/km²) |
| Rail | rail:yard 13.77 km, rail:siding 7.08 km, rail 6.49 km, rail:spur 5.97 km, rail:crossover 0.21 km |
| Land use | unmapped 72.8 %, water 5.6 %, scrub 5.4 %, park 3.4 %, parking 3.3 %, farmland 2.4 %, commercial 2.1 % |
| Platforms / canopies / landmarks | 2 / 7 / 70 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 219 | 0.08 | 32 % | 41.6 % | 5,306 | 12 |
| B 0.5–2 km massing | 3,977 | 1.08 | 35.9 % | 20.8 % | 52,958 | 16 |
| C 2–5 km tiles (seen tiles only) | 17,451 | 4.80 | 6.9 % | 6.6 % | 8,520 | 8 |
| **Total** | | | | | **66,784** (10.9 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0 m along the track (no surface track at 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 175.8 km of main road and 40.6 km of main line within 10 km; land use unmapped 80.3 %, water 6.7 %, park 4.4 %, farmland 4.3 %, scrub 1.5 %.

Far landmarks: Grand Junction Jackalopes (building:yes, 2.2 km); Mesa Mall (building:retail, 4.1 km); Nexstar Broadcasting of Grand Junction (worship:?, 2.6 km); Picture Show (worship:?, 3.7 km); Grand Junction Colorado Temple (worship:christian, 4.4 km); Regal Cinemas 14 (worship:?, 4.7 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- 72.8 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only grand-junction`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/grand-junction.json](osm/grand-junction.json), [ring B massing](osm/grand-junction.massing.json.gz).
