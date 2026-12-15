# 046 · Hami (哈密站)

China · region `hexi-desert` · tier regional · style `cn-hsr-canopy` · platform right in game · travel bearing 126.4° (osm main-line axis within 450 m)

OSM station: [哈密 قۇمۇل (node/7276635778)](https://www.openstreetmap.org/node/7276635778) at 42.84844, 93.504649; name-match, 1035 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.84844/93.504649)

![2 km OSM map of Hami](maps/hami.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -20 m along): about 112 m along the track × 46 m deep, footprint 5,035 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 10 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 2 buildings, median 15 m (apartments, yes).
- **Road pattern**: 7.2 km of road per km² (sparse, rural); main roads near the station: 天马路, 复兴北路, 天山北路, 前进东路, 前进大道.
- **Far ring (2–5 km)**: 37.1 % of its buildings are seen from the track (166 of 235 tiles); the far skyline rises above the near one in 41 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 514 (27) |
| Building cover | 3.7 % |
| Height or levels tagged | 57 % (median 1 levels, median 3.2 m, max 60 m) |
| Height spread | 0-6 m: 286, 6-12 m: 0, 12-20 m: 2, 20-40 m: 2, 40-80 m: 3, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 99.2 %, residential 0.2 %, apartments 0.2 %, train_station 0.2 %, roof 0.2 % |
| Materials / colours | – |
| Roads | 90.9 km, 7.2 km/km² (main roads 3.4 km/km²) |
| Rail | rail:siding 17.07 km, rail:spur 16.22 km, rail 13.89 km, rail:yard 7.57 km, disused:spur 4.37 km |
| Land use | unmapped 61.3 %, residential 21.7 %, industrial 6.9 %, railway 3.5 %, civic 2.3 %, park 2.1 %, commercial 1.9 % |
| Platforms / canopies / landmarks | 10 / 0 / 8 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 27 | 0.05 | 0 % | 88.9 % | 276 | 12 |
| B 0.5–2 km massing | 487 | 0.42 | 60.2 % | 64.7 % | 5,422 | 12 |
| C 2–5 km tiles (seen tiles only) | 1,607 | 1.18 | 77.3 % | 37.1 % | 5,090 | 8 |
| **Total** | | | | | **10,788** (1.8 % of the 610,000 headroom) | **32** (14.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 122.1 km of main road and 118.6 km of main line within 10 km; land use unmapped 86.5 %, farmland 7.3 %, residential 3.2 %, commercial 1 %, industrial 0.7 %.

Far landmarks: 哈密回王陵 (museum, 4.4 km); chimney (chimney, 2.4 km); chimney (chimney, 2.5 km); chimney (chimney, 2.5 km); tower (tower, 3.4 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Roof shape tagged on only 0 % of buildings.
- 61.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only hami`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/hami.json](osm/hami.json), [ring B massing](osm/hami.massing.json.gz).
