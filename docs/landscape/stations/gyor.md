# 007 · Győr

Hungary · region `danube` · tier regional · style `swiss-gleishalle` · platform left in game · travel bearing 62.5° (osm main-line axis within 450 m)

OSM station: [Győr (node/91687004)](https://www.openstreetmap.org/node/91687004) at 47.682085, 17.634827; name-match, 429 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.682085/17.634827)

![2 km OSM map of Győr](maps/gyor.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 10 m along): about 65 m along the track × 26 m deep, footprint 1,369 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 5 platform features within 800 m (5 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 9 buildings, median 9.6 m (yes, hotel); right: 12 buildings, median 8 m (yes, retail).
- **Road pattern**: 18 km of road per km² (town streets); main roads near the station: Baross Gábor út, Tihanyi Árpád út, Újlak utca, Petőfi híd, Szent István út.
- **Landmarks**:  (building:train_station, 81 m);  (building:train_station, 109 m); Városháza (building:yes, 129 m); Városháza (building:yes, 143 m).
- **Water**: Rába, Mosoni-Duna, 3-as tó.
- **Far ring (2–5 km)**: 2.1 % of its buildings are seen from the track (57 of 483 tiles); the far skyline rises above the near one in 6 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks VÉDA kapu (282°, 6.5 km), Klatsmányi híd (46°, 7.0 km), tower (111°, 7.0 km), Világosvár (194°, 7.2 km); flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,732 (509) |
| Building cover | 17.4 % |
| Height or levels tagged | 19.6 % (median 3 levels, median 11.2 m, max 45 m) |
| Height spread | 0-6 m: 112, 6-12 m: 604, 12-20 m: 453, 20-40 m: 151, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (3.7 % tagged) | flat 54.6 %, gabled 26.1 %, hipped 8.4 %, pyramidal 2.8 %, half-hipped 2.4 %, many 1.6 % |
| Building types | yes 76.7 %, apartments 14.9 %, garages 0.9 %, retail 0.8 %, office 0.7 %, house 0.7 %, university 0.6 %, school 0.5 % |
| Materials / colours | plaster (6), glass (3), brick (1), white (5), yellow (2) |
| Roads | 226.3 km, 18 km/km² (main roads 2.9 km/km²) |
| Rail | rail:siding 23.08 km, rail 14.83 km, rail:spur 4.99 km, rail:yard 4.73 km, disused:spur 3.24 km |
| Land use | residential 49.2 %, park 12.4 %, industrial 8.3 %, forest 5.9 %, commercial 5.6 %, parking 3.6 %, water 3.6 % |
| Platforms / canopies / landmarks | 5 / 1 / 199 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 509 | 0.21 | 46.2 % | 27.5 % | 7,470 | 12 |
| B 0.5–2 km massing | 6,223 | 1.97 | 17.5 % | 12.6 % | 77,419 | 15 |
| C 2–5 km tiles (seen tiles only) | 10,401 | 3.52 | 1.3 % | 2.1 % | 1,850 | 8 |
| **Total** | | | | | **86,739** (14.2 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 157.7 km of main road and 82.2 km of main line within 10 km; land use farmland 66.5 %, forest 12.5 %, residential 12.2 %, water 3.5 %, industrial 2.6 %.

Far landmarks: Audi Aréna (building:yes, 3.0 km); Magvassy Mihály Sportcsarnok (building:yes, 3.1 km); building:yes (building:yes, 3.5 km); building:yes (building:yes, 3.5 km); tower (tower, 4.8 km); tower (tower, 4.2 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 20 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 4 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only gyor`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/gyor.json](osm/gyor.json), [ring B massing](osm/gyor.massing.json.gz).
