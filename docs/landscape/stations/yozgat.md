# 019 · Yozgat YHT

Türkiye · region `anatolia` · tier regional · style `granite-terminal` · platform left in game · travel bearing 93.1° (route-bearing (no main rail line within 450 m))

OSM station: not found at 39.72, 34.8; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/39.72/34.8)

![2 km OSM map of Yozgat YHT](maps/yozgat.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 0.8 km of road per km² (sparse, rural); main roads near the station: none mapped within 600 m.
- **Far ring (2–5 km)**: 0.7 % of its buildings are seen from the track (1 of 12 tiles); the far skyline rises above the near one in 8 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Dokuz Tepe (140°, 9.0 km), Büyükziyaret Tepesi (172°, 9.2 km), Karakuz Tepesi (193°, 5.8 km), Yücebel Tepesi (39°, 7.1 km); highest terrain silhouette 2.71° at bearing 16°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 0 (0) |
| Building cover | 0 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | – |
| Materials / colours | – |
| Roads | 9.8 km, 0.8 km/km² (main roads 0.68 km/km²) |
| Rail | – |
| Land use | unmapped 99.4 %, water 0.6 % |
| Platforms / canopies / landmarks | 0 / 0 / 0 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| B 0.5–2 km massing | 0 | 0.00 | 0 % | 0 % | 0 | 0 |
| C 2–5 km tiles (seen tiles only) | 139 | 0.02 | 0 % | 0.7 % | 10 | 8 |
| **Total** | | | | | **10** (0 % of the 610,000 headroom) | **8** (3.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 27.9 km of main road and 40.2 km of main line within 10 km; land use unmapped 95.7 %, forest 1.9 %, residential 1.4 %, civic 0.6 %, park 0.1 %.

Far landmarks: Çorak Tepe (peak, 2.8 km); tower (tower, 3.4 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- 99.4 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only yozgat`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/yozgat.json](osm/yozgat.json), [ring B massing](osm/yozgat.massing.json.gz).
