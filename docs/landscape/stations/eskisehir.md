# 017 · Eskişehir

Türkiye · region `anatolia` · tier regional · style `granite-terminal` · platform left in game · travel bearing 78.2° (osm main-line axis within 450 m)

OSM station: [Eskişehir (node/2707315513)](https://www.openstreetmap.org/node/2707315513) at 39.779617, 30.504966; name-match, 432 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.779617/30.504966)

![2 km OSM map of Eskişehir](maps/eskisehir.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 233 m along): about 31 m along the track × 23 m deep, footprint 712 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 4 platform features within 800 m (4 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 5 buildings, median 8 m (yes, industrial); right: 13 buildings, median 8 m (yes, industrial).
- **Road pattern**: 25.1 km of road per km² (dense urban grid); main roads near the station: İsmet İnönü-1 Caddesi, İstasyon Caddesi, Mustafa Kemal Atatürk Caddesi, Kızılcıklı Mahmut Pehlivan Caddesi, Porsuk Bulvarı.
- **Landmarks**: YHT İstasyonu (building:train_station, 242 m); YHT İstasyonu (building:train_station, 255 m); Capella Otel (hotel, 403 m); Capella Otel (hotel, 414 m).
- **Water**: DSİ Sulama Kanalı, Porsuk Çayı.
- **Far ring (2–5 km)**: 3.2 % of its buildings are seen from the track (138 of 783 tiles); the far skyline rises above the near one in 52 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Alyamak Höyüğü (60°, 8.6 km), Erenler Tepesi (287°, 7.1 km), Kum Tepe (282°, 8.0 km); highest terrain silhouette 2.37° at bearing 144°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 13,281 (309) |
| Building cover | 24.4 % |
| Height or levels tagged | 0.5 % (median 4 levels, median 12.8 m, max 38.4 m) |
| Height spread | 0-6 m: 8, 6-12 m: 13, 12-20 m: 47, 20-40 m: 4, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 96.7 %, apartments 1.4 %, industrial 0.4 %, school 0.3 %, mosque 0.2 %, house 0.2 %, university 0.1 %, hospital 0.1 % |
| Materials / colours | – |
| Roads | 315.9 km, 25.1 km/km² (main roads 6.02 km/km²) |
| Rail | tram 21.53 km, rail 20.86 km, rail:spur 16.64 km, rail:yard 6.19 km, rail:crossover 0.24 km |
| Land use | residential 73.6 %, civic 7.9 %, park 7 %, industrial 5.3 %, forest 3.3 %, water 1.2 %, parking 0.9 % |
| Platforms / canopies / landmarks | 4 / 0 / 167 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 309 | 0.20 | 0.3 % | 25.9 % | 5,019 | 12 |
| B 0.5–2 km massing | 12,972 | 2.87 | 0.5 % | 4.9 % | 145,722 | 16 |
| C 2–5 km tiles (seen tiles only) | 45,240 | 7.18 | 0.8 % | 3.2 % | 5,080 | 8 |
| **Total** | | | | | **155,821** (25.5 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 2000 m along the track (no surface track at 1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 157.3 km of main road and 83.1 km of main line within 10 km; land use unmapped 76.3 %, residential 6.9 %, farmland 6.6 %, forest 3.8 %, civic 3.1 %.

Far landmarks: Eskişehir Anadolu Lisesi (building:school, 2.6 km); Çağdaş Cam Sanatları Müzesi (museum, 2.2 km); Alaaddin Camii (worship:muslim, 2.2 km); Hamam Müzesi (museum, 2.2 km); Kurtuluş Müzesi (museum, 2.3 km); Tiryakizade Hasan Paşa Cami (worship:muslim, 2.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only eskisehir`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/eskisehir.json](osm/eskisehir.json), [ring B massing](osm/eskisehir.massing.json.gz).
