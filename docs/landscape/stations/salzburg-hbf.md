# 004 · Salzburg Hbf

Austria · region `alps` · tier regional · style `swiss-gleishalle` · platform right in game · travel bearing 20.6° (osm main-line axis within 450 m)

OSM station: [Salzburg Hauptbahnhof (node/302097253)](https://www.openstreetmap.org/node/302097253) at 47.813062, 13.045853; name-match, 460 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.813062/13.045853)

![2 km OSM map of Salzburg Hbf](maps/salzburg-hbf.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 39 m along): about 81 m along the track × 21 m deep, footprint 1,269 m², 12 m high, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 7 platform features within 800 m (6 tagged covered or sheltered), 25 roof or canopy outlines within 600 m (roof shapes: hipped). In game the platform is on the right.
- **First row (within 150 m)**: left: 9 buildings, median 14 m (office, train_station); right: 12 buildings, median 11.2 m (apartments, roof).
- **Road pattern**: 22.2 km of road per km² (dense urban grid); main roads near the station: Haunspergstraße, Sterneckstraße, Saint-Julien-Straße, Rainerstraße, Ferdinand-Porsche-Straße.
- **Landmarks**: Hotel Europa Austria Trend (hotel, 171 m); Hotel Europa Austria Trend (hotel, 187 m); Rosenkranzweg Maria Plain (III) (wayside_shrine, 300 m); Rosenkranzweg Maria Plain (IV) (wayside_shrine, 324 m).
- **Water**: Salzachsee, Vier-Elemente-Brunnen, Schleiferbachteich.
- **Far ring (2–5 km)**: 1.9 % of its buildings are seen from the track (85 of 887 tiles); the far skyline rises above the near one in 50 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 3 buildings of 40 m and taller are seen from the track; landmarks Volkskunde Museum Monatsschlössl Hellbrunn (167°, 6.1 km), worship:christian (33°, 5.1 km), Schloss Emslieb (165°, 5.5 km), Schloss Ursprung (9°, 7.5 km); highest terrain silhouette 9.8° at bearing 102°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 9,529 (490) |
| Building cover | 21.3 % |
| Height or levels tagged | 45.2 % (median 3 levels, median 9.6 m, max 78 m) |
| Height spread | 0-6 m: 588, 6-12 m: 2140, 12-20 m: 1353, 20-40 m: 212, 40-80 m: 10, 80+ m: 0 |
| Roof shapes (25.5 % tagged) | hipped 32.2 %, gabled 30.5 %, flat 24.2 %, half-hipped 4.7 %, pyramidal 2.1 %, skillion 2 % |
| Building types | yes 32.5 %, apartments 29 %, detached 10.3 %, garage 6.7 %, shed 2.9 %, roof 2.7 %, house 2.1 %, office 1.6 % |
| Materials / colours | wood (23), plaster (6), glass (4), concrete (4), metal (3), #FFFFFF (43), #fef8e8 (33), #FFF8DC (27), #f5deb3 (15), #FFB6C1 (15) |
| Roads | 279.1 km, 22.2 km/km² (main roads 3.41 km/km²) |
| Rail | rail:yard 62.35 km, rail 25.32 km, rail:siding 22.72 km, rail:crossover 2.34 km, rail:spur 2.27 km |
| Land use | residential 41.2 %, unmapped 9.8 %, park 8.9 %, forest 8.2 %, commercial 6.6 %, railway 5.3 %, industrial 4.9 % |
| Platforms / canopies / landmarks | 7 / 25 / 991 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 490 | 0.23 | 61.8 % | 18.8 % | 9,745 | 12 |
| B 0.5–2 km massing | 9,039 | 2.45 | 44.3 % | 4.1 % | 112,800 | 16 |
| C 2–5 km tiles (seen tiles only) | 26,725 | 5.69 | 17.8 % | 1.9 % | 2,990 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 3 | 0.00 | 100 % | 33.3 % | 10 | 1 |
| **Total** | | | | | **125,545** (20.6 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 160.7 km of main road and 112.8 km of main line within 10 km; land use farmland 39.8 %, forest 34.7 %, residential 8.1 %, unmapped 7.1 %, water 4.7 %.

Far landmarks: building:apartments (building:apartments, 2.0 km); building:apartments (building:apartments, 2.1 km); Bundesrealgymnasium Salzburg (worship:?, 2.5 km); building:apartments (building:apartments, 2.1 km); Wirtschaftskundliches Bundesrealgymnasium (worship:?, 2.1 km); Flederbachschlössl (building:detached, 2.5 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only salzburg-hbf`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/salzburg-hbf.json](osm/salzburg-hbf.json), [ring B massing](osm/salzburg-hbf.massing.json.gz).
