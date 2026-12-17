# 174 · Tasiilaq

Greenland · region `north-atlantic` · tier halt · style `alpine-halt` · platform right in game · travel bearing 82.7° (route-bearing (no main rail line within 450 m))

OSM station: not found at 65.61, -37.64; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/65.61/-37.64)

![2 km OSM map of Tasiilaq](maps/tasiilaq.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 0 buildings, median – m (none).
- **Road pattern**: 1.4 km of road per km² (sparse, rural); main roads near the station: Umiartortut Aqq., Naasuliartarpimmut Aqq., Prinsesse Benediktip Aqq., Nappartsimavimmut Aqq., Ittimiini Aqq..
- **Water**: Kuup Imia, Kuukittaajiit, Takittikujuulagajik.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 2 tiles); the far skyline rises above the near one in 1 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Qimmeertaajaliip Qaqqartivaa (41°, 8.5 km), Tasiilap Qinngivata Qaqqartivaa (332°, 9.2 km), Apusiikajiip Qaqqartivaa (261°, 5.6 km), Uunngortoq (273°, 7.2 km); highest terrain silhouette 15.15° at bearing 214°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 523 (166) |
| Building cover | 0.7 % |
| Height or levels tagged | 0.6 % (median 1 levels, median 3.2 m, max 9.6 m) |
| Height spread | 0-6 m: 2, 6-12 m: 1, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (4 % tagged) | gabled 100 % |
| Building types | yes 69.2 %, house 15.1 %, terrace 7.6 %, apartments 4.8 %, kindergarten 1.1 %, industrial 0.6 %, commercial 0.4 %, school 0.2 % |
| Materials / colours | – |
| Roads | 17.9 km, 1.4 km/km² (main roads 0.34 km/km²) |
| Rail | – |
| Land use | unmapped 86.9 %, residential 7.7 %, water 4 %, park 1 %, industrial 0.3 %, cemetery 0 %, parking 0 % |
| Platforms / canopies / landmarks | 0 / 0 / 12 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 166 | 0.02 | 0.6 % | 86.7 % | 2,264 | 12 |
| B 0.5–2 km massing | 357 | 0.06 | 0.6 % | 63.9 % | 4,410 | 6 |
| C 2–5 km tiles (seen tiles only) | 2 | 0.00 | 0 % | 0 % | 0 | 8 |
| **Total** | | | | | **6,674** (1.1 % of the 610,000 headroom) | **26** (11.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 0 km of main road and 0 km of main line within 10 km; land use unmapped 93.2 %, water 6.7 %, bare 0 %, scrub 0 %, parking 0 %.

Far landmarks: Tasiilaq Vandkraftvæbrk (building:industrial, 2.4 km); Aammangaaq (peak, 4.1 km); Qaqqartivagajik (peak, 2.1 km); Hausberg (peak, 3.3 km); Nappalikittit Iaat (peak, 4.4 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 4 % of buildings.
- 86.9 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only tasiilaq`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/tasiilaq.json](osm/tasiilaq.json), [ring B massing](osm/tasiilaq.massing.json.gz).
