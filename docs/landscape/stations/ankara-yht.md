# 018 · Ankara YHT

Türkiye · region `anatolia` · tier hub · style `granite-terminal` · platform right in game · travel bearing 129° (osm main-line axis within 450 m)

OSM station: [Ankara (node/9747501490)](https://www.openstreetmap.org/node/9747501490) at 39.935961, 32.843424; name-match, 536 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.935961/32.843424)

![2 km OSM map of Ankara YHT](maps/ankara-yht.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 75 m along): about 362 m along the track × 113 m deep, footprint 31,758 m², 4 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 23 platform features within 800 m (0 tagged covered or sheltered), 26 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 6 buildings, median 8 m (yes, train_station); right: 0 buildings, median – m (none).
- **Road pattern**: 21.1 km of road per km² (dense urban grid); main roads near the station: Dögol Caddesi, Anıt Caddesi, Celal Bayar Bulvarı, Cumhuriyet Caddesi, Talatpaşa Bulvarı.
- **Landmarks**: Ankara Garı (building:train_station, 30 m); Ankara Garı (building:train_station, 33 m); Ankara Tren Garı (ATG) (building:train_station, 132 m); The Ankara Hotel (hotel, 216 m).
- **Far ring (2–5 km)**: 12.9 % of its buildings are seen from the track (306 of 1022 tiles); the far skyline rises above the near one in 79 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 105 of 329 buildings of 40 m and taller are seen from the track; landmarks Atatürk Cumhuriyet Kulesi (19°, 5.6 km), TOBB İkiz Kuleleri (247°, 7.6 km), Atakule (169°, 5.6 km), Vietnam büyükelçiliği (160°, 6.4 km); highest terrain silhouette 3.26° at bearing 80°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,420 (162) |
| Building cover | 20.3 % |
| Height or levels tagged | 3.6 % (median 6 levels, median 18 m, max 220 m) |
| Height spread | 0-6 m: 11, 6-12 m: 26, 12-20 m: 105, 20-40 m: 79, 40-80 m: 2, 80+ m: 6 |
| Roof shapes (0.4 % tagged) | gabled 48 %, dome 32 %, flat 12 %, pyramidal 4 %, cone 4 % |
| Building types | yes 88.9 %, roof 3.4 %, apartments 1.6 %, university 1.3 %, office 1 %, school 0.6 %, hospital 0.6 %, commercial 0.5 % |
| Materials / colours | glass (1), beige (1) |
| Roads | 265.7 km, 21.1 km/km² (main roads 9.32 km/km²) |
| Rail | rail 25.12 km, subway 18.05 km, light_rail 8.04 km, construction 4.36 km, tram 2.78 km |
| Land use | unmapped 55.8 %, park 11 %, civic 10.6 %, forest 6.1 %, residential 4.1 %, industrial 3.7 %, construction 3.3 % |
| Platforms / canopies / landmarks | 23 / 26 / 353 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 162 | 0.14 | 4.3 % | 46.9 % | 2,547 | 12 |
| B 0.5–2 km massing | 6,258 | 2.45 | 3.5 % | 15.4 % | 75,318 | 16 |
| C 2–5 km tiles (seen tiles only) | 29,426 | 12.48 | 5.8 % | 12.9 % | 11,550 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 329 | 0.28 | 100 % | 31.9 % | 1,050 | 1 |
| **Total** | | | | | **90,465** (14.8 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 446.3 km of main road and 109.9 km of main line within 10 km; land use unmapped 51.9 %, forest 14.7 %, civic 9.3 %, residential 4.5 %, park 4.5 %.

Far landmarks: Mövenpick Hotel Ankara (building:hotel, 4.0 km); TÜBİTAK Başkanlık Binası (building:public, 3.7 km); Cumhurbaşkanlığı Millet Kütüphanesi (worship:?, 3.9 km); Karum (building:yes, 4.3 km); Demora hotel (hotel, 3.0 km); Türkiye İşçi Partisi Genel Merkezi (building:office, 2.2 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 4 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 55.8 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only ankara-yht`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/ankara-yht.json](osm/ankara-yht.json), [ring B massing](osm/ankara-yht.massing.json.gz).
