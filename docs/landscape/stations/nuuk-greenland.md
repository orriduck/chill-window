# 173 · Nuuk (Greenland)

Greenland · region `north-atlantic` · tier regional · style `granite-terminal` · platform left in game · travel bearing 35.9° (route-bearing (no main rail line within 450 m))

OSM station: not found at 64.18, -51.72; table-fallback, 0 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/64.18/-51.72)

![2 km OSM map of Nuuk (Greenland)](maps/nuuk-greenland.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 3 buildings, median 9 m (industrial); right: 21 buildings, median 9 m (industrial, retail).
- **Road pattern**: 6.9 km of road per km² (sparse, rural); main roads near the station: Quassunnguaq, H.J. Rinksvej, Sarfaannguit, Sullorsuaq, Eqalugalinnguit.
- **Landmarks**: Kalaallit Nunaata Radioa (building:yes, 335 m); Kalaallit Nunaata Radioa (building:yes, 353 m); Godthåbhallen (building:yes, 392 m); Godthåbhallen (building:yes, 427 m).
- **Water**: Annersuaq, Qallussuaq.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 50 tiles); the far skyline rises above the near one in 1 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Paradisdalen (66°, 5.0 km), Ukkusissaq (106°, 5.1 km), Iviangiusakasiit (306°, 6.8 km), Isikkivik (91°, 6.9 km); highest terrain silhouette 17.25° at bearing 334°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 2,143 (255) |
| Building cover | 4.9 % |
| Height or levels tagged | 2.3 % (median 2 levels, median 6.4 m, max 38.4 m) |
| Height spread | 0-6 m: 9, 6-12 m: 30, 12-20 m: 4, 20-40 m: 6, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (1 % tagged) | gabled 100 % |
| Building types | residential 38.6 %, apartments 23.4 %, yes 18.1 %, industrial 10.8 %, commercial 1.5 %, detached 1.5 %, garages 0.9 %, kindergarten 0.9 % |
| Materials / colours | – |
| Roads | 86.8 km, 6.9 km/km² (main roads 1.59 km/km²) |
| Rail | – |
| Land use | unmapped 60.6 %, residential 16.4 %, industrial 7.7 %, bare 6.4 %, park 4.7 %, water 1.4 %, civic 1 % |
| Platforms / canopies / landmarks | 0 / 0 / 85 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 255 | 0.07 | 1.2 % | 39.6 % | 3,567 | 12 |
| B 0.5–2 km massing | 1,888 | 0.54 | 2.4 % | 3 % | 24,295 | 14 |
| C 2–5 km tiles (seen tiles only) | 335 | 0.10 | 5.4 % | 0 % | 0 | 8 |
| **Total** | | | | | **27,862** (4.6 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 0 km of main road and 0 km of main line within 10 km; land use unmapped 96.6 %, bare 2.1 %, water 0.9 %, park 0.3 %, scrub 0.1 %.

Far landmarks: Ukkusissat (peak, 4.2 km); Nuuk Air Traffic Control Tower (tower, 2.6 km); VVQ (tower, 2.8 km); Quassussuaq (peak, 4.0 km).

## Gaps in OSM

- No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.
- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.
- 60.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only nuuk-greenland`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/nuuk-greenland.json](osm/nuuk-greenland.json), [ring B massing](osm/nuuk-greenland.massing.json.gz).
