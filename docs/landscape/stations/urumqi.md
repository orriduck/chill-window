# 044 · Ürümqi (乌鲁木齐站)

China · region `hexi-desert` · tier hub · style `cn-hsr-canopy` · platform right in game · travel bearing 126.2° (osm main-line axis within 450 m)

OSM station: [乌鲁木齐 ئۈرۈمچى (node/2987146433)](https://www.openstreetmap.org/node/2987146433) at 43.839412, 87.526205; name-match, 1090 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/43.839412/87.526205)

![2 km OSM map of Ürümqi](maps/urumqi.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -51 m along): about 378 m along the track × 202 m deep, footprint 16,441 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 9 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 3 buildings, median 12 m (train_station).
- **Road pattern**: 13 km of road per km² (town streets); main roads near the station: 莲湖路, 万寿山街, 荣盛五街, 卫星路, 卫星路隧道.
- **Water**: 九家湾水库.
- **Far ring (2–5 km)**: 4.6 % of its buildings are seen from the track (92 of 627 tiles); the far skyline rises above the near one in 71 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 55 of 169 buildings of 40 m and taller are seen from the track; landmarks 新疆维吾尔自治区博物馆 (118°, 5.0 km), 红山塔 (122°, 6.9 km), 乌鲁木齐图书馆 ئۈرۈمچى شەھەرلىك كۇتۇپخانا‎ (107°, 7.0 km), 丹凤朝阳阁 (126°, 7.5 km); highest terrain silhouette 3.79° at bearing 214°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 627 (18) |
| Building cover | 7 % |
| Height or levels tagged | 62.4 % (median 1 levels, median 3.2 m, max 147.2 m) |
| Height spread | 0-6 m: 368, 6-12 m: 5, 12-20 m: 4, 20-40 m: 9, 40-80 m: 4, 80+ m: 1 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 87.1 %, apartments 8.5 %, residential 2.6 %, train_station 1.1 %, school 0.2 %, commercial 0.2 %, roof 0.2 %, transportation 0.2 % |
| Materials / colours | – |
| Roads | 163.4 km, 13 km/km² (main roads 9.07 km/km²) |
| Rail | rail:siding 27.39 km, rail 13.29 km, construction 4.53 km, subway 4.27 km, rail:crossover 0.63 km |
| Land use | unmapped 70.6 %, residential 10.9 %, forest 9.4 %, park 4.2 %, construction 1.7 %, industrial 1.4 %, parking 0.6 % |
| Platforms / canopies / landmarks | 9 / 0 / 17 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 18 | 0.18 | 33.3 % | 55.6 % | 534 | 12 |
| B 0.5–2 km massing | 609 | 0.70 | 63.2 % | 23 % | 6,576 | 15 |
| C 2–5 km tiles (seen tiles only) | 5,339 | 4.77 | 80.7 % | 4.6 % | 3,350 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 169 | 0.13 | 100 % | 32.5 % | 550 | 1 |
| **Total** | | | | | **11,010** (1.8 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 631.3 km of main road and 111.8 km of main line within 10 km; land use unmapped 66.4 %, residential 11.7 %, industrial 4.7 %, civic 4.6 %, forest 3.8 %.

Far landmarks: 新疆维吾尔自治区博物馆 (museum, 5.0 km); 丽致酒店 (hotel, 4.4 km); building:yes (building:yes, 3.1 km); building:yes (building:yes, 3.1 km); building:yes (building:yes, 3.1 km); building:yes (building:yes, 3.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Roof shape tagged on only 0 % of buildings.
- 70.6 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only urumqi`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/urumqi.json](osm/urumqi.json), [ring B massing](osm/urumqi.massing.json.gz).
