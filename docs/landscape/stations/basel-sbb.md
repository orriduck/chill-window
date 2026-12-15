# 190 · Basel SBB

Switzerland · region `alps` · tier hub · style `swiss-gleishalle` · platform right in game · travel bearing 107.9° (osm main-line axis within 450 m)

OSM station: [Basel SBB (node/3080746011)](https://www.openstreetmap.org/node/3080746011) at 47.547623, 7.589642; name-match, 266 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.547623/7.589642)

![2 km OSM map of Basel SBB](maps/basel-sbb.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -5 m along): about 318 m along the track × 77 m deep, footprint 9,381 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 70 platform features within 800 m (46 tagged covered or sheltered), 26 roof or canopy outlines within 600 m (roof shapes: flat). In game the platform is on the right.
- **First row (within 150 m)**: left: 24 buildings, median 8 m (yes, hotel); right: 20 buildings, median 4 m (roof, yes).
- **Road pattern**: 19.3 km of road per km² (dense urban grid); main roads near the station: Nauenstrasse, Margarethenstrasse, Hochstrasse, Markthallenbrücke, Margarethenbrücke.
- **Landmarks**:  (building:hotel, 92 m);  (building:hotel, 108 m);  (building:hotel, 108 m); Gaia (hotel, 112 m).
- **Water**: Birsig, St. Alban-See, Quellsee.
- **Far ring (2–5 km)**: 1.5 % of its buildings are seen from the track (109 of 954 tiles); the far skyline rises above the near one in 5 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 3 of 10 buildings of 40 m and taller are seen from the track; landmarks Fernsehturm St. Chrischona (70°, 7.8 km), Gempenturm (151°, 8.9 km), building:retail (111°, 7.3 km), Mittlere Wartenberg (123°, 5.8 km); highest terrain silhouette 3.12° at bearing 146°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 14,846 (615) |
| Building cover | 26.1 % |
| Height or levels tagged | 13.4 % (median 4 levels, median 12.8 m, max 205 m) |
| Height spread | 0-6 m: 113, 6-12 m: 678, 12-20 m: 1055, 20-40 m: 116, 40-80 m: 18, 80+ m: 4 |
| Roof shapes (4.3 % tagged) | gabled 37.6 %, flat 34 %, hipped 7.5 %, mansard 5.3 %, side_hipped 3.4 %, gambrel 3.3 % |
| Building types | apartments 38.4 %, yes 37.7 %, house 6.6 %, terrace 4.3 %, allotment_house 2.1 %, office 1.9 %, garage 1.3 %, retail 0.8 % |
| Materials / colours | copper_cladding (1), concrete (1), brick (1), metal (1), glass (1), tan (3), green (1), yellow (1), white (1), #ffe0a0 (1) |
| Roads | 241.9 km, 19.3 km/km² (main roads 4.55 km/km²) |
| Rail | tram 61.16 km, rail:yard 42.89 km, rail:siding 23.26 km, rail 23.07 km, disused:spur 2.89 km |
| Land use | residential 45.9 %, unmapped 21.5 %, railway 5.4 %, park 5.2 %, farmland 4.5 %, water 4.4 %, commercial 3.8 % |
| Platforms / canopies / landmarks | 70 / 26 / 1069 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 615 | 0.32 | 25.2 % | 10.9 % | 13,249 | 12 |
| B 0.5–2 km massing | 14,231 | 2.96 | 12.9 % | 4.3 % | 175,316 | 16 |
| C 2–5 km tiles (seen tiles only) | 41,002 | 7.97 | 17 % | 1.5 % | 4,010 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 10 | 0.01 | 100 % | 30 % | 30 | 1 |
| **Total** | | | | | **192,605** (31.6 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, 0, 1000, 2000 m along the track (no surface track at -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 200.1 km of main road and 193.4 km of main line within 10 km; land use farmland 31.2 %, forest 23.8 %, residential 18.4 %, unmapped 11.8 %, park 4 %.

Far landmarks: building:office (building:office, 2.1 km); St. Jakob-Turm (building:yes, 2.5 km); WSJ-188 (building:yes, 2.9 km); Wasserturm Allschwil (water_tower, 3.9 km); building:apartments (building:apartments, 2.5 km); building:apartments (building:apartments, 2.5 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 13 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 4 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only basel-sbb`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/basel-sbb.json](osm/basel-sbb.json), [ring B massing](osm/basel-sbb.massing.json.gz).
