# 108 · Anchorage Depot

USA · region `subarctic-wild` · tier regional · style `alpine-halt` · platform right in game · travel bearing 81.5° (osm main-line axis within 450 m)

OSM station: [Anchorage Rail Depot (way/28576590)](https://www.openstreetmap.org/way/28576590) at 61.221624, -149.890509; name-match, 183 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/61.221624/-149.890509)

![2 km OSM map of Anchorage Depot](maps/anchorage-depot.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (right of the track, centre 0 m along): about 97 m along the track × 27 m deep, footprint 1,312 m², 3 levels, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 3 platform features within 800 m (0 tagged covered or sheltered), 0 roof or canopy outlines within 600 m. In game the platform is on the right.
- **First row (within 150 m)**: left: 0 buildings, median – m (none); right: 8 buildings, median 8 m (yes, hotel).
- **Road pattern**: 16.2 km of road per km² (town streets); main roads near the station: West 5th Avenue, West 3rd Street, East 3rd Avenue, I Street, West 4th Avenue.
- **Landmarks**: Anchorage Rail Depot (building:train_station, 0 m); Anchorage Rail Depot (building:train_station, 9 m); Historic Anchorage Hotel (hotel, 310 m); Federal Building (building:civic, 327 m).
- **Water**: Westchester Lagoon.
- **Far ring (2–5 km)**: 1.7 % of its buildings are seen from the track (51 of 571 tiles); the far skyline rises above the near one in 13 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks UAA/APU Consortium Library (131°, 5.2 km), Our Lady of Guadalupe Cathedral (215°, 5.0 km), Alaskan Mission Operations Center (27°, 5.3 km), Eagle Crest Academy (149°, 5.4 km); highest terrain silhouette 11.25° at bearing 330°. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 3,152 (129) |
| Building cover | 10 % |
| Height or levels tagged | 2.2 % (median 3 levels, median 9.6 m, max 81 m) |
| Height spread | 0-6 m: 10, 6-12 m: 33, 12-20 m: 15, 20-40 m: 4, 40-80 m: 5, 80+ m: 1 |
| Roof shapes (0 % tagged) | dome 100 % |
| Building types | yes 83.6 %, residential 6.1 %, house 3.2 %, storage_tank 2.2 %, commercial 1.4 %, apartments 0.5 %, retail 0.5 %, office 0.4 % |
| Materials / colours | glass (1), steel (1) |
| Roads | 203.3 km, 16.2 km/km² (main roads 2.9 km/km²) |
| Rail | rail:yard 28.2 km, rail:spur 15.63 km, rail 7.09 km, rail:siding 3.43 km, disused 1.04 km |
| Land use | unmapped 32.9 %, residential 19.3 %, industrial 12.1 %, scrub 6.5 %, commercial 5.7 %, parking 5.2 %, forest 5.1 % |
| Platforms / canopies / landmarks | 3 / 0 / 160 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 129 | 0.10 | 14 % | 72.9 % | 2,547 | 12 |
| B 0.5–2 km massing | 3,023 | 1.16 | 1.7 % | 11.3 % | 39,725 | 14 |
| C 2–5 km tiles (seen tiles only) | 13,582 | 4.26 | 0.9 % | 1.7 % | 1,920 | 8 |
| **Total** | | | | | **44,192** (7.2 % of the 610,000 headroom) | **34** (15.5 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -1000, 0, 1000, 2000 m along the track (no surface track at -2000 m). Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 164.7 km of main road and 51.4 km of main line within 10 km; land use unmapped 28.1 %, forest 25.8 %, residential 12.7 %, scrub 10.8 %, civic 6.8 %.

Far landmarks: Seawolf Sports Complex (building:university, 4.9 km); Bear's Tooth Theatre Pub (worship:?, 3.0 km); Sullivan Arena (building:sports_hall, 2.0 km); Saint Nicholas of Myra Byzantine Catholic Church (worship:christian, 2.4 km); La Luz Del Mundo (worship:christian, 2.7 km); Cook Inlet Region, Inc. (building:yes, 2.7 km).

## Gaps in OSM

- Station building has no roof:shape.
- Station building has no material or colour tags.
- Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.
- Only 2 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only anchorage-depot`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/anchorage-depot.json](osm/anchorage-depot.json), [ring B massing](osm/anchorage-depot.massing.json.gz).
