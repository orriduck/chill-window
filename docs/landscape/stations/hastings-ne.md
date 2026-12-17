# 145 · Hastings

USA · region `great-plains` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 86.8° (osm main-line axis within 450 m)

OSM station: [Hastings (node/1539006515)](https://www.openstreetmap.org/node/1539006515) at 40.584117, -98.387635; name-match, 499 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.584117/-98.387635)

![2 km OSM map of Hastings](maps/hastings-ne.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -4 m along): about 78 m along the track × 42 m deep, footprint 1,815 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 9 buildings, median 8 m (yes, retail); right: 1 buildings, median 8 m (yes).
- **Road pattern**: 15.8 km of road per km² (town streets); main roads near the station: South Colorado Avenue, North Burlington Avenue, West A Street, West 3rd Street, North Colorado Avenue.
- **Landmarks**: Rivoli 3 Theatre (building:yes, 148 m); Rivoli 3 Theatre (building:yes, 154 m); Hastings Museum & Super Screen Theater (museum, 1815 m); Hastings Museum & Super Screen Theater (museum, 1818 m).
- **Water**: Heartwell Lake.
- **Far ring (2–5 km)**: 21.7 % of its buildings are seen from the track (84 of 176 tiles); the far skyline rises above the near one in 22 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 695 (133) |
| Building cover | 3.4 % |
| Height or levels tagged | 0 % (median – levels, median – m, max – m) |
| Height spread | 0-6 m: 0, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 87.8 %, house 7.2 %, industrial 1.6 %, roof 1 %, retail 0.6 %, church 0.6 %, commercial 0.6 %, school 0.4 % |
| Materials / colours | – |
| Roads | 198.1 km, 15.8 km/km² (main roads 3.16 km/km²) |
| Rail | rail:yard 15.64 km, rail 5.77 km, rail:siding 4.39 km, rail:spur 2.18 km |
| Land use | residential 50.6 %, unmapped 34.9 %, park 4.2 %, commercial 3.3 %, civic 2.9 %, industrial 2.4 %, railway 1 % |
| Platforms / canopies / landmarks | 1 / 0 / 43 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 133 | 0.12 | 0 % | 51.1 % | 1,984 | 12 |
| B 0.5–2 km massing | 562 | 0.32 | 0 % | 46.8 % | 6,622 | 14 |
| C 2–5 km tiles (seen tiles only) | 904 | 0.59 | 0 % | 21.7 % | 2,250 | 8 |
| **Total** | | | | | **10,856** (1.8 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 2000 m along the track (no surface track at 1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 51.4 km of main road and 88.7 km of main line within 10 km; land use unmapped 94.2 %, civic 2.1 %, farmland 1.5 %, park 0.8 %, industrial 0.7 %.

Far landmarks: Chatauqua Pavilion (attraction, 2.1 km); KICS-AM (Hastings) (tower, 2.5 km); KEZH-FM (Hastings) (tower, 2.5 km); chimney (chimney, 2.7 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only hastings-ne`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/hastings-ne.json](osm/hastings-ne.json), [ring B massing](osm/hastings-ne.massing.json.gz).
