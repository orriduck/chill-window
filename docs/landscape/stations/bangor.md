# 165 · Bangor

USA · region `maritimes` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 46.5° (osm main-line axis within 450 m)

OSM station: [Bangor Area Transit Center (way/1361008498)](https://www.openstreetmap.org/way/1361008498) at 44.799743, -68.771034; nearest-train-station, 86 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/44.799743/-68.771034)

![2 km OSM map of Bangor](maps/bangor.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 0 m along): about 18 m along the track × 22 m deep, footprint 213 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 4 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 22 buildings, median 8 m (yes, roof); right: 7 buildings, median 8 m (yes, roof).
- **Road pattern**: 16 km of road per km² (town streets); main roads near the station: Harlow Street, Wilson Street, Oak Street, Summer Street, Exchange Street.
- **Landmarks**: Adams-Pickering Block (building:yes, 115 m); Adams-Pickering Block (building:yes, 128 m); Bangor House (building:yes, 206 m); Bangor House (building:yes, 228 m).
- **Water**: Penobscot River, Kenduskeag Stream.
- **Far ring (2–5 km)**: 0.9 % of its buildings are seen from the track (21 of 526 tiles); the far skyline rises above the near one in 18 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Buck Hill (39°, 7.8 km), Orrington Pound (209°, 7.8 km), Copeland Hill (142°, 8.7 km), Coffey Hill (65°, 9.3 km); highest terrain silhouette 3.12° at bearing 286°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 6,239 (249) |
| Building cover | 9.1 % |
| Height or levels tagged | 0.7 % (median 3 levels, median 12.8 m, max 35.8 m) |
| Height spread | 0-6 m: 6, 6-12 m: 14, 12-20 m: 18, 20-40 m: 3, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 79.8 %, residential 7.1 %, house 5.8 %, detached 3.1 %, apartments 1 %, garage 0.9 %, commercial 0.6 %, house;detached 0.3 % |
| Materials / colours | – |
| Roads | 201 km, 16 km/km² (main roads 3.73 km/km²) |
| Rail | rail 6.89 km, disused 1.25 km, rail:siding 1.08 km, rail:yard 0.75 km, rail:spur 0.35 km |
| Land use | residential 51.8 %, unmapped 20.6 %, water 8 %, park 7.9 %, industrial 3.3 %, civic 2.8 %, forest 1.8 % |
| Platforms / canopies / landmarks | 0 / 4 / 84 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 249 | 0.13 | 11.6 % | 36.1 % | 4,428 | 12 |
| B 0.5–2 km massing | 5,990 | 1.02 | 0.2 % | 4.6 % | 71,849 | 16 |
| C 2–5 km tiles (seen tiles only) | 4,698 | 1.80 | 0.4 % | 0.9 % | 520 | 8 |
| **Total** | | | | | **76,797** (12.6 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000 m along the track (no surface track at -2000, -1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 159.2 km of main road and 49.6 km of main line within 10 km; land use unmapped 81.8 %, forest 6.4 %, water 3.4 %, park 3.1 %, scrub 1.8 %.

Far landmarks: building:school (building:school, 2.5 km); Dorothea Dix Psychiatric Center (worship:?, 3.1 km); Bangor Mall Cinemas 10 (attraction, 3.4 km); New England School of Communications (building:college, 3.7 km); Bangor Mall (building:retail, 3.9 km); Bangor Tower (tower, 4.5 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- No platforms mapped within 800 m.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only bangor`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/bangor.json](osm/bangor.json), [ring B massing](osm/bangor.massing.json.gz).
