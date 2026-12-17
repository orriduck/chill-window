# 016 · İzmit

Türkiye · region `anatolia` · tier regional · style `granite-terminal` · platform right in game · travel bearing 94.2° (osm main-line axis within 450 m)

OSM station: [İzmit (node/11065364597)](https://www.openstreetmap.org/node/11065364597) at 40.761394, 29.917699; name-match, 248 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.761394/29.917699)

![2 km OSM map of İzmit](maps/izmit.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -10 m along): about 60 m along the track × 34 m deep, footprint 1,572 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 10 platform features within 800 m (5 tagged covered or sheltered), 3 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 6 buildings, median 8 m (yes, train_station); right: 4 buildings, median 8 m (yes).
- **Road pattern**: 16.1 km of road per km² (town streets); main roads near the station: İstanbul - Kocaeli Yolu, Seka Tüneli, Kocaeli - İstanbul Yolu, Fabrika Caddesi, Oramiral Salim Dervişoğllu Caddesi.
- **Landmarks**: İzmit Garı (building:train_station, 54 m); İzmit Garı (building:train_station, 65 m); TCG Hızırreis (museum, 167 m); Weshotel (building:hotel, 168 m).
- **Water**: Kumla Deresi, Kocaeli Fuar Gölü.
- **Far ring (2–5 km)**: 11.5 % of its buildings are seen from the track (197 of 591 tiles); the far skyline rises above the near one in 52 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 14 of 28 buildings of 40 m and taller are seen from the track; landmarks Wellborn Luxury Hotel (175°, 5.0 km), Kocaeli Üniversitesi Araştırma ve Uygulama Hastanesi/Tanı Merkezi (1°, 7.1 km), Kocaeli Üniversitesi Mühendislik Fakültesi (4°, 6.7 km), Yarhisar Gemisi Müzesi (239°, 8.1 km); highest terrain silhouette 9.63° at bearing 16°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 7,501 (437) |
| Building cover | 11.7 % |
| Height or levels tagged | 2.4 % (median 4 levels, median 12.8 m, max 70 m) |
| Height spread | 0-6 m: 49, 6-12 m: 35, 12-20 m: 73, 20-40 m: 20, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (0.1 % tagged) | hipped 50 %, dome 25 %, flat 25 % |
| Building types | yes 96.1 %, apartments 1.2 %, mosque 0.5 %, school 0.4 %, commercial 0.4 %, construction 0.3 %, roof 0.3 %, retail 0.2 % |
| Materials / colours | plaster (7), concrete (2), #918d8d (1) |
| Roads | 202 km, 16.1 km/km² (main roads 4.33 km/km²) |
| Rail | rail 17.1 km, tram 8.72 km, construction 8.11 km, rail:crossover 0.44 km, tram:crossover 0.06 km |
| Land use | unmapped 43.9 %, residential 35.9 %, park 9.7 %, forest 4.5 %, civic 1.5 %, cemetery 1.3 %, construction 1.1 % |
| Platforms / canopies / landmarks | 10 / 3 / 192 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 437 | 0.11 | 1.6 % | 78.3 % | 6,329 | 12 |
| B 0.5–2 km massing | 7,064 | 1.38 | 2.4 % | 41 % | 77,273 | 12 |
| C 2–5 km tiles (seen tiles only) | 13,969 | 4.36 | 6.2 % | 11.5 % | 7,300 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 28 | 0.02 | 100 % | 50 % | 140 | 1 |
| **Total** | | | | | **91,042** (14.9 % of the 610,000 headroom) | **33** (15 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 1000, 0 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 270.7 km of main road and 75.4 km of main line within 10 km; land use forest 31.7 %, residential 30.1 %, unmapped 13.4 %, park 8.9 %, farmland 5.3 %.

Far landmarks: İzmit Deprem Farkındalık ve Anma Müzesi (museum, 3.7 km); Pasha Palas Hotel (building:hotel, 3.9 km); Luxor Garden (hotel, 4.9 km); building:apartments (building:apartments, 4.9 km); building:apartments (building:apartments, 4.9 km); water_tower (water_tower, 2.2 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 43.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only izmit`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/izmit.json](osm/izmit.json), [ring B massing](osm/izmit.massing.json.gz).
