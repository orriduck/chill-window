# 003 · Innsbruck Hbf

Austria · region `alps` · tier regional · style `swiss-gleishalle` · platform left in game · travel bearing 6.4° (osm main-line axis within 450 m)

OSM station: [Innsbruck Hauptbahnhof (node/337863237)](https://www.openstreetmap.org/node/337863237) at 47.263297, 11.401021; name-match, 375 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.263297/11.401021)

![2 km OSM map of Innsbruck Hbf](maps/innsbruck-hbf.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -9 m along): about 176 m along the track × 32 m deep, footprint 3,082 m², 1 levels, roof flat.
- **Platforms and canopies**: 26 platform features within 800 m (12 tagged covered or sheltered), 49 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 20 buildings, median 16 m (yes, roof); right: 3 buildings, median 5 m (roof, train_station).
- **Road pattern**: 22.7 km of road per km² (dense urban grid); main roads near the station: Leopoldstraße, Meinhardstraße, Sillgasse, König-Laurin-Straße, Südtiroler Platz.
- **Landmarks**: Das traditionelle Innsbruck (artwork, 31 m); Hauptbahnhof (building:train_station, 42 m); Die Gegenwart Innsbrucks (artwork, 60 m); Hauptbahnhof (building:train_station, 75 m).
- **Water**: Sill, Ententeich, Momentanspeicher Lemmenhofwiese.
- **Far ring (2–5 km)**: 7.5 % of its buildings are seen from the track (177 of 706 tiles); the far skyline rises above the near one in 116 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 2 buildings of 40 m and taller are seen from the track; landmarks Europabrücke (178°, 6.4 km), building:apartments (76°, 8.4 km), Kaisersäule (39°, 7.6 km), building:apartments (76°, 8.3 km); highest terrain silhouette 17.54° at bearing 338°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 8,240 (508) |
| Building cover | 20.8 % |
| Height or levels tagged | 51 % (median 4 levels, median 14.4 m, max 51 m) |
| Height spread | 0-6 m: 165, 6-12 m: 1258, 12-20 m: 2534, 20-40 m: 235, 40-80 m: 11, 80+ m: 0 |
| Roof shapes (8.6 % tagged) | gabled 42.7 %, flat 31.8 %, hipped 14.9 %, quadruple_saltbox 2 %, half-hipped 1.7 %, many 1.5 % |
| Building types | apartments 43.2 %, yes 36.4 %, roof 2.7 %, detached 2.5 %, garage 2.1 %, house 1.4 %, office 1.2 %, garages 1.1 % |
| Materials / colours | stone (9), glass (8), plaster (3), cement_block (2), concrete (1), white (68), yellow (62), red (42), lightyellow (31), beige (28) |
| Roads | 284.7 km, 22.7 km/km² (main roads 5.72 km/km²) |
| Rail | rail:yard 36.59 km, tram 27.02 km, rail 17.55 km, rail:siding 10.17 km, tram:yard 6.06 km |
| Land use | residential 41.4 %, unmapped 15.8 %, forest 13.2 %, park 6.9 %, farmland 4.5 %, water 3.4 %, railway 3.3 % |
| Platforms / canopies / landmarks | 26 / 49 / 1512 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 508 | 0.25 | 61.2 % | 15.6 % | 9,117 | 12 |
| B 0.5–2 km massing | 7,732 | 2.38 | 50.3 % | 6.5 % | 96,901 | 16 |
| C 2–5 km tiles (seen tiles only) | 16,009 | 3.61 | 13.8 % | 7.5 % | 5,740 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 2 | 0.00 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **111,758** (18.3 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 134.6 km of main road and 105.9 km of main line within 10 km; land use forest 45.1 %, farmland 14.5 %, unmapped 13.1 %, scrub 9 %, bare 6.5 %.

Far landmarks: building:apartments (building:apartments, 2.2 km); Wohnheim Olympisches Dorf (worship:?, 3.1 km); Jugendherberge Innsbruck (hostel, 2.3 km); Schloss Mentlberg (castle, 3.3 km); Schloss Ambras (castle, 2.7 km); dasMEI (hotel, 4.1 km).

## Gaps in OSM

- Station building has no material or colour tags.
- Roof shape tagged on only 9 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only innsbruck-hbf`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/innsbruck-hbf.json](osm/innsbruck-hbf.json), [ring B massing](osm/innsbruck-hbf.massing.json.gz).
