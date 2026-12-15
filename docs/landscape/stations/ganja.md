# 026 · Ganja

Azerbaijan · region `caucasus` · tier regional · style `granite-terminal` · platform right in game · travel bearing 103.9° (osm main-line axis within 450 m)

OSM station: [Gəncə (node/3072419334)](https://www.openstreetmap.org/node/3072419334) at 40.714271, 46.36716; name-match, 768 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.714271/46.36716)

![2 km OSM map of Ganja](maps/ganja.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 12 m along): about 92 m along the track × 30 m deep, footprint 1,980 m², 3 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 3 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 4 buildings, median 6.4 m (apartments, yes); right: 8 buildings, median 6.4 m (yes, apartments).
- **Road pattern**: 13.2 km of road per km² (town streets); main roads near the station: Heydər Əliyev, Zülfü Hacıyev, Atatürk prospekti, Azərbaycan, Tbilisi.
- **Far ring (2–5 km)**: 2.3 % of its buildings are seen from the track (38 of 373 tiles); the far skyline rises above the near one in 25 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; highest terrain silhouette 1.68° at bearing 206°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,959 (308) |
| Building cover | 5.1 % |
| Height or levels tagged | 91.3 % (median 1 levels, median 3.2 m, max 38.4 m) |
| Height spread | 0-6 m: 1464, 6-12 m: 204, 12-20 m: 110, 20-40 m: 10, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (73.8 % tagged) | hipped 56.2 %, gabled 39.9 %, side_hipped 3.4 %, flat 0.2 %, hipped-and-gabled 0.1 %, mansard 0.1 % |
| Building types | detached 59.8 %, yes 19.5 %, apartments 10.1 %, semidetached_house 7.1 %, garages 1 %, school 0.6 %, industrial 0.5 %, hospital 0.3 % |
| Materials / colours | limestone (57), brick (15), concrete (9), wood (1) |
| Roads | 165.7 km, 13.2 km/km² (main roads 1.56 km/km²) |
| Rail | rail:spur 15.09 km, rail:siding 12.25 km, rail 8.14 km, rail:yard 0.09 km, rail:crossover 0.05 km |
| Land use | residential 78.7 %, unmapped 11.5 %, industrial 4 %, forest 2.1 %, park 1.8 %, civic 1.1 %, farmland 0.5 % |
| Platforms / canopies / landmarks | 3 / 0 / 5 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 308 | 0.08 | 97.4 % | 25 % | 5,204 | 12 |
| B 0.5–2 km massing | 1,651 | 0.56 | 90.1 % | 14.2 % | 17,911 | 14 |
| C 2–5 km tiles (seen tiles only) | 3,216 | 2.12 | 77.8 % | 2.3 % | 1,060 | 8 |
| **Total** | | | | | **24,175** (4 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0, 1000 m along the track (no surface track at -2000, -1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 98.6 km of main road and 52.9 km of main line within 10 km; land use unmapped 61.4 %, residential 28.6 %, farmland 4.8 %, industrial 1.5 %, park 1.1 %.

Far landmarks: Zəfər Tağı (memorial, 4.2 km); Aleksandr Nevski kilsəsi (attraction, 4.0 km); Şah Abbas Məscidi (worship:muslim, 4.1 km); tower (tower, 4.1 km); tower (tower, 4.1 km); tower (tower, 4.2 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only ganja`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/ganja.json](osm/ganja.json), [ring B massing](osm/ganja.massing.json.gz).
