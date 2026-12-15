# 154 · Erie

USA · region `great-lakes` · tier regional · style `na-brick-hub` · platform right in game · travel bearing 67.8° (osm main-line axis within 450 m)

OSM station: [Erie (node/8051938615)](https://www.openstreetmap.org/node/8051938615) at 42.120561, -80.082054; name-match, 181 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/42.120561/-80.082054)

![2 km OSM map of Erie](maps/erie.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -40 m along): about 200 m along the track × 36 m deep, footprint 4,783 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 2 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 2 buildings, median 8 m (yes); right: 0 buildings, median – m (none).
- **Road pattern**: 24.4 km of road per km² (dense urban grid); main roads near the station: West 12th Street, West 18th Street, East 18th Street, Peach Street, West 10th Street.
- **Landmarks**:  (building:yes, 482 m);  (building:yes, 490 m); Saint Peter Cathedral Church (worship:christian, 584 m); Primera Iglesia Ebenezer Church (worship:christian, 615 m).
- **Water**: Mill Creek, Mill Creek Tube, Sigsbee Reservoir.
- **Far ring (2–5 km)**: 6.1 % of its buildings are seen from the track (188 of 718 tiles); the far skyline rises above the near one in 62 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Sommerheim Park Archaeological District (262°, 5.2 km), Our Lady of Peace (217°, 5.4 km), Presque Isle Lighthouse (331°, 5.7 km), Millcreek Mall (194°, 5.7 km); highest terrain silhouette 1.38° at bearing 132°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 7,406 (262) |
| Building cover | 14.5 % |
| Height or levels tagged | 0.7 % (median 2 levels, median 6.4 m, max 44.8 m) |
| Height spread | 0-6 m: 10, 6-12 m: 40, 12-20 m: 1, 20-40 m: 0, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (0.6 % tagged) | gabled 91.5 %, hipped 6.4 %, flat 2.1 % |
| Building types | yes 89.7 %, house 7.5 %, commercial 0.8 %, residential 0.5 %, garage 0.5 %, parking 0.2 %, church 0.2 %, dormitory 0.1 % |
| Materials / colours | – |
| Roads | 306.7 km, 24.4 km/km² (main roads 5.11 km/km²) |
| Rail | rail 12.77 km, rail:siding 8.31 km, rail:yard 1.54 km, rail:spur 0.72 km, disused:spur 0.57 km |
| Land use | unmapped 86.2 %, park 5.1 %, cemetery 2.4 %, civic 2.2 %, water 1.9 %, parking 0.8 %, industrial 0.8 % |
| Platforms / canopies / landmarks | 2 / 0 / 129 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 262 | 0.18 | 0 % | 31.3 % | 5,323 | 12 |
| B 0.5–2 km massing | 7,144 | 1.66 | 0.7 % | 17.9 % | 85,414 | 16 |
| C 2–5 km tiles (seen tiles only) | 19,962 | 3.85 | 6.3 % | 6.1 % | 7,090 | 8 |
| **Total** | | | | | **97,827** (16 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 156.6 km of main road and 85.9 km of main line within 10 km; land use water 41.9 %, unmapped 36.6 %, forest 10.8 %, park 3.7 %, residential 2.3 %.

Far landmarks: Bayfront Convention Center (worship:?, 2.1 km); General Anthony Wayne Blockhouse (building, 2.3 km); Erie Zoo (zoo, 2.6 km); Erie Land Light (lighthouse, 3.1 km); Perry Monument (monument, 3.9 km); Erie Harbor North Pier Light (lighthouse, 4.1 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.
- 86.2 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only erie`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/erie.json](osm/erie.json), [ring B massing](osm/erie.massing.json.gz).
