# 005 · Linz Hbf

Austria · region `danube` · tier regional · style `swiss-gleishalle` · platform left in game · travel bearing 27.5° (osm main-line axis within 450 m)

OSM station: [Linz Hauptbahnhof (node/215682892)](https://www.openstreetmap.org/node/215682892) at 48.290241, 14.291862; name-match, 140 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/48.290241/14.291862)

![2 km OSM map of Linz Hbf](maps/linz-hbf.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 8 m along): about 162 m along the track × 38 m deep, footprint 4,903 m², 2 levels, roof flat glass.
- **Platforms and canopies**: 13 platform features within 800 m (9 tagged covered or sheltered), 27 roof or canopy outlines within 600 m (roof shapes: flat). In game the platform is on the left.
- **First row (within 150 m)**: left: 26 buildings, median 8 m (elevator, roof); right: 20 buildings, median 8 m (roof, commercial).
- **Road pattern**: 24.6 km of road per km² (dense urban grid); main roads near the station: Wiener Straße, Volksgartenstraße, Waldeggstraße, Kärntnerstraße, Ziegeleistraße.
- **Landmarks**: Linz Hauptbahnhof (building:train_station, 62 m); Linz Hauptbahnhof (building:train_station, 75 m); Finanzamt Linz FA46 (building:government, 120 m); Esperanto (artwork, 125 m).
- **Far ring (2–5 km)**: 0.6 % of its buildings are seen from the track (41 of 917 tiles); the far skyline rises above the near one in 24 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 5 buildings of 40 m and taller are seen from the track; landmarks Pfarre Doppl – Bruder Klaus (209°, 5.0 km), Schloss Auhof (23°, 5.7 km), Pfarrkirche Pasching (242°, 7.5 km), Hauptbibliothek (22°, 5.7 km); highest terrain silhouette 3.92° at bearing 286°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 11,264 (497) |
| Building cover | 22.5 % |
| Height or levels tagged | 19.7 % (median 4 levels, median 12.8 m, max 98.5 m) |
| Height spread | 0-6 m: 251, 6-12 m: 794, 12-20 m: 956, 20-40 m: 207, 40-80 m: 13, 80+ m: 1 |
| Roof shapes (16.3 % tagged) | gabled 41.4 %, flat 23.9 %, hipped 14.7 %, side_hipped 5.8 %, pitched 4.9 %, quadruple_saltbox 3.7 % |
| Building types | apartments 35.2 %, house 18.5 %, yes 15.4 %, garage 12.3 %, cabin 7.5 %, roof 2.1 %, office 1.1 %, shed 1.1 % |
| Materials / colours | plaster (482), glass (40), brick (5), stone (4), mdf (1), #E3CDB7 (43), #CEC0A8 (32), #D2C8B1 (22), #ffffff (21), #F8E5D4 (15) |
| Roads | 309.3 km, 24.6 km/km² (main roads 4.76 km/km²) |
| Rail | rail:yard 39.23 km, rail 38.99 km, rail:siding 14.77 km, tram 13.02 km, rail:crossover 3.97 km |
| Land use | residential 35.2 %, unmapped 17.5 %, park 11.7 %, commercial 7.4 %, railway 5.7 %, farmland 5.2 %, civic 4.9 % |
| Platforms / canopies / landmarks | 13 / 27 / 661 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 497 | 0.25 | 27.6 % | 24.1 % | 8,059 | 12 |
| B 0.5–2 km massing | 10,767 | 2.59 | 19.4 % | 7.2 % | 127,470 | 16 |
| C 2–5 km tiles (seen tiles only) | 29,010 | 7.79 | 26.4 % | 0.6 % | 1,360 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 5 | 0.01 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **136,889** (22.4 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 192.3 km of main road and 160.1 km of main line within 10 km; land use farmland 41.2 %, forest 28.3 %, residential 10.5 %, unmapped 8.4 %, water 4.9 %.

Far landmarks: Oberösterreichische Versicherung AG (building:office, 2.0 km); Ars Electronica Center (museum, 2.3 km); building:apartments (building:apartments, 2.5 km); Sonnensteinschule (building:school, 2.6 km); Turm 12 (Agnes) (tower, 3.4 km); building:apartments (building:apartments, 2.8 km).

## Gaps in OSM

- Only 20 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 16 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only linz-hbf`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/linz-hbf.json](osm/linz-hbf.json), [ring B massing](osm/linz-hbf.massing.json.gz).
