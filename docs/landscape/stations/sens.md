# 189 · Sens

France · region `france` · tier regional · style `paris-vault` · platform right in game · travel bearing 176.9° (osm main-line axis within 450 m)

OSM station: [Sens (node/3656710082)](https://www.openstreetmap.org/node/3656710082) at 48.197896, 3.267525; name-match, 297 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/48.197896/3.267525)

![2 km OSM map of Sens](maps/sens.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 2 m along): about 40 m along the track × 10 m deep, footprint 290 m², 1 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 5 platform features within 800 m (5 tagged covered or sheltered), 5 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 47 buildings, median 8 m (yes, apartments); right: 13 buildings, median 7 m (yes, roof).
- **Road pattern**: 14.7 km of road per km² (town streets); main roads near the station: Avenue de la Paix, Pont au Diable, Rond-Point de l'Armée Patton, Rue Émile Zola, Avenue Vauban.
- **Landmarks**: Église Saint-Maurice (worship:christian, 598 m); Église Saint-Maurice (worship:christian, 613 m); Immeuble de rapport Art Nouveau (building, 756 m); Immeuble de rapport Art Nouveau (building, 766 m).
- **Water**: L'Yonne, La Ballastière, Ruisseau de Monsalé.
- **Far ring (2–5 km)**: 5.7 % of its buildings are seen from the track (132 of 488 tiles); the far skyline rises above the near one in 8 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Église Saint-Martin (208°, 5.1 km), memorial (234°, 6.0 km), Église Saint-Martin (114°, 6.0 km), memorial (114°, 6.0 km); highest terrain silhouette 7.61° at bearing 272°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 10,490 (990) |
| Building cover | 11 % |
| Height or levels tagged | 2 % (median 2 levels, median 7 m, max 58 m) |
| Height spread | 0-6 m: 52, 6-12 m: 99, 12-20 m: 48, 20-40 m: 15, 40-80 m: 1, 80+ m: 0 |
| Roof shapes (0.7 % tagged) | gabled 62.2 %, hipped 17.6 %, flat 9.5 %, skillion 4.1 %, round 2.7 %, dome 1.4 % |
| Building types | yes 92.9 %, apartments 0.9 %, house 0.9 %, detached 0.8 %, roof 0.6 %, garages 0.6 %, retail 0.5 %, terrace 0.4 % |
| Materials / colours | glass (6), stone (3), brick (1), #F5DD92 (2), #fdebd0 (1), #fcf3cf (1), #842e1b (1), white (1) |
| Roads | 185 km, 14.7 km/km² (main roads 2.46 km/km²) |
| Rail | rail 17.48 km, rail:siding 10.44 km, rail:spur 3.17 km, rail:yard 2.23 km, disused 1.38 km |
| Land use | residential 37.4 %, farmland 15.1 %, forest 10.5 %, industrial 8.1 %, scrub 7.9 %, water 5.2 %, park 4.3 % |
| Platforms / canopies / landmarks | 5 / 5 / 93 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 990 | 0.12 | 3.4 % | 20.2 % | 14,299 | 12 |
| B 0.5–2 km massing | 9,500 | 1.27 | 1.9 % | 9.2 % | 110,456 | 15 |
| C 2–5 km tiles (seen tiles only) | 13,024 | 2.09 | 2 % | 5.7 % | 4,630 | 8 |
| **Total** | | | | | **129,385** (21.2 % of the 610,000 headroom) | **35** (15.9 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000 m along the track (no surface track at 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 130.5 km of main road and 122.8 km of main line within 10 km; land use farmland 61.3 %, forest 25.2 %, residential 6.6 %, unmapped 2.1 %, water 2.1 %.

Far landmarks: Korian Villa d'Azon (worship:?, 2.1 km); Carrefour (building:commercial, 2.9 km); Résidence de l'Étoile (worship:?, 2.1 km); Église Saint-Savinien (worship:christian, 2.4 km); Monument aux morts (memorial, 2.5 km); Église Sainte-Florence (worship:christian, 2.5 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only sens`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/sens.json](osm/sens.json), [ring B massing](osm/sens.massing.json.gz).
