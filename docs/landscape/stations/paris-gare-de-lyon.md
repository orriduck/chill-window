# 188 · Paris Gare de Lyon

France · region `france` · tier hub · style `paris-vault` · platform left in game · travel bearing 129.1° (osm main-line axis within 450 m)

OSM station: [Gare de Lyon (node/26824135)](https://www.openstreetmap.org/node/26824135) at 48.844683, 2.373774; name-match, 589 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/48.844683/2.373774)

![2 km OSM map of Paris Gare de Lyon](maps/paris-gare-de-lyon.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 34 m along): about 217 m along the track × 182 m deep, footprint 28,510 m², 2 levels, roof double_saltbox.
- **Platforms and canopies**: 40 platform features within 800 m (26 tagged covered or sheltered), 14 roof or canopy outlines within 600 m (roof shapes: gabled, hipped). In game the platform is on the left.
- **First row (within 150 m)**: left: 8 buildings, median 8 m (yes, apartments); right: 4 buildings, median 30 m (yes, train_station).
- **Road pattern**: 22.3 km of road per km² (dense urban grid); main roads near the station: Avenue Daumesnil, Quai d'Austerlitz, Avenue Pierre Mendès France, Quai de la Rapée, Rue de Bercy.
- **Landmarks**: Tour de l'Horloge (building:yes, 63 m); Tour de l'Horloge (building:yes, 64 m); Gare de Lyon (building:train_station, 68 m); Gare de Lyon (building:train_station, 71 m).
- **Water**: Canal Saint-Martin, Bassin de l'Arsenal, Fontaine des Innocents.
- **Far ring (2–5 km)**: 0.3 % of its buildings are seen from the track (69 of 1125 tiles); the far skyline rises above the near one in 19 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 7 of 506 buildings of 40 m and taller are seen from the track; landmarks Tour Eiffel (285°, 6.0 km), Tour Triangle (258°, 6.5 km), Hyatt Regency Paris Etoile (301°, 7.6 km), Tour TDF des Lilas (38°, 5.8 km); highest terrain silhouette 1.33° at bearing 30°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 13,292 (648) |
| Building cover | 38.6 % |
| Height or levels tagged | 65.9 % (median 6 levels, median 19.2 m, max 103 m) |
| Height spread | 0-6 m: 911, 6-12 m: 1010, 12-20 m: 2997, 20-40 m: 3760, 40-80 m: 80, 80+ m: 4 |
| Roof shapes (6.6 % tagged) | flat 34.5 %, gambrel 24.1 %, gabled 12.3 %, hipped 6.7 %, double_saltbox 6.2 %, mansard 4.5 % |
| Building types | apartments 53.4 %, yes 36.6 %, office 1 %, retail 1 %, roof 0.8 %, school 0.8 %, hotel 0.7 %, university 0.7 % |
| Materials / colours | glass (30), brick (21), stone (20), limestone (20), plaster (7), beige (35), #ffe0a0 (15), white (10), lightyellow (10), black (4) |
| Roads | 280.3 km, 22.3 km/km² (main roads 5.82 km/km²) |
| Rail | rail 71.28 km, subway 53.95 km, rail:yard 33.53 km, rail:crossover 3.74 km, disused 3.4 km |
| Land use | residential 74.5 %, civic 7.3 %, park 6.5 %, water 5.2 %, railway 4 %, construction 1.1 %, parking 0.6 % |
| Platforms / canopies / landmarks | 40 / 14 / 1718 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 648 | 0.29 | 66.2 % | 16 % | 15,728 | 12 |
| B 0.5–2 km massing | 12,644 | 4.58 | 65.9 % | 3.7 % | 209,462 | 16 |
| C 2–5 km tiles (seen tiles only) | 89,944 | 22.57 | 41.1 % | 0.3 % | 2,750 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 506 | 0.60 | 100 % | 1.4 % | 70 | 1 |
| **Total** | | | | | **228,010** (37.4 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 735.6 km of main road and 752.5 km of main line within 10 km; land use residential 62 %, park 9.8 %, forest 4.3 %, industrial 4.2 %, civic 4 %.

Far landmarks: Tour Montparnasse (attraction, 3.8 km); Tour Duo 1 (building:office, 2.2 km); L'Été (artwork, 3.6 km); La Nymphe (artwork, 3.6 km); Les Mercuriales - Tour Ponant (building:tower, 3.9 km); Pullman Paris Montparnasse (hotel, 3.9 km).

## Gaps in OSM

- Station building has no material or colour tags.
- Roof shape tagged on only 7 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only paris-gare-de-lyon`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/paris-gare-de-lyon.json](osm/paris-gare-de-lyon.json), [ring B massing](osm/paris-gare-de-lyon.massing.json.gz).
