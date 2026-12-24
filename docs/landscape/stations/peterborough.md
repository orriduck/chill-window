# 184 · Peterborough

UK · region `britain` · tier regional · style `victorian-iron` · platform left in game · travel bearing 157.4° (osm main-line axis within 450 m)

OSM station: [Peterborough (node/2612643529)](https://www.openstreetmap.org/node/2612643529) at 52.574604, -0.250316; name-match, 512 m from the route-table point. Views: [OSM](https://www.openstreetmap.org/#map=16/52.574604/-0.250316)

![2 km OSM map of Peterborough](maps/peterborough.png)

_North up, 2 km circle, dashed 500 m ring, blue arrow = direction of travel. Red = station building, orange = platforms, dark brown = 25 m and taller, black = rail, grey = tram/metro, pink/yellow = main roads, blue = water, green = parks and woods._

## What the scene must show

- **Station building** (left of the track, centre 26 m along): about 88 m along the track × 19 m deep, footprint 1,229 m², height not in OSM, roof shape not in OSM (take it from photos).
- **Platforms and canopies**: 9 platform features within 800 m (9 tagged covered or sheltered), 2 roof or canopy outlines within 600 m. In game the platform is on the left.
- **First row (within 150 m)**: left: 9 buildings, median 8 m (yes, transportation); right: 16 buildings, median 8 m (yes, house).
- **Road pattern**: 17.9 km of road per km² (town streets); main roads near the station: Crescent Bridge Roundabout, Bourges Boulevard, Thorpe Road, Bright Street, Mayors Walk.
- **Landmarks**: Queensgate Shopping Centre (building:yes, 375 m); The Banyan Tree (building:yes, 390 m); The Banyan Tree (building:yes, 395 m); Peterborough Museum and Art Gallery (museum, 429 m).
- **Water**: King's Dyke, Rowing & Canoe Course, Woodston Ponds.
- **Far ring (2–5 km)**: 0.6 % of its buildings are seen from the track (48 of 724 tiles); the far skyline rises above the near one in 6 of 180 bearings. Put the rest in a horizon band.
- **Horizon (5–10 km)**: 0 of 0 buildings of 40 m and taller are seen from the track; landmarks St Mary the Virgin , Marholm (308°, 5.1 km), Christ Church (225°, 5.1 km), Ken Stimpson Community School (341°, 5.3 km), Blue Boar (46°, 5.5 km); flat horizon. This ring is the horizon band's content.

## OSM summary (0–2 km)

| Measure | Value |
| --- | --- |
| Buildings (within 500 m) | 10,241 (714) |
| Building cover | 15.4 % |
| Height or levels tagged | 1.2 % (median 2 levels, median 6.4 m, max 38.4 m) |
| Height spread | 0-6 m: 14, 6-12 m: 94, 12-20 m: 10, 20-40 m: 7, 40-80 m: 0, 80+ m: 0 |
| Roof shapes (0.1 % tagged) | gabled 64.3 %, hipped 28.6 %, flat 7.1 % |
| Building types | yes 80.5 %, house 11.2 %, terrace 2.2 %, semidetached_house 1.2 %, detached 1 %, residential 0.9 %, apartments 0.8 %, garages 0.3 % |
| Materials / colours | brick (2), beige (1) |
| Roads | 224.4 km, 17.9 km/km² (main roads 3.65 km/km²) |
| Rail | rail 28.07 km, rail:siding 15.46 km, rail:yard 12.3 km, rail:crossover 0.62 km |
| Land use | residential 46.7 %, unmapped 13.3 %, park 12.4 %, industrial 4.7 %, civic 4 %, commercial 3.6 %, railway 3 % |
| Platforms / canopies / landmarks | 9 / 2 / 154 |

## Rings to 10 km: size, visibility and cost

| Ring | Buildings | Footprint km² | Height tagged | Seen from track | Triangles (est.) | Draw calls (est.) |
| --- | --- | --- | --- | --- | --- | --- |
| A 0–0.5 km detail | 714 | 0.19 | 2.2 % | 18.9 % | 11,172 | 12 |
| B 0.5–2 km massing | 9,527 | 1.72 | 1.1 % | 5.4 % | 123,602 | 16 |
| C 2–5 km tiles (seen tiles only) | 30,400 | 5.51 | 0.6 % | 0.6 % | 1,820 | 8 |
| **Total** | | | | | **136,594** (22.4 % of the 610,000 headroom) | **36** (16.4 % of 220) |

_Visibility: terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground), buildings as occluders, eye 3.5 m above ground, 0.25 deg azimuth bins, 5 viewpoints along the track; far-ring footprints are bounding box x 0.7; unknown heights use a default per building type. Viewpoints at -2000, -1000, 0, 1000, 2000 m along the track. Cost model: see [VERIFY.md](VERIFY.md#cost-model)._

Ring D (5–10 km): 189.8 km of main road and 132.2 km of main line within 10 km; land use farmland 59.3 %, unmapped 13.6 %, water 7.3 %, residential 5.2 %, park 4.8 %.

Far landmarks: Longthorpe Tower (attraction, 2.5 km); St Margaret's Church, Fletton (worship:christian, 2.1 km); St Botolph's (worship:christian, 2.4 km); Blue Bell (worship:?, 2.5 km); The Gordon Arms (worship:?, 2.5 km); Orton Mere (NVR) (heritage_railway, 2.6 km).

## Gaps in OSM

- Station building has no height or levels.
- Station building has no roof:shape.
- Station building has no material or colour tags.
- Only 1 % of buildings have height or levels: heights must come from photos or 3D data.
- Roof shape tagged on only 0 % of buildings.

## References

Visual references not collected yet: `npm run refs:stations -- visual --only peterborough`. See [COLLECTING.md](COLLECTING.md).

---
Map data © OpenStreetMap contributors, ODbL 1.0 (OSM data 2026-12-16T21:21:18Z). Terrain: AWS Terrain Tiles. Data: [osm/peterborough.json](osm/peterborough.json), [ring B massing](osm/peterborough.massing.json.gz).
