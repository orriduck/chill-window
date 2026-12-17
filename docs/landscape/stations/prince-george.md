# 117 · Prince George

Canada · region `canadian-rockies` · tier regional · style `na-brick-hub` · platform left in game · travel bearing 116.2° (osm main-line axis within 450 m)

OSM station: [Prince George (node/55154884)](https://www.openstreetmap.org/node/55154884) at 53.919124, -122.744045; name-match, 1087 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/53.919124/-122.744045)

![2 km OSM map of Prince George](maps/prince-george.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -20 m along): about 50 m along the track × 19 m deep, footprint 946 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 1 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 19 buildings, median 8 m (yes, retail).
- **Road pattern**: 11.5 km of road per km² (town streets); main roads near the station: 1st Avenue, 4th Avenue, Dominion Street, Queensway, 2nd Avenue.
- **Landmarks**: Kopar Memorial Arena (building:yes, 738 m); Prince George Convention and Civic Centre (building:yes, 777 m); Kopar Memorial Arena (building:yes, 781 m); Railway & Forestry Museum (museum, 818 m).
- **Water**: Nechako River, Hudsons Bay Slough, Fraser River.
- **Far ring (2–5 km)**: 5.1 % of its buildings are seen from the track (109 of 516 tiles); the far skyline rises above the near one in 72 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Kelly Road Secondary School (336°, 9.6 km), Cranbrook Hill (265°, 5.2 km), Cranbrook Hill (298°, 7.1 km); highest terrain silhouette 4.41° at bearing 340°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,401 (207) |
| Building cover | 7.6 % |
| Height or levels tagged | 2.5 % (median 2 levels, median 6.4 m, max 38.4 m) |
| Height spread | 0-6 m: 42, 6-12 m: 32, 12-20 m: 8, 20-40 m: 4, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0 % tagged) | – |
| Building types | yes 89.5 %, detached 2.9 %, retail 1.9 %, industrial 1.1 %, house 0.9 %, apartments 0.8 %, commercial 0.6 %, static_caravan 0.5 % |
| Materials / colours | – |
| Roads | 144.4 km, 11.5 km/km² (main roads 3.24 km/km²) |
| Rail | rail:yard 50.64 km, rail 6.05 km, rail:spur 4.45 km, rail:siding 3.52 km, preserved 1.53 km |
| Land use | unmapped 22.7 %, residential 22.2 %, water 13.7 %, park 13.4 %, industrial 10.1 %, commercial 8.3 %, railway 4.3 % |
| Platforms / canopies / landmarks | 1 / 0 / 48 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 207 | 0.13 | 6.3 % | 32.4 % | 2,651 | 12 |
| B 0.5–2 km massing | 3,194 | 0.81 | 2.3 % | 14.5 % | 40,688 | 15 |
| C 2–5 km tiles (seen tiles only) | 11,384 | 2.70 | 0.9 % | 5.1 % | 3,500 | 8 |
| **Total** | | | | | **46,839** (7.7 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 91.9 km of main road and 52.5 km of main line within 10 km; land use forest 48.1 %, unmapped 32.5 %, water 6.3 %, residential 6 %, industrial 3.1 %.

Far landmarks: CN Centre (building:stadium, 4.1 km); D. P. Todd Secondary School (building:school, 4.5 km); tower (tower, 2.3 km); Carney Hill (peak, 2.7 km); chimney (chimney, 3.1 km); chimney (chimney, 3.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 3 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only prince-george`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/prince-george.json](osm/prince-george.json), [ring B massing](osm/prince-george.massing.json.gz).
