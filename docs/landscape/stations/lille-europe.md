# 187 · Lille Europe

France · region `france` · tier regional · style `paris-vault` · platform right in game · travel bearing 121.2° (osm main-line axis within 450 m)

OSM station: [Lille-Europe (node/8745537418)](https://www.openstreetmap.org/node/8745537418) at 50.638983, 3.075714; name-match, 323 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/50.638983/3.075714)

![2 km OSM map of Lille Europe](maps/lille-europe.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre -23 m along): about 497 m along the track × 287 m deep, footprint 25,122 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 21 platform features within 800 m (15 tagged covered or sheltered), 19 roof or canopy outlines within 600 m (roof shapes: skillion, flat, hipped, gabled). In game the platform is on the right.
- **First row (within 150 m)**: left: 8 buildings, median 12 m (yes, commercial); right: 3 buildings, median 3.2 m (yes, commercial).
- **Road pattern**: 24.8 km of road per km² (dense urban grid); main roads near the station: Boulevard Louis Pasteur, Boulevard de Leeds, Place de la Gare, Rue des Canonniers, Rue de Tournai.
- **Landmarks**: Tour de Lille (building:commercial, 30 m); Tour de Lille (building:commercial, 56 m); Les tulipes de Shangri-La (artwork, 94 m); Tour Lilleurope (building:commercial, 130 m).
- **Water**: Quai du Wault, Canal de la Tortue, Bassin du Grand Carré.
- **Far ring (2–5 km)**: 0.4 % of its buildings are seen from the track (72 of 1080 tiles); the far skyline rises above the near one in 10 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 6 buildings of 40 m and taller are seen from the track; landmarks Institut universitaire de technologie (123°, 5.1 km), IMT Nord Europe (127°, 5.2 km), Église Notre-Dame de la Nativité (114°, 5.3 km), Cité Scientifique – Professeur Gabillard (123°, 5.6 km); highest terrain silhouette 1.77° at bearing 10°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 28,867 (436) |
| Building cover | 31.3 % |
| Height or levels tagged | 12.1 % (median 2 levels, median 8 m, max 78 m) |
| Height spread | 0-6 m: 251, 6-12 m: 2363, 12-20 m: 648, 20-40 m: 204, 40-80 m: 17, 80+ m: 0 |
| Roof shapes (5.7 % tagged) | gambrel 47.4 %, gabled 23.6 %, flat 15.9 %, skillion 5.5 %, mansard 2.4 %, hipped 2.1 % |
| Building types | yes 78.1 %, house 10.1 %, apartments 5.1 %, garage 1.9 %, terrace 0.9 %, retail 0.6 %, shed 0.5 %, garages 0.5 % |
| Materials / colours | brick (958), plaster (34), stone (7), glass (4), concrete (1), #fff8e1 (6), maroon (4), lightgrey (3), white (2), beige (2) |
| Roads | 311.9 km, 24.8 km/km² (main roads 7.7 km/km²) |
| Rail | rail 39.92 km, subway 18.01 km, rail:yard 14.61 km, tram 4.91 km, rail:crossover 3.79 km |
| Land use | residential 67.1 %, park 10 %, unmapped 6 %, civic 3.9 %, parking 3.1 %, railway 2.1 %, commercial 1.6 % |
| Platforms / canopies / landmarks | 21 / 19 / 612 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 436 | 0.21 | 14.4 % | 5.5 % | 7,999 | 12 |
| B 0.5–2 km massing | 28,431 | 3.73 | 12 % | 1.3 % | 332,637 | 16 |
| C 2–5 km tiles (seen tiles only) | 118,601 | 13.09 | 5.7 % | 0.4 % | 2,810 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 6 | 0.00 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **343,446** (56.3 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, 0, 1000 m along the track (no surface track at -1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 365.9 km of main road and 251 km of main line within 10 km; land use farmland 40.2 %, residential 28.1 %, park 6.6 %, industrial 5.5 %, unmapped 5.1 %.

Far landmarks: Tour Hertzienne de Villeneuve d'Ascq (communications_tower, 3.4 km); tower (tower, 2.8 km); Clocher Saint-Sépulcre (building:church, 3.6 km); Maison Saint-Jean (worship:?, 2.1 km); Lillenium (building:retail, 3.3 km); Résidence Le Clos du Bourg (worship:?, 3.7 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 12 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 6 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only lille-europe`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/lille-europe.json](osm/lille-europe.json), [ring B massing](osm/lille-europe.massing.json.gz).
