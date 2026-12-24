# 190 · Dijon-Ville

France · region `france` · tier regional · style `paris-vault` · platform left in game · travel bearing 108.2° (osm main-line axis within 450 m)

OSM station: [Dijon-Ville (node/251811298)](https://www.openstreetmap.org/node/251811298) at 47.323045, 5.027254; name-match, 397 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/47.323045/5.027254)

![2 km OSM map of Dijon-Ville](maps/dijon-ville.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 4 m along): about 181 m along the track × 94 m deep, footprint 4,662 m², 2 levels, roof flat.
- **Platforms and canopies**: 22 platform features within 800 m (12 tagged covered or sheltered), 16 roof or canopy outlines within 600 m (roof shapes: dome, pyramidal). In game the platform is on the left.
- **First row (within 150 m)**: left: 15 buildings, median 8 m (yes, roof); right: 8 buildings, median 5 m (roof, yes).
- **Road pattern**: 22.3 km of road per km² (dense urban grid); main roads near the station: Boulevard de Brosses, Boulevard de Sévigné, Rue Millotet, Rue Mariotte, Avenue de la Première Armée Française.
- **Landmarks**:  (building:train_station, 35 m);  (building:train_station, 88 m); Muséum d'Histoire Naturelle (museum, 184 m); Océania - Le Jura (hotel, 240 m).
- **Water**: L'Ouche, Canal de Bourgogne, Lac Kir.
- **Far ring (2–5 km)**: 3.8 % of its buildings are seen from the track (126 of 830 tiles); the far skyline rises above the near one in 23 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 1 of 1 buildings of 40 m and taller are seen from the track; landmarks Musée de l'électricité de Bourgogne (84°, 5.0 km), memorial (358°, 5.2 km), Église Saint-Pierre (331°, 5.2 km), memorial (331°, 5.2 km); highest terrain silhouette 3.05° at bearing 314°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 15,603 (655) |
| Building cover | 23.5 % |
| Height or levels tagged | 5.4 % (median 2 levels, median 8 m, max 60 m) |
| Height spread | 0-6 m: 238, 6-12 m: 348, 12-20 m: 198, 20-40 m: 56, 40-80 m: 9, 80+ m: 0 |
| Roof shapes (1.7 % tagged) | gabled 38.2 %, flat 22.4 %, hipped 17.8 %, gambrel 9.3 %, mansard 3.5 %, pyramidal 2.3 % |
| Building types | yes 80.3 %, apartments 10.5 %, detached 2.6 %, service 0.8 %, residential 0.7 %, roof 0.7 %, school 0.6 %, garages 0.4 % |
| Materials / colours | metal_plates (2), metal (1), beige (9), lightgrey (4), #eecfaf (4), white (3), #b5b5b5 (2) |
| Roads | 280 km, 22.3 km/km² (main roads 5.3 km/km²) |
| Rail | rail 23.52 km, tram 11.01 km, rail:yard 6.39 km, rail:crossover 2.58 km, rail:siding 0.42 km |
| Land use | residential 72.3 %, park 8 %, civic 5.8 %, unmapped 4.1 %, water 2.9 %, parking 2.3 %, railway 1.9 % |
| Platforms / canopies / landmarks | 22 / 16 / 463 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 655 | 0.22 | 7.6 % | 17.9 % | 19,541 | 12 |
| B 0.5–2 km massing | 14,948 | 2.76 | 5.3 % | 5 % | 216,305 | 16 |
| C 2–5 km tiles (seen tiles only) | 38,627 | 6.66 | 4.6 % | 3.8 % | 4,800 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 1 | 0.00 | 100 % | 100 % | 10 | 1 |
| **Total** | | | | | **240,656** (39.5 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 2000 m along the track (no surface track at 1000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 208 km of main road and 158.1 km of main line within 10 km; land use farmland 48.9 %, forest 27.9 %, residential 7.6 %, unmapped 6.7 %, industrial 2.3 %.

Far landmarks: Tour Elithis (building:commercial, 2.0 km); Polytech Dijon (worship:?, 3.7 km); Chapelle Saint-Jean le Théologien (yes, 2.0 km); Croix Mâchefer (wayside_cross, 2.1 km); Gymnase François Chambelland (building:sports_centre, 2.1 km); Maison Creusot (building:yes, 2.1 km).

## Gaps in OSM

- Station building has no material or colour tags.
- Only 5 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 2 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only dijon-ville`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/dijon-ville.json](osm/dijon-ville.json), [ring B massing](osm/dijon-ville.massing.json.gz).
