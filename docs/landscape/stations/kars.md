# 023 · Kars

Türkiye · region `caucasus` · tier regional · style `granite-terminal` · platform left in game · travel bearing 28° (osm main-line axis within 450 m)

OSM station: [Kars (node/2005962642)](https://www.openstreetmap.org/node/2005962642) at 40.604936, 43.10685; name-match, 1525 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.604936/43.10685)

![2 km OSM map of Kars](maps/kars.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -4 m along): about 90 m along the track × 16 m deep, footprint 1,351 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 1 buildings, median 8 m (yes); right: 8 buildings, median 8 m (yes).
- **Road pattern**: 12.9 km of road per km² (town streets); main roads near the station: Digor Yolu, Cumhuriyet Caddesi, İsmail Hakkı Alaca Bulvarı, İbrahim Hakkı Alaca Bulvarı.
- **Landmarks**: Kars Garı (building:train_station, 51 m); Kars Garı (building:train_station, 64 m); Fethiye Cami (worship:muslim, 762 m); Fethiye Cami (worship:muslim, 775 m).
- **Water**: Kars Çayı.
- **Far ring (2–5 km)**: 36.7 % of its buildings are seen from the track (79 of 162 tiles); the far skyline rises above the near one in 48 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 3.97° at bearing 12°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 652 (205) |
| Building cover | 2.2 % |
| Height or levels tagged | 1.5 % (median 2 levels, median 9.6 m, max 30 m) |
| Height spread | 0-6 m: 3, 6-12 m: 4, 12-20 m: 2, 20-40 m: 1, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 92.3 %, mosque 3.4 %, school 1.2 %, roof 0.9 %, apartments 0.8 %, dormitory 0.3 %, house 0.3 %, train_station 0.2 % |
| Materials / colours | stone (1), blue (2) |
| Roads | 161.7 km, 12.9 km/km² (main roads 2.27 km/km²) |
| Rail | rail:siding 6.25 km, rail 4.1 km, rail:yard 3.35 km, disused:yard 0.62 km, rail:spur 0.09 km |
| Land use | residential 67.4 %, civic 15.1 %, unmapped 14 %, park 1.3 %, cemetery 1.3 %, water 0.4 %, industrial 0.3 % |
| Platforms / canopies / landmarks | 2 / 0 / 91 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 205 | 0.08 | 0.5 % | 51.2 % | 2,269 | 12 |
| B 0.5–2 km massing | 447 | 0.20 | 2 % | 49.9 % | 4,989 | 13 |
| C 2–5 km tiles (seen tiles only) | 788 | 0.48 | 0.3 % | 36.7 % | 2,520 | 8 |
| **Total** | | | | | **9,778** (1.6 % of the 610,000 headroom) | **33** (15 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000 m along the track (no surface track at -2000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 88.9 km of main road and 24.6 km of main line within 10 km; land use unmapped 95.7 %, water 1.3 %, civic 1.1 %, industrial 1 %, residential 0.7 %.

Far landmarks: Kars Harakani Havalimanı (building:transportation, 4.3 km); Diktepe (peak, 4.6 km); water_tower (water_tower, 2.2 km); tower (tower, 4.5 km); tower (tower, 4.5 km); tower (tower, 4.5 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only kars`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/kars.json](osm/kars.json), [ring B massing](osm/kars.massing.json.gz).
