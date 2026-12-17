# 027 · Kurdamir

Azerbaijan · region `caucasus` · tier regional · style `granite-terminal` · platform left in game · travel bearing 120.3° (osm main-line axis within 450 m)

OSM station: [Kürdǝmir Stansiyası (node/8893256424)](https://www.openstreetmap.org/node/8893256424) at 40.345387, 48.145815; nearest-train-station, 1343 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/40.345387/48.145815)

![2 km OSM map of Kurdamir](maps/kurdamir.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -3 m along): about 50 m along the track × 25 m deep, footprint 957 m², 2 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 7 buildings, median 3.2 m (yes); right: 0 buildings, median – m (none).
- **Road pattern**: 12.6 km of road per km² (town streets); main roads near the station: Heydər Əliyev küç., Aşıq Əhməd küç., İsmət Qayıbov küç., Rəsulzadə küç., Zərdabi küç..
- **Far ring (2–5 km)**: 64.2 % of its buildings are seen from the track (30 of 38 tiles); the far skyline rises above the near one in 17 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 298 (39) |
| Building cover | 1.7 % |
| Height or levels tagged | 47 % (median 1 levels, median 3.2 m, max 16 m) |
| Height spread | 0-6 m: 76, 6-12 m: 60, 12-20 m: 4, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 84.9 %, retail 6.4 %, hospital 2.7 %, school 2 %, industrial 1.3 %, manufacture 1 %, kindergarten 0.7 %, train_station 0.3 % |
| Materials / colours | – |
| Roads | 158.6 km, 12.6 km/km² (main roads 1.66 km/km²) |
| Rail | rail 8.01 km, rail:siding 4.06 km, rail:spur 4.04 km, rail:yard 0.27 km |
| Land use | residential 76 %, unmapped 15.9 %, industrial 3 %, civic 1.6 %, cemetery 1.4 %, park 1.3 %, farmland 0.4 % |
| Platforms / canopies / landmarks | 0 / 0 / 10 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 39 | 0.02 | 56.4 % | 100 % | 464 | 12 |
| B 0.5–2 km massing | 259 | 0.19 | 45.6 % | 85.3 % | 3,259 | 12 |
| C 2–5 km tiles (seen tiles only) | 67 | 0.12 | 91 % | 64.2 % | 520 | 8 |
| **Total** | | | | | **4,243** (0.7 % of the 610,000 headroom) | **32** (14.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 1000, 0 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 64.4 km of main road and 40 km of main line within 10 km; land use unmapped 53.2 %, farmland 41.8 %, residential 3.8 %, water 0.7 %, civic 0.3 %.

Far landmarks: Rabitə Qulləsi (tower, 2.7 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- No platforms mapped within 800 m.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only kurdamir`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/kurdamir.json](osm/kurdamir.json), [ring B massing](osm/kurdamir.massing.json.gz).
