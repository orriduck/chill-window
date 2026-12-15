# 175 · Reykjavík

Iceland · region `north-atlantic` · tier regional · style `granite-terminal` · platform left in game · travel bearing 90.1° (route-bearing (no main rail line within 450 m))

OSM station: [Gamla höfnin (node/5830610821)](https://www.openstreetmap.org/node/5830610821) at 64.151669, -21.942103; name-match, 212 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/64.151669/-21.942103)

![2 km OSM map of Reykjavík](maps/reykjavik.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building**: not mapped in OSM; take the form from photos and satellite views.
- **Platforms and canopies**: 0 platform features within 800 m (0 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 4 buildings, median 4.8 m (retail, yes); right: 11 buildings, median 6.4 m (retail, yes).
- **Road pattern**: 12.5 km of road per km² (town streets); main roads near the station: Ánanaust, Fiskislóð, Mýrargata, Lækjargata, Hofsvallagata.
- **Landmarks**: Hafnarhvoll (building:yes, 184 m); Exeter Hotel (hotel, 185 m); Exeter Hotel (hotel, 185 m); Hafnarhvoll (building:yes, 190 m).
- **Water**: Þorfinnstjörn, Tjörnin, Suðurtjörn.
- **Far ring (2–5 km)**: 0 % of its buildings are seen from the track (0 of 327 tiles); the far skyline rises above the near one in 15 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 4 buildings of 40 m and taller are seen from the track; landmarks Turninn (151°, 6.2 km), Orkuveita Reykjavíkur (117°, 7.7 km), Smáralind (153°, 6.3 km), Bústaðakirkja (131°, 5.2 km); highest terrain silhouette 57.47° at bearing 70°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 5,936 (640) |
| Building cover | 8.7 % |
| Height or levels tagged | 22.5 % (median 3 levels, median 9.6 m, max 57.6 m) |
| Height spread | 0-6 m: 281, 6-12 m: 659, 12-20 m: 364, 20-40 m: 25, 40-80 m: 6, 80+ m: 0 |
| Roof shapes (5.3 % tagged) | gabled 75 %, flat 12.5 %, hipped 8.3 %, round 1 %, half-hipped 1 %, pyramidal 0.6 % |
| Building types | yes 68 %, apartments 9.2 %, garage 5.5 %, residential 3.7 %, house 1.8 %, detached 1.7 %, retail 1.6 %, commercial 1.3 % |
| Materials / colours | metal (19), concrete (17), glass (2), wood (2), brick (1), #333333 (18), #D1D8E3 (8), white (5), #FFFF00 (4), #E5C895 (3) |
| Roads | 156.8 km, 12.5 km/km² (main roads 3.15 km/km²) |
| Rail | narrow_gauge 0.01 km |
| Land use | unmapped 56.3 %, residential 19.2 %, park 8.8 %, commercial 4 %, industrial 3.4 %, parking 2.7 %, civic 1.7 % |
| Platforms / canopies / landmarks | 0 / 2 / 326 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 640 | 0.14 | 30.2 % | 1.9 % | 10,037 | 12 |
| B 0.5–2 km massing | 5,296 | 0.96 | 21.6 % | 0.1 % | 64,015 | 11 |
| C 2–5 km tiles (seen tiles only) | 10,558 | 2.46 | 11.9 % | 0 % | 0 | 8 |
| D 5–10 km, ≥ 40 m tagged (seen only; rest in horizon band) | 4 | 0.00 | 100 % | 0 % | 0 | 0 |
| **Total** | | | | | **74,052** (12.1 % of the 610,000 headroom) | **31** (14.1 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at 0 m along the track (no surface track at -2000, -1000, 1000, 2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 131.5 km of main road and 0 km of main line within 10 km; land use unmapped 64 %, park 17.1 %, residential 7.7 %, scrub 2.3 %, forest 1.5 %.

Far landmarks: Gróttuviti (lighthouse, 4.1 km); Hotel Cabin (hotel, 2.4 km); Perlan (attraction, 2.7 km); Verzlunarskóli Íslands (worship:?, 3.4 km); Þjóðskjalasafnið (worship:?, 2.0 km); Salurinn (worship:?, 4.7 km).

## Gaps in OSM

- No station building found (no building=train_station or named station building within 700 m).
- No platforms mapped within 800 m.
- Only 22 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 5 % of buildings.
- 56.3 % of the circle has no land-use polygon.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only reykjavik`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-14T21:21:21Z). Terrain: AWS Terrain Tiles. Data: [osm/reykjavik.json](osm/reykjavik.json), [ring B massing](osm/reykjavik.massing.json.gz).
