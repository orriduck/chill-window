# 106 · Denali Park Halt

USA · region `subarctic-wild` · tier halt · style `alpine-halt` · platform right in game · travel bearing 182.7° (osm main-line axis within 450 m)

OSM station: [Denali (node/7165156314)](https://www.openstreetmap.org/node/7165156314) at 63.730576, -148.91342; name-match, 1154 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/63.730576/-148.91342)

![2 km OSM map of Denali Park Halt](maps/denali-park-halt.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 1 m along): about 30 m along the track × 11 m deep, footprint 300 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 10 buildings, median 8 m (yes, toilets).
- **Road pattern**: 2.4 km of road per km² (sparse, rural); main roads near the station: Denali Park Road.
- **Landmarks**: Denali Station (building:train_station, 9 m); Denali Station (building:train_station, 14 m); Resting Grizzly (artwork, 167 m).
- **Water**: Riley Creek, Nenana River, Horseshoe Lake.
- **Far ring (2–5 km)**: 35.8 % of its buildings are seen from the track (5 of 14 tiles); the far skyline rises above the near one in 18 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Mount Healy (315°, 6.7 km), Sugar Loaf Mountain (30°, 8.0 km), Mount Fellows (108°, 8.3 km); highest terrain silhouette 12.58° at bearing 304°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 286 (26) |
| Building cover | 0.4 % |
| Height or levels tagged | 1.7 % (median 1 levels, median 4.8 m, max 6.4 m) |
| Height spread | 0-6 m: 3, 6-12 m: 2, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 75.5 %, hotel 10.5 %, retail 7.7 %, toilets 2.1 %, roof 1.4 %, office 0.7 %, service 0.7 %, civic 0.3 % |
| Materials / colours | – |
| Roads | 30.1 km, 2.4 km/km² (main roads 0.71 km/km²) |
| Rail | rail 4.27 km, rail:siding 0.91 km |
| Land use | unmapped 74.3 %, park 20.3 %, water 5 %, parking 0.4 % |
| Platforms / canopies / landmarks | 1 / 1 / 28 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 26 | 0.01 | 11.5 % | 61.5 % | 395 | 12 |
| B 0.5–2 km massing | 260 | 0.05 | 0.8 % | 86.9 % | 3,062 | 8 |
| C 2–5 km tiles (seen tiles only) | 204 | 0.03 | 0 % | 35.8 % | 200 | 8 |
| **Total** | | | | | **3,657** (0.6 % of the 610,000 headroom) | **28** (12.7 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0 m along the track (no surface track at 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 22.6 km of main road and 22.6 km of main line within 10 km; land use park 51 %, unmapped 47.4 %, water 1.5 %, civic 0 %, parking 0 %.

Far landmarks: Mt. Healy Overlook (peak, 2.3 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.
- 74.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only denali-park-halt`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/denali-park-halt.json](osm/denali-park-halt.json), [ring B massing](osm/denali-park-halt.massing.json.gz).
