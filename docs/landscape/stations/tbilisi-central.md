# 025 · Tbilisi Central

Georgia · region `caucasus` · tier hub · style `granite-terminal` · platform left in game · travel bearing 150.7° (osm main-line axis within 450 m)

OSM station: [თბილისის ცენტრალური სადგური (node/13930771948)](https://www.openstreetmap.org/node/13930771948) at 41.721278, 44.799503; name-match, 148 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/41.721278/44.799503)

![2 km OSM map of Tbilisi Central](maps/tbilisi-central.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre -2 m along): about 210 m along the track × 148 m deep, footprint 16,678 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 5 platform features within 800 m (0 tagged covered or sheltered), 7 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 5 buildings, median 12.8 m (roof, yes); right: 8 buildings, median 6.4 m (retail, yes).
- **Road pattern**: 23.8 km of road per km² (dense urban grid); main roads near the station: ნიკო ფიროსმანის ქუჩა, ზურაბ ვადაჭკორიას ქუჩა, გიგო ზაზიაშვილის ქუჩა, ეროსი მანჯგალაძის ქუჩა, ნიკოლოზ ხუდადოვის ქუჩა.
- **Landmarks**: ნიკო ფიროსმანაშვილის სახელმწიფო მუზეუმი (museum, 298 m); ივერიის ღმრთისმშობლის სახელობის ეკლესია (worship:christian, 500 m); ივერიის ღმრთისმშობლის სახელობის ეკლესია (worship:christian, 503 m); საქართველოს თეატრის, მუსიკის, კინოსა და ქორეოგრაფიის სახელმწიფო მუზეუმი (museum, 742 m).
- **Water**: მტკვარი, ვერე, თბილისის წყალსაცავი.
- **Far ring (2–5 km)**: 9.6 % of its buildings are seen from the track (349 of 826 tiles); the far skyline rises above the near one in 92 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 95 of 453 buildings of 40 m and taller are seen from the track; landmarks საქართველოს ფინანსთა სამინისტრო (156°, 5.2 km), საქართველოს მატიანე (9°, 5.5 km), საქართველოს გენერალური პროკურატურა (155°, 5.5 km), ოლიმპიური სასახლე (267°, 5.9 km); highest terrain silhouette 6.23° at bearing 62°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 9,061 (614) |
| Building cover | 22.4 % |
| Height or levels tagged | 23.6 % (median 2.5 levels, median 8 m, max 102.4 m) |
| Height spread | 0-6 m: 439, 6-12 m: 1049, 12-20 m: 331, 20-40 m: 239, 40-80 m: 77, 80+ m: 2 |
| Roof shapes (1.4 % tagged) | gabled 30.2 %, flat 27.8 %, hipped 24.6 %, skillion 6.3 %, gambrel 3.2 %, many 2.4 % |
| Building types | yes 68.8 %, house 11.7 %, apartments 10.9 %, retail 1.7 %, public 1.1 %, detached 0.8 %, commercial 0.8 %, garages 0.6 % |
| Materials / colours | plaster (13), brick (8), glass (2), stone (1), metal (1), #eecfaf (2), #d3bd9c (1), #f2e5e5 (1), lightskyblue (1) |
| Roads | 298.9 km, 23.8 km/km² (main roads 5.4 km/km²) |
| Rail | subway 14.4 km, rail 8.29 km, rail:siding 7.57 km, disused 6.54 km, rail:yard 6.29 km |
| Land use | residential 43.9 %, unmapped 17.1 %, forest 11.8 %, commercial 9.1 %, park 4.4 %, construction 3.8 %, civic 3.2 % |
| Platforms / canopies / landmarks | 5 / 7 / 397 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 614 | 0.24 | 30 % | 57.3 % | 10,822 | 12 |
| B 0.5–2 km massing | 8,447 | 2.58 | 23.1 % | 16.7 % | 115,370 | 16 |
| C 2–5 km tiles (seen tiles only) | 32,636 | 8.33 | 25.9 % | 9.6 % | 13,200 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 453 | 0.41 | 100 % | 21 % | 950 | 1 |
| **Total** | | | | | **140,342** (23 % of the 610,000 headroom) | **37** (16.8 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 179.2 km of main road and 55.3 km of main line within 10 km; land use residential 21.2 %, park 18.6 %, forest 18.1 %, unmapped 9.9 %, scrub 6.8 %.

Far landmarks: თბილისის ტელეანძა (communications_tower, 3.1 km); აქსის თაუერსი (building:yes, 3.7 km); building:yes (building:yes, 2.1 km); წმინდა სამების საკათედრო ტაძარი (attraction, 3.0 km); თბილისის მერია (worship:?, 2.0 km); საქართველოს ოკუპირებული ტერიტორიებიდან იძულებით გადაადგილებულ პირთა, შრომის, ჯანმრთელობისა და სოციალური დაცვის სამინისტრო (building:government, 3.8 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 24 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only tbilisi-central`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/tbilisi-central.json](osm/tbilisi-central.json), [ring B massing](osm/tbilisi-central.massing.json.gz).
