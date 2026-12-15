# 177 · Tórshavn

Faroe Islands · region `north-atlantic` · tier regional · style `granite-terminal` · platform left in game · travel bearing 139.9° (route-bearing (no main rail line within 450 m))

OSM station: [Tórshavn (node/596797404)](https://www.openstreetmap.org/node/596797404) at 62.008459, -6.767485; name-match, 216 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/62.008459/-6.767485)

![2 km OSM map of Tórshavn](maps/torshavn.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 53 buildings, median 8 m (yes); right: 40 buildings, median 8 m (yes, warehouse).
- **Road pattern**: 10.2 km of road per km² (town streets); main roads near the station: Kopargøta, Mylnugøta, Havnargøta, Yviri við Strond, Tinghúsvegur.
- **Landmarks**: Skansapakkhúsið (building:yes, 114 m); Skansapakkhúsið (building:yes, 123 m); Skansin (fort, 230 m); Havnar Kirkja (worship:christian, 248 m).
- **Water**: Hoydalsá, Sandá, Klingrutjørn.
- **Far ring (2–5 km)**: 2.3 % of its buildings are seen from the track (14 of 166 tiles); the far skyline rises above the near one in 21 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks Magnus Cathedral (192°, 6.4 km), Ólavskirkjan (192°, 6.5 km), Kaldbaks kirkja (329°, 6.5 km), Nes kirkja (14°, 8.3 km); highest terrain silhouette 8.52° at bearing 30°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 4,641 (711) |
| Building cover | 7 % |
| Height or levels tagged | 0.7 % (median 2 levels, median 6.4 m, max 22.4 m) |
| Height spread | 0-6 m: 3, 6-12 m: 25, 12-20 m: 3, 20-40 m: 1, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.6 % tagged) | gabled 89.3 %, mansard 3.6 %, hipped 3.6 %, half-hipped 3.6 % |
| Building types | yes 79 %, house 11.3 %, residential 6.9 %, apartments 0.7 %, garage 0.4 %, detached 0.2 %, terrace 0.2 %, greenhouse 0.1 % |
| Materials / colours | wood (1) |
| Roads | 127.6 km, 10.2 km/km² (main roads 1.84 km/km²) |
| Rail | – |
| Land use | unmapped 64.2 %, residential 16.7 %, park 9 %, industrial 4.4 %, parking 1.3 %, farmland 1.2 %, water 0.7 % |
| Platforms / canopies / landmarks | 0 / 2 / 76 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 711 | 0.11 | 1 % | 13.6 % | 11,089 | 12 |
| B 0.5–2 km massing | 3,930 | 0.77 | 0.6 % | 17.9 % | 48,768 | 12 |
| C 2–5 km tiles (seen tiles only) | 2,379 | 0.43 | 0.4 % | 2.3 % | 350 | 8 |
| **Total** | | | | | **60,207** (9.9 % of the 610,000 headroom) | **32** (14.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 44.5 km of main road and 0 km of main line within 10 km; land use unmapped 95.2 %, water 2 %, bare 1.1 %, farmland 0.9 %, park 0.5 %.

Far landmarks: AB Húsið (building:yes, 2.3 km); Hoyvíkar Kirkja (worship:christian, 2.4 km); Fjallið (peak, 2.5 km); Føroya Fornminnisavn (museum, 2.6 km); Lítlafjall (peak, 2.8 km); Húsareyn (peak, 3.3 km).

## Gaps in OSM

- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 1 % of buildings.
- 64.2 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only torshavn`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/torshavn.json](osm/torshavn.json), [ring B massing](osm/torshavn.massing.json.gz).
