# 087 · Vanino Portal

Russia · region `russian-far-east` · tier regional · style `granite-terminal` · platform left in game · travel bearing 210.2° (osm main-line axis within 450 m)

OSM station: [Ванино (node/648457851)](https://www.openstreetmap.org/node/648457851) at 49.089978, 140.266932; name-match, 505 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/49.089978/140.266932)

![2 km OSM map of Vanino Portal](maps/vanino-portal.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 9 m along): about 64 m along the track × 33 m deep, footprint 1,529 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 9 buildings, median 8 m (yes); right: 0 buildings, median – m (none).
- **Road pattern**: 7.3 km of road per km² (sparse, rural); main roads near the station: Приморский бульвар, Пионерская улица, Октябрьская улица, улица Цыганкова, Центральная улица.
- **Water**: Чистоводная.
- **Far ring (2–5 km)**: 5.9 % of its buildings are seen from the track (56 of 277 tiles); the far skyline rises above the near one in 33 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 5.01° at bearing 284°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,748 (106) |
| Building cover | 5.7 % |
| Height or levels tagged | 5.3 % (median 3 levels, median 9.6 m, max 19.2 m) |
| Height spread | 0-6 m: 9, 6-12 m: 45, 12-20 m: 38, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 90.9 %, industrial 2.3 %, apartments 1.6 %, house 1.1 %, garages 0.9 %, detached 0.8 %, warehouse 0.7 %, commercial 0.3 % |
| Materials / colours | brick (1) |
| Roads | 91.7 km, 7.3 km/km² (main roads 1.65 km/km²) |
| Rail | rail:siding 24.37 km, rail:spur 21.77 km, rail 5.26 km |
| Land use | unmapped 64.4 %, residential 13.7 %, forest 9 %, industrial 6.2 %, park 2.3 %, water 1.3 %, scrub 1.2 % |
| Platforms / canopies / landmarks | 1 / 0 / 16 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 106 | 0.07 | 11.3 % | 83 % | 1,516 | 12 |
| B 0.5–2 km massing | 1,642 | 0.64 | 4.9 % | 25 % | 18,580 | 16 |
| C 2–5 km tiles (seen tiles only) | 3,297 | 0.50 | 0.5 % | 5.9 % | 1,800 | 8 |
| **Total** | | | | | **21,896** (3.6 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000, 2000 m along the track (no surface track at -2000, -1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 13 km of main road and 41.7 km of main line within 10 km; land use unmapped 50.1 %, forest 44.8 %, industrial 1.8 %, civic 1.6 %, water 0.7 %.

Far landmarks: chimney (chimney, 3.5 km); Наб. вышка (tower, 4.6 km); КНП 925 батареи (tower, 4.7 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 5 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 64.4 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only vanino-portal`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/vanino-portal.json](osm/vanino-portal.json), [ring B massing](osm/vanino-portal.massing.json.gz).
