# 030 · Beyneu

Kazakhstan · region `kazakh-steppe` · tier regional · style `granite-terminal` · platform right in game · travel bearing 328.6° (osm main-line axis within 450 m)

OSM station: [Бейнеу (node/4064729697)](https://www.openstreetmap.org/node/4064729697) at 45.32211, 55.196622; name-match, 353 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/45.32211/55.196622)

![2 km OSM map of Beyneu](maps/beyneu.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -23 m along): about 64 m along the track × 25 m deep, footprint 819 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 24 buildings, median 8 m (yes); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 6.1 km of road per km² (sparse, rural); main roads near the station: Бейбарыса, Бейімбет Майлин, Досан Тажиев.
- **Far ring (2–5 km)**: 2.5 % of its buildings are seen from the track (38 of 255 tiles); the far skyline rises above the near one in 10 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,137 (168) |
| Building cover | 7.9 % |
| Height or levels tagged | 0.7 % (median 2 levels, median 6.4 m, max 9.6 m) |
| Height spread | 0-6 m: 6, 6-12 m: 17, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | house 67.5 %, yes 29.5 %, retail 1.3 %, apartments 0.5 %, commercial 0.3 %, school 0.3 %, residential 0.1 %, garage 0.1 % |
| Materials / colours | – |
| Roads | 76.6 km, 6.1 km/km² (main roads 1.2 km/km²) |
| Rail | rail:yard 15.04 km, rail:siding 14.82 km, rail 7.62 km, rail:spur 0.8 km, rail:crossover 0.32 km |
| Land use | unmapped 50.3 %, residential 45.6 %, civic 1.6 %, industrial 1.4 %, commercial 0.6 %, park 0.3 %, water 0.1 % |
| Platforms / canopies / landmarks | 2 / 0 / 18 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 168 | 0.07 | 3.6 % | 28.6 % | 2,052 | 12 |
| B 0.5–2 km massing | 2,969 | 0.78 | 0.6 % | 5.3 % | 32,060 | 10 |
| C 2–5 km tiles (seen tiles only) | 5,922 | 1.62 | 0 % | 2.5 % | 1,290 | 8 |
| **Total** | | | | | **35,402** (5.8 % of the 610,000 headroom) | **30** (13.6 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0 m along the track (no surface track at 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 33.6 km of main road and 43.5 km of main line within 10 km; land use unmapped 97.3 %, residential 2.7 %, civic 0 %, water 0 %, industrial 0 %.

Far landmarks: tower (tower, 2.4 km); tower (tower, 2.5 km); tower (tower, 3.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 50.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only beyneu`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/beyneu.json](osm/beyneu.json), [ring B massing](osm/beyneu.massing.json.gz).
