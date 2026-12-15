# 015 · İstanbul Marmaray

Türkiye · region `balkans` · tier hub · style `granite-terminal` · platform left in game · travel bearing 78.6° (osm main-line axis within 450 m)

OSM station: [İstanbul-Sirkeci (relation/21063255)](https://www.openstreetmap.org/relation/21063255) at 41.015235, 28.976775; name-match, 642 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.015235/28.976775)

![2 km OSM map of İstanbul Marmaray](maps/istanbul-marmaray.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 0 m along): about 98 m along the track × 36 m deep, footprint 1,858 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 13 platform features within 800 m (11 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 16 buildings, median 8 m (yes, retail); right: 35 buildings, median 8 m (yes, train_station).
- **Road pattern**: 17 km of road per km² (town streets); main roads near the station: Galata Köprüsü, Bab-ı Ali Caddesi, Ankara Caddesi, Ebussuud Caddesi, Nur-u Osmaniye Caddesi.
- **Landmarks**: İstanbul-Sirkeci (building:train_station, 0 m); İstanbul Demiryolu Müzesi (museum, 9 m); Vezir Camii (worship:muslim, 69 m); Vezir Camii (worship:muslim, 70 m).
- **Water**: Haliç Tersanesi, Barutluk Sarnıcı.
- **Far ring (2–5 km)**: 0.6 % of its buildings are seen from the track (31 of 649 tiles); the far skyline rises above the near one in 43 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 7 of 528 buildings of 40 m and taller are seen from the track; landmarks Çamlıca Televizyon Kulesi (89°, 7.4 km), Skyland Residential Tower (4°, 9.7 km), ÖzdilekPark İstanbul (23°, 7.5 km), Nurol Tower (8°, 5.9 km); highest terrain silhouette 5.33° at bearing 218°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 11,721 (487) |
| Building cover | 19.6 % |
| Height or levels tagged | 2.8 % (median 4 levels, median 16 m, max 85 m) |
| Height spread | 0-6 m: 30, 6-12 m: 65, 12-20 m: 187, 20-40 m: 42, 40-80 m: 7, 80+ m: 1 |
| Roof shapes (0.3 % tagged) | flat 43.3 %, pyramidal 16.7 %, hipped 16.7 %, dome 10 %, gabled 10 %, red 3.3 % |
| Building types | yes 92 %, apartments 2.3 %, mosque 1.3 %, commercial 0.9 %, hotel 0.7 %, retail 0.7 %, residential 0.3 %, university 0.2 % |
| Materials / colours | stone (5), wood (3), plaster (2), glass (1), beige (8), white (6), #85552e (4), #ffe0a0 (4), lightyellow (3) |
| Roads | 213.2 km, 17 km/km² (main roads 5.18 km/km²) |
| Rail | tram 14.96 km, rail 13.65 km, subway 7.59 km, rail:yard 1.73 km, rail:siding 1.27 km |
| Land use | unmapped 67.4 %, commercial 19 %, park 5.4 %, civic 2.7 %, residential 2.5 %, parking 0.7 %, railway 0.6 % |
| Platforms / canopies / landmarks | 13 / 1 / 2043 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 487 | 0.21 | 4.5 % | 7.6 % | 7,692 | 12 |
| B 0.5–2 km massing | 11,234 | 2.27 | 2.8 % | 0.1 % | 128,006 | 13 |
| C 2–5 km tiles (seen tiles only) | 45,946 | 8.92 | 2.9 % | 0.6 % | 1,210 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 528 | 0.43 | 100 % | 1.3 % | 70 | 1 |
| **Total** | | | | | **136,978** (22.5 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 624.7 km of main road and 76.6 km of main line within 10 km; land use unmapped 55.1 %, residential 26.4 %, park 4.8 %, civic 3.4 %, forest 3 %.

Far landmarks: Hilton Istanbul Bomonti Hotel & Conference Center (hotel, 4.8 km); Süzer Plaza (building:yes, 3.1 km); DoubleTree by Hilton Hotel Istanbul (hotel, 4.8 km); Ramada Plaza by Wyndham İstanbul City Center (hotel, 4.1 km); Dolmabahçe Saat Kulesi (tower, 3.0 km); Cher Hotel (hotel, 2.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 67.4 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only istanbul-marmaray`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/istanbul-marmaray.json](osm/istanbul-marmaray.json), [ring B massing](osm/istanbul-marmaray.massing.json.gz).
