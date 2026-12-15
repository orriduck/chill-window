# 021 · Erzincan

Türkiye · region `anatolia` · tier regional · style `granite-terminal` · platform left in game · travel bearing 76.7° (osm main-line axis within 450 m)

OSM station: [Erzincan (node/1019524264)](https://www.openstreetmap.org/node/1019524264) at 39.733668, 39.493104; name-match, 752 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.733668/39.493104)

![2 km OSM map of Erzincan](maps/erzincan.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -8 m along): about 68 m along the track × 20 m deep, footprint 1,258 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (1 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 7 buildings, median 8 m (yes).
- **Road pattern**: 14.9 km of road per km² (town streets); main roads near the station: Dede Korkut Caddesi, 13 Şubat Caddesi, Şehit Polis Kenan Ardıç Caddesi (Sümerbank Caddesi), Yeni Açılan Çevre Yolu Caddesi, Çarşı 40 Sokağı.
- **Far ring (2–5 km)**: 8.8 % of its buildings are seen from the track (40 of 216 tiles); the far skyline rises above the near one in 44 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 2.66° at bearing 10°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 2,287 (108) |
| Building cover | 3.9 % |
| Height or levels tagged | 0.1 % (median 4 levels, median 12.8 m, max 20 m) |
| Height spread | 0-6 m: 0, 6-12 m: 1, 12-20 m: 1, 20-40 m: 1, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (2.4 % tagged) | gabled 100 % |
| Building types | yes 95.9 %, residential 2.2 %, mosque 0.7 %, school 0.3 %, roof 0.2 %, retail 0.2 %, commercial 0.2 %, train_station 0 % |
| Materials / colours | – |
| Roads | 186.7 km, 14.9 km/km² (main roads 4.48 km/km²) |
| Rail | rail:yard 5.85 km, rail:siding 5.4 km, rail 4.2 km, disused 0.21 km, rail:crossover 0.05 km |
| Land use | residential 43 %, unmapped 39.9 %, farmland 11.7 %, civic 2.1 %, industrial 1.5 %, park 0.9 %, cemetery 0.7 % |
| Platforms / canopies / landmarks | 2 / 0 / 56 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 108 | 0.05 | 0 % | 59.3 % | 2,472 | 12 |
| B 0.5–2 km massing | 2,179 | 0.44 | 0.1 % | 8.3 % | 23,191 | 11 |
| C 2–5 km tiles (seen tiles only) | 1,827 | 1.27 | 0.2 % | 8.8 % | 1,230 | 8 |
| **Total** | | | | | **26,893** (4.4 % of the 610,000 headroom) | **31** (14.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000 m along the track (no surface track at -2000, -1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 78.4 km of main road and 20.6 km of main line within 10 km; land use unmapped 94.8 %, residential 2 %, industrial 1.5 %, water 1.1 %, civic 0.5 %.

Far landmarks: Hilton Garden Inn Erzincan (hotel, 2.0 km); Erzincan Yıldırım Akbulut Havalimanı (building:yes, 3.0 km); tower (tower, 2.5 km); tower (tower, 2.5 km); tower (tower, 3.1 km); tower (tower, 3.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 2 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only erzincan`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/erzincan.json](osm/erzincan.json), [ring B massing](osm/erzincan.massing.json.gz).
