# 020 · Sivas

Türkiye · region `anatolia` · tier regional · style `granite-terminal` · platform right in game · travel bearing 60.2° (osm main-line axis within 450 m)

OSM station: [Sivas (node/10820137957)](https://www.openstreetmap.org/node/10820137957) at 39.739207, 37.007003; name-match, 605 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.739207/37.007003)

![2 km OSM map of Sivas](maps/sivas.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -5 m along): about 59 m along the track × 20 m deep, footprint 1,176 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 3 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 5 buildings, median 8 m (yes, train_station); right: 2 buildings, median 8 m (yes).
- **Road pattern**: 24.8 km of road per km² (dense urban grid); main roads near the station: İnönü Bulvarı, Necip Fazıl Kısakürek Caddesi, Turgut Özal Bulvarı, Muhsin Yazıcıoğlu Bulvarı.
- **Landmarks**: Osman Ağa Konağı (building:pavilion, 687 m); Osman Ağa Konağı (building:pavilion, 690 m); Büyük Hotel (hotel, 862 m); Uzun Hacıoğlu Camii (worship:muslim, 919 m).
- **Water**: AKSU & TURKUAZ Park, Hükümet Meydanı Havuzu, Kızılırmak.
- **Far ring (2–5 km)**: 7.3 % of its buildings are seen from the track (165 of 659 tiles); the far skyline rises above the near one in 37 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks tower (306°, 5.8 km), tower (306°, 5.8 km), Kabak Tepesi (150°, 5.0 km), Taşocağı Tepesi (359°, 5.1 km); highest terrain silhouette 3.12° at bearing 306°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 10,499 (171) |
| Building cover | 20.3 % |
| Height or levels tagged | 0.7 % (median 4 levels, median 14 m, max 40 m) |
| Height spread | 0-6 m: 10, 6-12 m: 16, 12-20 m: 34, 20-40 m: 9, 40-80 m: 2, 80+ m: 0 |
| Roof shapes (0.2 % tagged) | hipped 65 %, pyramidal 15 %, gabled 10 %, round 10 % |
| Building types | yes 69.7 %, residential 24.6 %, apartments 2.5 %, industrial 0.9 %, commercial 0.7 %, mosque 0.6 %, school 0.4 %, house 0.3 % |
| Materials / colours | stone (13), concrete (1), #e3d3bf (8), #804c2e (4), #d4cbb4 (1), #364154 (1), #eeb4b4 (1) |
| Roads | 311.4 km, 24.8 km/km² (main roads 5.6 km/km²) |
| Rail | rail:yard 35.75 km, rail 9.08 km, rail:siding 3.15 km, rail:spur 2.06 km, rail:crossover 0.12 km |
| Land use | residential 55 %, industrial 12.8 %, unmapped 7.5 %, railway 5.8 %, farmland 5.7 %, park 4 %, commercial 3.3 % |
| Platforms / canopies / landmarks | 3 / 0 / 206 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 171 | 0.15 | 0 % | 33.3 % | 2,766 | 12 |
| B 0.5–2 km massing | 10,328 | 2.40 | 0.7 % | 6.4 % | 117,818 | 16 |
| C 2–5 km tiles (seen tiles only) | 15,364 | 3.61 | 7.1 % | 7.3 % | 5,430 | 8 |
| **Total** | | | | | **126,014** (20.7 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0 m along the track (no surface track at 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 120.9 km of main road and 36.9 km of main line within 10 km; land use unmapped 45.7 %, park 23 %, farmland 19.1 %, bare 3.4 %, residential 2.7 %.

Far landmarks: Alibaba Camii (worship:muslim, 2.5 km); Yukarı Tekke Cami (worship:muslim, 3.0 km); Surp Anapat Kilisesi (attraction, 4.0 km); tower (tower, 3.0 km); tower (tower, 3.0 km); tower (tower, 3.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only sivas`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/sivas.json](osm/sivas.json), [ring B massing](osm/sivas.massing.json.gz).
