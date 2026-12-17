# 022 · Erzurum

Türkiye · region `anatolia` · tier regional · style `granite-terminal` · platform right in game · travel bearing 49.1° (osm main-line axis within 450 m)

OSM station: [Erzurum (node/13239613528)](https://www.openstreetmap.org/node/13239613528) at 39.915615, 41.268527; name-match, 637 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.915615/41.268527)

![2 km OSM map of Erzurum](maps/erzurum.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -5 m along): about 68 m along the track × 21 m deep, footprint 1,131 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (2 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 22.3 km of road per km² (dense urban grid); main roads near the station: Çaykara Caddesi, 50. Yıl Caddesi, Kazım Karabekir Caddesi, Kombina Caddesi, Orhan Şerifsoy Caddesi.
- **Landmarks**: Erzurum Garı (building:train_station, 36 m); Erzurum Garı (building:train_station, 40 m); Gürcükapı Camii (worship:muslim, 673 m); Gürcükapı Camii (worship:muslim, 691 m).
- **Water**: OLİMPİYAT GÖLETİ.
- **Far ring (2–5 km)**: 8 % of its buildings are seen from the track (70 of 269 tiles); the far skyline rises above the near one in 16 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Sway Hotel (174°, 5.4 km), Abdurrahman Gazi Cami (138°, 5.6 km), Abdurrahman Gazi Türbesi (138°, 5.6 km), Sivişli Tabyası (78°, 7.1 km); highest terrain silhouette 4.36° at bearing 86°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,652 (112) |
| Building cover | 9.1 % |
| Height or levels tagged | 85.4 % (median 7 levels, median 6 m, max 57 m) |
| Height spread | 0-6 m: 814, 6-12 m: 1242, 12-20 m: 842, 20-40 m: 220, 40-80 m: 2, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 93.6 %, apartments 1.8 %, mosque 1.7 %, school 1.2 %, construction 0.7 %, commercial 0.3 %, residential 0.2 %, roof 0.1 % |
| Materials / colours | cement_block (1817), brick (1160), b (56), c (38), cement_blockthe_pollutant_emission_rates_are_taken_from_the_emission_profiles_defined_in_the_database_manager._in_single_pollutant_mode,_only_the_user-defined_pollutant_is_used._in_multipollutant_mode,_all_other_emission_profiles_such_as_no,_o3_etc._are_u (12) |
| Roads | 280.4 km, 22.3 km/km² (main roads 6.65 km/km²) |
| Rail | rail 4.2 km, rail:siding 3.58 km, disused:siding 0.84 km, disused 0.63 km, rail:yard 0.49 km |
| Land use | residential 66.1 %, unmapped 19.2 %, park 4.9 %, civic 4.7 %, industrial 2.4 %, railway 1.9 %, forest 0.7 % |
| Platforms / canopies / landmarks | 2 / 0 / 186 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 112 | 0.07 | 54.5 % | 79.5 % | 1,372 | 12 |
| B 0.5–2 km massing | 3,540 | 1.08 | 86.4 % | 21.6 % | 39,459 | 15 |
| C 2–5 km tiles (seen tiles only) | 1,757 | 1.32 | 28.9 % | 8 % | 1,570 | 8 |
| **Total** | | | | | **42,401** (7 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 166.4 km of main road and 22.1 km of main line within 10 km; land use unmapped 88.1 %, residential 4.1 %, civic 3.3 %, forest 2.2 %, industrial 1.4 %.

Far landmarks: Küçük Kiremitlik Tabyası (fort, 2.4 km); Nene Hatun Türbesi (memorial, 3.5 km); water_tower (water_tower, 2.2 km); tower (tower, 2.5 km); tower (tower, 2.9 km); tower (tower, 2.9 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only erzurum`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/erzurum.json](osm/erzurum.json), [ring B massing](osm/erzurum.massing.json.gz).
