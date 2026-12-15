# 185 · Calais-Fréthun

France · region `france` · tier regional · style `paris-vault` · platform left in game · travel bearing 157.1° (osm main-line axis within 450 m)

OSM station: [Calais - Fréthun (node/8019855985)](https://www.openstreetmap.org/node/8019855985) at 50.901912, 1.81144; name-match, 235 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/50.901912/1.81144)

![2 km OSM map of Calais-Fréthun](maps/calais-frethun.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 39 m along): about 68 m along the track × 20 m deep, footprint 1,308 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 3 platform features within 800 m (0 tagged covered or sheltered), 1 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 6 buildings, median 5 m (service, yes); right: 5 buildings, median 8 m (yes).
- **Road pattern**: 6.3 km of road per km² (sparse, rural); main roads near the station: Rue Principale, Route Départementale 246.
- **Landmarks**: Église Sainte-Marguerite (worship:christian, 1302 m); Église Sainte-Marguerite (worship:christian, 1306 m); Mairie de Saint-Tricat (building:civic, 1638 m); Mairie de Saint-Tricat (building:civic, 1647 m).
- **Far ring (2–5 km)**: 26.8 % of its buildings are seen from the track (375 of 465 tiles); the far skyline rises above the near one in 103 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 5 of 5 buildings of 40 m and taller are seen from the track; landmarks Phare de Calais (24°, 7.2 km), Tour du guet (23°, 6.9 km), Église Notre-Dame-des-Armées (28°, 5.1 km), memorial (131°, 5.5 km); highest terrain silhouette 1.35° at bearing 198°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 1,476 (245) |
| Building cover | 1.3 % |
| Height or levels tagged | 0.3 % (median 1 levels, median 3.2 m, max 3.2 m) |
| Height spread | 0-6 m: 5, 6-12 m: 0, 12-20 m: 0, 20-40 m: 0, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.1 % tagged) | gabled 100 % |
| Building types | yes 80.8 %, house 10.2 %, shed 4.1 %, terrace 1.9 %, industrial 0.7 %, detached 0.6 %, garage 0.6 %, service 0.4 % |
| Materials / colours | – |
| Roads | 78.7 km, 6.3 km/km² (main roads 1.55 km/km²) |
| Rail | rail 34.8 km, rail:yard 11.05 km, rail:siding 3.11 km, rail:crossover 1.11 km |
| Land use | farmland 69.9 %, unmapped 9.1 %, residential 8.1 %, railway 5.7 %, park 2.5 %, forest 1.9 %, industrial 1.2 % |
| Platforms / canopies / landmarks | 3 / 1 / 10 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 245 | 0.02 | 0.8 % | 63.3 % | 3,646 | 12 |
| B 0.5–2 km massing | 1,231 | 0.14 | 0.2 % | 53.4 % | 14,083 | 13 |
| C 2–5 km tiles (seen tiles only) | 10,978 | 1.46 | 9.2 % | 26.8 % | 12,520 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 5 | 0.00 | 100 % | 100 % | 50 | 1 |
| **Total** | | | | | **30,299** (5 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 134.5 km of main road and 166.6 km of main line within 10 km; land use farmland 44.1 %, unmapped 22.3 %, residential 8.5 %, forest 7 %, water 5.3 %.

Far landmarks: Église Saint-Pierre (worship:christian, 3.0 km); moulin Michel (windmill, 3.0 km); Église Notre-Dame de la Nativité (worship:christian, 3.2 km); Cité Europe (building:retail, 3.4 km); Église Saint-Martin (worship:christian, 3.4 km); Église de l'Assomption (worship:christian, 3.6 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 0 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only calais-frethun`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/calais-frethun.json](osm/calais-frethun.json), [ring B massing](osm/calais-frethun.massing.json.gz).
