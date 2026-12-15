# 014 · Edirne

Türkiye · region `balkans` · tier regional · style `granite-terminal` · platform right in game · travel bearing 134.6° (osm main-line axis within 450 m)

OSM station: [Edirne (node/11132878357)](https://www.openstreetmap.org/node/11132878357) at 41.655207, 26.580514; name-match, 1862 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.655207/26.580514)

![2 km OSM map of Edirne](maps/edirne.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -32 m along): about 75 m along the track × 22 m deep, footprint 1,638 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 6 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 7 buildings, median 8 m (yes, residential); right: 3 buildings, median 8 m (yes).
- **Road pattern**: 15.6 km of road per km² (town streets); main roads near the station: İriş Sokak, İnci Sokak, Şehit Emniyet Müdürü Ertan Nezihi Turan Caddesi, Açelya Sokak, İstasyon 1. Cadde.
- **Landmarks**: Hacılar Ezanı Çeşmesi (yes, 556 m); Hacılar Ezanı Çeşmesi (yes, 557 m); Edirne Plaza (building:yes, 1253 m); Edirne Plaza (building:yes, 1268 m).
- **Water**: Meriç, Tunca.
- **Far ring (2–5 km)**: 26.9 % of its buildings are seen from the track (128 of 276 tiles); the far skyline rises above the near one in 74 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Lozan Anıtı (267°, 5.0 km), Akmescid Camii (306°, 5.2 km), Mahmudiye Kışlası Hamamı (324°, 5.5 km), Karaağaç İtalyan Mezarlığı (275°, 5.6 km); highest terrain silhouette 2.11° at bearing 352°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 2,174 (89) |
| Building cover | 7.7 % |
| Height or levels tagged | 2.7 % (median 6 levels, median 19.2 m, max 51.2 m) |
| Height spread | 0-6 m: 3, 6-12 m: 13, 12-20 m: 27, 20-40 m: 13, 40-80 m: 2, 80+ m: 0 |
| Roof shapes (0.1 % tagged) | round 33.3 %, flat 33.3 %, hipped 33.3 % |
| Building types | yes 89.2 %, apartments 4.1 %, residential 2.5 %, school 0.7 %, mosque 0.5 %, university 0.5 %, dormitory 0.5 %, retail 0.4 % |
| Materials / colours | #e2e4e3 (2), yellow (1) |
| Roads | 196.2 km, 15.6 km/km² (main roads 3.37 km/km²) |
| Rail | rail 15.02 km, rail:siding 5.77 km, construction 1.79 km, disused:yard 1.53 km, rail:yard 1.52 km |
| Land use | unmapped 54.5 %, farmland 27.6 %, water 5.1 %, park 4 %, industrial 3.6 %, civic 1.9 %, residential 1.5 % |
| Platforms / canopies / landmarks | 6 / 2 / 70 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 89 | 0.07 | 0 % | 52.8 % | 1,115 | 12 |
| B 0.5–2 km massing | 2,085 | 0.90 | 2.8 % | 37.1 % | 24,594 | 12 |
| C 2–5 km tiles (seen tiles only) | 1,573 | 0.86 | 2.9 % | 26.9 % | 3,810 | 8 |
| **Total** | | | | | **29,519** (4.8 % of the 610,000 headroom) | **32** (14.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 2000 m along the track (no surface track at -2000, 1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 135.1 km of main road and 69.9 km of main line within 10 km; land use farmland 65.1 %, unmapped 26.7 %, water 3 %, residential 2.4 %, forest 1.3 %.

Far landmarks: Adalet Kasrı (tower, 4.3 km); Mihran Hanım Konağı Butik Otel (hotel, 3.3 km); building (building, 2.5 km); Edirne Belediyesi Başkanlığı Türk Kültürü El Sanatları Üretim ve Geliştirme Merkezi (building, 2.7 km); Rüstem Paşa Kervansarayı (caravanserai, 3.1 km); Alipaşa Çarşısı (building, 3.2 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 54.5 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only edirne`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/edirne.json](osm/edirne.json), [ring B massing](osm/edirne.massing.json.gz).
